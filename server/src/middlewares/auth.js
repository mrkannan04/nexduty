import jwt from "jsonwebtoken";
import { prisma, getIsPostgresConnected } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { memoryStore } from "../utils/memoryStore.js";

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
    if (process.env.NODE_ENV === "production") {
      throw new ApiError(401, "Session expired or user not found. Please log in again.");
    }
    // Dev convenience fallback only when in-memory store restarted
    const roleFromToken = decodedToken?.role || "ready2work";
    user = {
      id: userId,
      _id: userId,
      phone: "",
      roles: ["ready2work", "give2work"],
      role: roleFromToken,
      activeRole: roleFromToken,
      isPhoneVerified: true,
      isActive: true,
      isBanned: false,
      onboardingStepWorker: 0,
      onboardingStepEmployer: 0,
    };
    memoryStore.users.set(userId, user);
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

  // Provide both user.id and backward-compatible user._id
  req.user = {
    ...user,
    _id: user.id,
    role: user.activeRole || user.role || (user.roles && user.roles[0]) || "ready2work",
  };

  next();
});

const restrictTo = (...roles) => {
  return (req, res, next) => {
    const currentRole = req.user?.activeRole || req.user?.role;
    if (!roles.includes(currentRole)) {
      return next(
        new ApiError(403, `You do not have permission. Required role: ${roles.join(" or ")}`)
      );
    }
    next();
  };
};

export { verifyJWT, restrictTo };
