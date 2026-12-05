import api from "./axios.js";

// Worker Profile
export const getWorkerProfile = () => api.get("/worker/profile");
export const updateWorkerProfile = (data) => api.put("/worker/profile", data);

// Employer Profile
export const getEmployerProfile = () => api.get("/employer/profile");
export const updateEmployerProfile = (data) => api.put("/employer/profile", data);

// Search & List Workers
export const getWorkersList = (params) => api.get("/search/workers", { params });
export const getWorkerById = (id) => api.get(`/search/worker/${id}`);
