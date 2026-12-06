import axios from "axios";
import { store } from "../redux/store.js";
import { logoutUser, setCredentials, updateUser } from "../redux/slices/authSlice.js";

const BASE_URL = import.meta.env.VITE_API_URL || "/api/v1";

// Main axios instance with credentials (cookies) + per-tab Bearer token support
const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Attach per-tab token from sessionStorage so Worker & Employer tabs run independently
api.interceptors.request.use((config) => {
  try {
    const tabToken = sessionStorage.getItem("nexduty_token");
    if (tabToken && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${tabToken}`;
    }
  } catch {}
  return config;
});

// Track if we're already refreshing to prevent multiple refresh calls
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Response interceptor for handling token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !String(originalRequest.url || "").includes("/auth/refresh-token")
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            if (token) originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const tabRefreshToken = sessionStorage.getItem("nexduty_refresh_token");
        const response = await axios.post(
          `${BASE_URL}/auth/refresh-token`,
          tabRefreshToken ? { refreshToken: tabRefreshToken } : {},
          { withCredentials: true }
        );
        const { accessToken, refreshToken: newRefreshToken, user: refreshedUser } = response.data.data;

        store.dispatch(setCredentials({
          ...(refreshedUser ? { user: refreshedUser } : {}),
          accessToken,
          refreshToken: newRefreshToken,
        }));
        processQueue(null, accessToken);

        if (accessToken) {
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        }
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        store.dispatch(logoutUser());
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    if (
      error.response?.status === 403 &&
      String(error.response?.data?.message || "").toLowerCase().includes("banned")
    ) {
      store.dispatch(
        updateUser({
          isBanned: true,
          banReason:
            error.response?.data?.data?.banReason ||
            error.response?.data?.message ||
            "Your account has been suspended by an administrator.",
        })
      );
    }

    return Promise.reject(error);
  }
);

export default api;
