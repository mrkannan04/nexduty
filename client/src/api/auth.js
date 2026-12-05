import api from "./axios.js";

// ── Auth ──────────────────────────────────────────
export const sendOtp = (phone, role, mode) =>
  api.post("/auth/send-otp", { phone, role, mode });
export const verifyOtp = (phone, otp, role, mode, fcmToken) =>
  api.post("/auth/verify-otp", { phone, otp, role, mode, fcmToken });
export const adminLogin = (username, password) =>
  api.post("/auth/admin-login", { username, password });
export const setRole = (role) => api.post("/auth/set-role", { role });
export const addRole = (role) => api.post("/auth/add-role", { role });
export const switchRole = (role) => api.post("/auth/switch-role", { role });
export const refreshToken = () => api.post("/auth/refresh-token");
export const logout = () => api.post("/auth/logout");
export const logoutAll = () => api.post("/auth/logout-all");
export const getMe = () => api.get("/auth/me");
export const updatePhone = (phone) => api.put("/auth/phone", { phone });
export const updateNotificationPrefs = (data) => api.put("/auth/notification-prefs", data);
export const saveBankAccount = (data) => api.put("/wallet/bank-account", data);
export const deleteAccount = () => api.delete("/auth/account");
export const submitBanAppeal = (data) => api.post("/auth/appeal", data);
export const updateLocation = (data) => api.put("/worker/location", data);
