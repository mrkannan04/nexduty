import express from "express";
import {
  getNotifications,
  markRead,
  markAllRead,
  deleteNotification,
  deleteAllNotifications,
} from "../controllers/notificationController.js";
import { verifyJWT } from "../middlewares/auth.js";

const router = express.Router();

// All notification routes require authentication
router.use(verifyJWT);

router.get("/", getNotifications);
router.patch("/read-all", markAllRead);
router.patch("/:id/read", markRead);
router.delete("/", deleteAllNotifications);
router.delete("/:id", deleteNotification);

export default router;
