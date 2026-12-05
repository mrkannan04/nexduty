import socketAuthMiddleware from "./socketAuth.js";
import { memoryStore } from "../utils/memoryStore.js";

// Map of userId -> Set of active socketIds (supports multi-tab / reconnect safely)
const userSocketMap = new Map();

export const initializeSocketHandlers = (io) => {
  io.use(socketAuthMiddleware);

  io.on("connection", (socket) => {
    const userId = socket.data.userId;

    if (userId) {
      userSocketMap.set(userId, socket.id);
      socket.join(`user:${userId}`);
      console.log(`[Socket] ${userId} (${socket.data.role}) connected (${socket.id})`);
    }

    // Worker joins / broadcasts live GPS coordinates (tagged with jobId if tracking)
    socket.on("worker:location-update", ({ lat, lng, city, state, address, jobId, employerUserId }) => {
      if (socket.data.role !== "ready2work") return;
      const numLat = Number(lat);
      const numLng = Number(lng);
      if (!Number.isFinite(numLat) || !Number.isFinite(numLng) || (numLat === 0 && numLng === 0)) return;

      // Persist latest worker coordinates in memoryStore so GET /jobs/:id stays fresh
      const existingWp = memoryStore.workerProfiles.get(userId);
      if (existingWp) {
        existingWp.locationLat = numLat;
        existingWp.locationLng = numLng;
        if (city) existingWp.locationCity = city;
        if (state) existingWp.locationState = state;
        if (address) existingWp.locationAddress = address;
        existingWp.location = {
          type: "Point",
          coordinates: [numLng, numLat],
          city: city || existingWp.locationCity || existingWp.city || "",
          state: state || existingWp.locationState || existingWp.state || "",
          address: address || existingWp.locationAddress || "",
        };
      }

      const jobEmployerId = jobId ? memoryStore.getJobById(jobId)?.employerUserId : null;
      const targetEmployerId = employerUserId || jobEmployerId;

      const payload = {
        workerId: userId,
        lat: numLat,
        lng: numLng,
        jobId,
        timestamp: Date.now(),
      };

      if (targetEmployerId) {
        io.to(`user:${targetEmployerId}`).emit("worker:location-changed", payload);
      }

      // Also notify any employers with active accepted/started jobs for this worker
      for (const activeJob of memoryStore.jobs.values()) {
        if (
          activeJob.workerUserId === userId &&
          ["pending", "accepted", "started"].includes(activeJob.status) &&
          activeJob.employerUserId &&
          activeJob.employerUserId !== targetEmployerId
        ) {
          io.to(`user:${activeJob.employerUserId}`).emit("worker:location-changed", {
            ...payload,
            jobId: activeJob.id,
          });
        }
      }

      if (!targetEmployerId) {
        socket.broadcast.emit("worker:location-changed", payload);
      }
    });

    socket.on("worker:availability-toggle", ({ isAvailable }) => {
      if (socket.data.role !== "ready2work") return;
      socket.broadcast.emit("worker:availability-changed", {
        workerId: userId,
        isAvailable: !!isAvailable,
      });
    });

    socket.on("job:status-update", ({ jobId, status, employerId }) => {
      if (employerId) {
        io.to(`user:${employerId}`).emit("job:status-changed", { jobId, status });
      }
    });

    socket.on("chat:message", ({ conversationId, message, recipientId }) => {
      const payload = {
        conversationId,
        message,
        senderId: userId,
      };
      if (recipientId) {
        io.to(`user:${recipientId}`).emit("chat:new-message", payload);
      }
    });

    socket.on("disconnect", () => {
      if (userSocketMap.get(userId) === socket.id) {
        userSocketMap.delete(userId);
        console.log(`[Socket] ${userId} disconnected`);
      }
    });
  });
};

export const getSocketId = (userId) => userSocketMap.get(userId);
export const emitToUser = (io, userId, event, payload) => {
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit(event, payload);
};
export { userSocketMap };
