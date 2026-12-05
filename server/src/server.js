import dotenv from "dotenv";
dotenv.config({ path: "./.env" });

import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { Server } from "socket.io";

import { app, ensureServicesInitialized } from "./app.js";
import { initializeSocketHandlers } from "./socket/socketHandlers.js";

const PORT = process.env.PORT || 5000;

const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : null,
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
].filter(Boolean);

const startServer = async () => {
  try {
    // Initialize PostgreSQL via Prisma and Twilio
    await ensureServicesInitialized();

    // Create HTTP Server
    const server = http.createServer(app);

    // Socket.IO
    const io = new Server(server, {
      maxHttpBufferSize: 1e7, // 10 MB
      cors: {
        origin: (origin, callback) => {
          if (!origin) return callback(null, true);

          if (
            allowedOrigins.includes(origin) ||
            origin.startsWith("http://localhost:") ||
            origin.endsWith(".vercel.app")
          ) {
            return callback(null, true);
          }

          return callback(new Error(`CORS Error: ${origin} is not allowed.`));
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      },
    });

    initializeSocketHandlers(io);

    server.listen(PORT, () => {
      console.log("======================================");
      console.log("🚀 NexDuty Backend Started");
      console.log(`🌍 Environment : ${process.env.NODE_ENV || "development"}`);
      console.log(`📡 Server URL  : http://localhost:${PORT}`);
      console.log("======================================");
    });

    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        console.error(`❌ Port ${PORT} is already in use.`);
        console.error(`👉 Close the process using port ${PORT} or run:`);
        console.error(`👉 npx kill-port ${PORT}`);
        process.exit(1);
      }

      console.error(err);
      process.exit(1);
    });

    const shutdown = () => {
      console.log("\n🛑 Shutting down server...");

      server.close(() => {
        console.log("✅ Server closed successfully.");
        process.exit(0);
      });

      setTimeout(() => {
        console.log("⚠️ Force shutdown.");
        process.exit(1);
      }, 3000).unref();
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);

    exportServer(io);

  } catch (error) {
    console.error("❌ Failed to start server.");
    console.error(error);
    process.exit(1);
  }
};

let socketIO = null;

function exportServer(io) {
  socketIO = io;
}

export { app, socketIO as io };
export default app;

const __filename = fileURLToPath(import.meta.url);
const isDirectRun =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (isDirectRun && !process.env.VERCEL) {
  startServer();
}