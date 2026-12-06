import jwt from "jsonwebtoken";
import { prisma, getIsPostgresConnected } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { memoryStore } from "../utils/memoryStore.js";
import { hydrateEphemeralUserFromToken } from "../utils/generateTokens.js";

const verifyJWT = asyncHandler(async (req, res, next) => {
  const token =
    req.header("Authorization")?.replace("Bearer ", "") ||
    req.cookies?.accessToken;

  if (!token) {
    throw new ApiError(401, "Unauthorized request");
  }

  let decodedToken;
  try {
    decodedToken = jwt.verify(token, process.env.JWT_SECRET || "supersecretjwtkey12345");
  } catch (jwtError) {
    const message =
      jwtError?.name === "TokenExpiredError"
        ? "Access token expired"
        : "Invalid access token";
    throw new ApiError(401, message);
  }

  const userId = decodedToken?._id || decodedToken?.id;
  if (!userId) {
    throw new ApiError(401, "Invalid token payload");
  }

  let user = null;
  if (getIsPostgresConnected()) {
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          phone: true,
          email: true,
          roles: true,
          role: true,
          activeRole: true,
          isPhoneVerified: true,
          isEmailVerified: true,
          isProfileComplete: true,
          isActive: true,
          isBanned: true,
          banReason: true,
          fcmToken: true,
          onboardingStepWorker: true,
          onboardingStepEmployer: true,
        },
      });
    } catch (err) {
      // Database query failed or offline
    }
  }

  if (!user) {
    user = memoryStore.users.get(userId);
  }

  if (!user) {
    if (getIsPostgresConnected()) {
      throw new ApiError(401, "Session expired or user not found. Please log in again.");
    }
    user = hydrateEphemeralUserFromToken(decodedToken);
    if (!user) {
      throw new ApiError(401, "Session expired or user not found. Please log in again.");
    }
  }

  const allowedBannedPaths = [
    "/api/v1/auth/me",
    "/api/v1/auth/logout",
    "/api/v1/auth/logout-all",
    "/api/v1/auth/refresh-token",
    "/api/v1/auth/appeal",
    "/api/v1/chat/ai",
  ];
  const reqPath = (req.originalUrl || "").split("?")[0];
  const isAllowedForBanned = allowedBannedPaths.some((p) => reqPath.startsWith(p));

  if (user.isBanned && !isAllowedForBanned) {
    throw new ApiError(403, "User is banned. Reason: " + (user.banReason || "Policy violation"));
  }

  if (!user.isActive) {
    throw new ApiError(403, "This account has been deactivated");
  }

  // Preserve per-tab activeRole when user legitimately owns that role (prevents dual-tab 403)
  const tokenRole = decodedToken?.activeRole || decodedToken?.role;
  const userRoles = Array.isArray(user.roles) ? user.roles : [];
  const sessionRole =
    (tokenRole === "ready2work" || tokenRole === "give2work") && userRoles.includes(tokenRole)
      ? tokenRole
      : user.activeRole || user.role || userRoles[0] || "ready2work";

  // Provide both user.id and backward-compatible user._id
  req.user = {
    ...user,
    _id: user.id,
    activeRole: sessionRole,
    role: sessionRole,
  };

  next();
});

const restrictTo = (...roles) => {
  return (req, res, next) => {
    const currentRole = req.user?.activeRole || req.user?.role;
    const userRoles = Array.isArray(req.user?.roles) ? req.user.roles : [];
    const hasNonAdminRole = roles.some((r) => r !== "admin" && userRoles.includes(r));
    if (!roles.includes(currentRole) && !hasNonAdminRole) {
      return next(
        new ApiError(403, `You do not have permission. Required role: ${roles.join(" or ")}`)
      );
    }
    next();
  };
};

export { verifyJWT, restrictTo };
