import api from "./axios.js";

// Jobs (Work Tickets)
export const createJob = (data) => api.post("/jobs", data);
export const getJobs = () => api.get("/jobs");
export const getJobById = (id) => api.get(`/jobs/${id}`);
export const acceptJob = (id) => api.patch(`/jobs/${id}/accept`);
export const rejectJob = (id, data) => api.patch(`/jobs/${id}/reject`, data);
export const startJob = (id, data) => api.patch(`/jobs/${id}/start`, data);
export const completeJob = (id, data) => api.patch(`/jobs/${id}/complete`, data);
export const acknowledgeJobPayment = (id, data) => api.patch(`/jobs/${id}/acknowledge-payment`, data);
export const cancelJob = (id, data) => api.patch(`/jobs/${id}/cancel`, data);
export const deleteJob = (id) => api.delete(`/jobs/${id}`);
