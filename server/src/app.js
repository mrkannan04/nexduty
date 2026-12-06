import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import connectDB, { getIsPostgresConnected } from "./config/db.js";
import { initializeTwilio } from "./config/twilio.js";
import { errorHandler } from "./middlewares/error.js";

// Route imports
import authRoutes from "./routes/authRoutes.js";
import workerRoutes from "./routes/workerRoutes.js";
import employerRoutes from "./routes/employerRoutes.js";
import searchRoutes from "./routes/searchRoutes.js";
import jobRoutes from "./routes/jobRoutes.js";
import walletRoutes from "./routes/walletRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import insightRoutes from "./routes/insightRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";

const app = express();
app.set("trust proxy", 1); // Required behind Vercel reverse proxy for rate limiting & req.ip

// Security Middlewares
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : null,
  ...(process.env.NODE_ENV !== "production"
    ? ["http://localhost:5173", "http://localhost:5174", "http://localhost:5175"]
    : []),
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server requests with no origin header
      if (!origin) return callback(null, true);
      const isDevLocal =
        process.env.NODE_ENV !== "production" && origin.startsWith("http://localhost:");
      const isOwnVercelPreview = /^https:\/\/nex-?duty[a-z0-9-]*\.vercel\.app$/i.test(origin);
      if (allowedOrigins.includes(origin) || isDevLocal || isOwnVercelPreview) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

// Ensure DB & integrations initialize once in serverless runtimes (Vercel Functions)
let initPromise = null;
export const ensureServicesInitialized = () => {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDB();
      initializeTwilio();
    })();
  }
  return initPromise;
};

app.use(async (req, res, next) => {
  try {
    await ensureServicesInitialized();
  } catch {}
  next();
});
// Custom Mongo Sanitize Middleware compatible with Express v5 (which uses read-only req.query getters)
const sanitize = (v) => {
  if (v instanceof Array) {
    for (let i = 0; i < v.length; i++) {
      sanitize(v[i]);
    }
  } else if (v !== null && typeof v === "object") {
    for (const key in v) {
      if (key.startsWith("$") || key.includes(".")) {
        delete v[key];
      } else {
        sanitize(v[key]);
      }
    }
  }
};

const customMongoSanitize = (req, res, next) => {
  if (req.body) sanitize(req.body);
  if (req.query) {
    for (const key in req.query) {
      if (key.startsWith("$") || key.includes(".")) {
        delete req.query[key];
      } else {
        sanitize(req.query[key]);
      }
    }
  }
  if (req.params) sanitize(req.params);
  next();
};

app.use(customMongoSanitize); // Prevent NoSQL injection

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === "production" ? 600 : 10000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "error", message: "Too many requests, please wait a moment and try again." },
  skip: (req) => process.env.NODE_ENV !== "production" || req.path.startsWith("/auth"),
});

// Stricter limit for login/OTP routes (disabled in dev to avoid friction during testing)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === "production" ? 30 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "error", message: "Too many auth requests, please try again later." },
  skip: (req) =>
    process.env.NODE_ENV === "development" ||
    !["/send-otp", "/verify-otp", "/admin-login"].includes(req.path),
});

app.use("/api/v1/", apiLimiter);

// Parse JSON and URL-encoded data
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));
app.use(cookieParser());

// Logging
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// ── Routes ────────────────────────────────────────────────
app.use("/api/v1/auth", authLimiter, authRoutes);
app.use("/api/v1/worker", workerRoutes);
app.use("/api/v1/employer", employerRoutes);
app.use("/api/v1/search", searchRoutes);
app.use("/api/v1/jobs", jobRoutes);
app.use("/api/v1/wallet", walletRoutes);
app.use("/api/v1/reviews", reviewRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/insights", insightRoutes);
app.use("/api/v1/chat", chatRoutes);
app.use("/api/v1/notifications", notificationRoutes);

// Health check
app.get(["/health", "/api/v1/health"], (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "NexDuty API is running",
    dbConnected: getIsPostgresConnected(),
  });
});

// JSON 404 for unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({
    status: "error",
    message: `API route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler (must be last)
app.use(errorHandler);

export { app };
export default app;
