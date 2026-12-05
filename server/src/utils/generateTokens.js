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

  const accessToken = jwt.sign(
    {
      _id: user.id,
      id: user.id,
      role: user.activeRole || user.role || "ready2work",
      isPhoneVerified: user.isPhoneVerified ?? true,
    },
    process.env.JWT_SECRET || "supersecretjwtkey12345",
    { expiresIn: process.env.JWT_EXPIRES_IN || "15m" }
  );

  const refreshToken = jwt.sign(
    {
      _id: user.id,
      id: user.id,
    },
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

export { generateAccessAndRefreshTokens };
