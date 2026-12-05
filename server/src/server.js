import dotenv from "dotenv";
dotenv.config({ path: "./.env" });

import http from "http";
import { Server } from "socket.io";

import { app } from "./app.js";
import connectDB from "./config/db.js";
import { initializeTwilio } from "./config/twilio.js";
import { initializeSocketHandlers } from "./socket/socketHandlers.js";

const PORT = process.env.PORT || 5000;

const allowedOrigins = [
  process.env.CLIENT_URL,
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
].filter(Boolean);

const startServer = async () => {
  try {
    // Connect PostgreSQL via Prisma
    await connectDB();

    // Initialize Twilio
    initializeTwilio();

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
            origin.startsWith("http://localhost:")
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

export { socketIO as io };

startServer();