import jwt from "jsonwebtoken";
import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "./memoryStore.js";

const generateAccessAndRefreshTokens = async (userId) => {
  let user = null;

  if (getIsPostgresConnected()) {
    try {
      user = await prisma.user.findUnique({ where: { id: userId } });
    } catch (err) {
      // Database offline or query error
    }
  }

  if (!user) {
    user = memoryStore.users.get(userId) || {
      id: userId,
      _id: userId,
      role: "ready2work",
      activeRole: "ready2work",
      isPhoneVerified: true,
    };
  }

  const tokenClaims = {
    _id: user.id,
    id: user.id,
    phone: user.phone || "",
    fullName: user.fullName || "",
    role: user.activeRole || user.role || "ready2work",
    activeRole: user.activeRole || user.role || "ready2work",
    roles: Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.activeRole || user.role || "ready2work"],
    isPhoneVerified: user.isPhoneVerified ?? true,
    isProfileComplete: user.isProfileComplete ?? false,
    onboardingStepWorker: user.onboardingStepWorker ?? 0,
    onboardingStepEmployer: user.onboardingStepEmployer ?? 0,
  };

  const accessToken = jwt.sign(
    tokenClaims,
    process.env.JWT_SECRET || "supersecretjwtkey12345",
    { expiresIn: process.env.JWT_EXPIRES_IN || "15m" }
  );

  const refreshToken = jwt.sign(
    tokenClaims,
    process.env.REFRESH_TOKEN_SECRET || "refreshsupersecretkey67890abcdef",
    { expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || "7d" }
  );

  if (getIsPostgresConnected()) {
    try {
      const currentTokens = Array.isArray(user.refreshTokens) ? user.refreshTokens : [];
      await prisma.user.update({
        where: { id: userId },
        data: {
          refreshTokens: [...currentTokens, refreshToken],
        },
      });
    } catch (err) {
      if (user) {
        user.refreshTokens = [...(user.refreshTokens || []), refreshToken];
        memoryStore.users.set(userId, user);
      }
    }
  } else {
    user.refreshTokens = [...(user.refreshTokens || []), refreshToken];
    memoryStore.users.set(userId, user);
  }

  return { accessToken, refreshToken };
};

/**
 * Hydrates an ephemeral in-memory user record from verified JWT claims when PostgreSQL
 * is not configured (e.g. cold serverless lambdas without DATABASE_URL).
 * Restricts "admin" role hydration strictly to the root admin account ID.
 */
const hydrateEphemeralUserFromToken = (decodedToken) => {
  const userId = decodedToken?._id || decodedToken?.id;
  if (!userId) return null;

  const isRootAdmin = userId === "admin_root_001";
  const sanitizeRole = (r) => (r === "admin" && !isRootAdmin ? "ready2work" : r);

  const rawRoles = Array.isArray(decodedToken?.roles)
    ? decodedToken.roles
    : [decodedToken?.activeRole || decodedToken?.role || "ready2work"];
  const tokenRoles = rawRoles
    .filter((r) => typeof r === "string" && (r !== "admin" || isRootAdmin));
  const safeRoles = tokenRoles.length > 0 ? tokenRoles : ["ready2work"];

  const rawActive = decodedToken?.activeRole || decodedToken?.role || safeRoles[0];
  const activeFromToken = sanitizeRole(rawActive) || safeRoles[0] || "ready2work";

  const user = {
    id: userId,
    _id: userId,
    phone: decodedToken?.phone || "",
    fullName: decodedToken?.fullName || "",
    roles: safeRoles,
    role: activeFromToken,
    activeRole: activeFromToken,
    isPhoneVerified: decodedToken?.isPhoneVerified ?? true,
    isProfileComplete: decodedToken?.isProfileComplete ?? false,
    isActive: true,
    isBanned: false,
    onboardingStepWorker: decodedToken?.onboardingStepWorker ?? 0,
    onboardingStepEmployer: decodedToken?.onboardingStepEmployer ?? 0,
  };

  memoryStore.users.set(userId, user);
  if (user.phone) memoryStore.usersByPhone.set(user.phone, user);
  return user;
};

export { generateAccessAndRefreshTokens, hydrateEphemeralUserFromToken };
