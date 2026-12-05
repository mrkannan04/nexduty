import api from "./axios.js";

// ── Chat Conversations ────────────────────────────
export const getOrCreateConversation = (data) => api.post("/chat/conversations", data);
export const getConversations = () => api.get("/chat/conversations");

// ── Messages ──────────────────────────────────────
export const getMessages = (conversationId, params) =>
  api.get(`/chat/conversations/${conversationId}/messages`, { params });
export const sendMessage = (conversationId, data) =>
  api.post(`/chat/conversations/${conversationId}/messages`, data);
export const deleteMessage = (messageId) => api.delete(`/chat/messages/${messageId}`);
export const askAiSupport = (data) => api.post("/chat/ai", data);
