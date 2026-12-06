import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { useSelector } from "react-redux";
import { selectCurrentUser, selectActiveRole } from "../redux/slices/authSlice.js";

let socket = null;
let connectedUserKey = null;

export const useSocket = () => {
  const user = useSelector(selectCurrentUser);
  const activeRole = useSelector(selectActiveRole);
  const [socketInstance, setSocketInstance] = useState(socket);

  const userId = user?._id || user?.id;
  const userKey = userId ? `${userId}:${activeRole || user?.role}` : null;

  useEffect(() => {
    const explicitSocketUrl = import.meta.env.VITE_SOCKET_URL;
    const canUseSocket = Boolean(explicitSocketUrl) || import.meta.env.DEV;

    if (!userId || !canUseSocket) {
      if (socket) {
        socket.disconnect();
        socket = null;
        connectedUserKey = null;
        setSocketInstance(null);
      }
      return;
    }

    // Re-create socket if user or activeRole switched
    if (!socket || connectedUserKey !== userKey) {
      if (socket) {
        socket.disconnect();
      }

      const socketUrl = explicitSocketUrl || "http://localhost:5000";

      socket = io(socketUrl, {
        withCredentials: true,
        auth: (cb) => {
          try {
            const latestToken = sessionStorage.getItem("nexduty_token");
            cb(latestToken ? { token: latestToken } : {});
          } catch {
            cb({});
          }
        },
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: 10,
      });

      connectedUserKey = userKey;

      socket.on("connect", () => {
        console.log(`[Socket] Connected as ${userKey}`);
      });

      socket.on("connect_error", (err) => {
        console.warn("[Socket] connection notice:", err.message);
      });

      setSocketInstance(socket);
    } else {
      setSocketInstance(socket);
    }
  }, [userId, userKey]);

  return socketInstance;
};

export const getSocket = () => socket;
