import express from "express";
import {
  getOrCreateConversation,
  getConversations,
  getMessages,
  sendMessage,
  deleteMessage,
  askNexAi,
} from "../controllers/chatController.js";
import { verifyJWT } from "../middlewares/auth.js";

const router = express.Router();

// All chat routes require authentication
router.use(verifyJWT);

// NexDuty AI Support (Worker & Employer context-aware)
router.post("/ai", askNexAi);

// Conversations
router.post("/conversations", getOrCreateConversation);   // create or get conversation
router.get("/conversations", getConversations);            // list all conversations

// Messages within a conversation
router.get("/conversations/:conversationId/messages", getMessages);
router.post("/conversations/:conversationId/messages", sendMessage);

// Message actions
router.delete("/messages/:messageId", deleteMessage);

export default router;
