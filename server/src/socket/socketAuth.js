import jwt from "jsonwebtoken";
import { parse as parseCookie } from "cookie";
import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";

/**
 * Socket.IO authentication middleware.
 * Supports Bearer/auth handshake token (per-tab session) and httpOnly JWT cookie,
 * with PostgreSQL + in-memory store resiliency.
 */
const socketAuthMiddleware = async (socket, next) => {
  try {
    let token = socket.handshake.auth?.token;

    if (!token && socket.handshake.headers?.cookie) {
      const cookies = parseCookie(socket.handshake.headers.cookie);
      token = cookies.accessToken;
    }

    if (!token) {
      return next(new Error("Unauthorized: no access token provided"));
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "supersecretjwtkey12345"
    );
    const userId = decoded?.id || decoded?._id;
    if (!userId) {
      return next(new Error("Unauthorized: invalid token payload"));
    }

    let user = null;
    if (getIsPostgresConnected()) {
      try {
        user = await prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            phone: true,
            activeRole: true,
            role: true,
            isBanned: true,
            isActive: true,
          },
        });
      } catch (err) {
        // Fallback to memoryStore below
      }
    }

    if (!user) {
      user = memoryStore.users.get(userId);
    }

    if (!user) {
      if (process.env.NODE_ENV === "production") {
        return next(new Error("Unauthorized: user session invalid"));
      }
      // Dev-safe reconstructed session from valid JWT
      user = {
        id: userId,
        phone: "",
        role: decoded?.role || "ready2work",
        activeRole: decoded?.role || "ready2work",
        isActive: true,
        isBanned: false,
      };
      memoryStore.users.set(userId, user);
    }

    if (user.isBanned) {
      return next(new Error("Forbidden: account is banned"));
    }
    if (user.isActive === false) {
      return next(new Error("Forbidden: account is deactivated"));
    }

    socket.data.userId = user.id;
    socket.data.role = decoded?.role || user.activeRole || user.role;

    return next();
  } catch (error) {
    const message =
      error?.name === "TokenExpiredError"
        ? "Unauthorized: access token expired"
        : "Unauthorized: invalid access token";
    return next(new Error(message));
  }
};

export default socketAuthMiddleware;
