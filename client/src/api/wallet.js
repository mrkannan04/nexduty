import api from "./axios.js";

// Wallet & Transactions
export const getWallet = () => api.get("/wallet");
export const addFunds = (data) => api.post("/wallet/add-funds", data);
export const withdrawFunds = (data) => api.post("/wallet/withdraw", data);
export const getTransactions = (params) => api.get("/wallet/transactions", { params });
