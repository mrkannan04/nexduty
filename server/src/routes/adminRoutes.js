import express from "express";
import {
  getPlatformStats,
  getPendingWorkers,
  verifyWorker,
  getAllJobs,
  getAllUsers,
  banUser,
  unbanUser,
  getAllComplaints,
  resolveComplaint,
  getAuditLogs,
} from "../controllers/adminController.js";
import { verifyJWT, restrictTo } from "../middlewares/auth.js";

const router = express.Router();

// All admin routes are strictly protected
router.use(verifyJWT, restrictTo("admin"));

router.get("/stats", getPlatformStats);
router.get("/workers/pending", getPendingWorkers);
router.patch("/workers/:id/verify", verifyWorker);
router.get("/jobs", getAllJobs);

router.get("/users", getAllUsers);
router.patch("/users/:id/ban", banUser);
router.patch("/users/:id/unban", unbanUser);

router.get("/complaints", getAllComplaints);
router.put("/complaints/:id/resolve", resolveComplaint);

router.get("/audit-logs", getAuditLogs);

export default router;
