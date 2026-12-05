import express from "express";
import { createJob, getJobs, getJobById, acceptJob, rejectJob, negotiatePrice, startJob, completeJob, cancelJob, deleteJob, acknowledgePayment } from "../controllers/jobController.js";
import { verifyJWT, restrictTo } from "../middlewares/auth.js";

const router = express.Router();

router.use(verifyJWT);

router.post("/", restrictTo("give2work"), createJob);
router.get("/", getJobs);
router.get("/:id", getJobById);
router.delete("/:id", restrictTo("give2work", "admin"), deleteJob);

router.patch("/:id/accept", restrictTo("ready2work"), acceptJob);
router.patch("/:id/reject", restrictTo("ready2work"), rejectJob);
router.patch("/:id/negotiate", negotiatePrice); // both roles can negotiate
router.patch("/:id/start", restrictTo("ready2work"), startJob);
router.patch("/:id/complete", restrictTo("ready2work"), completeJob);
router.patch("/:id/acknowledge-payment", acknowledgePayment);
router.patch("/:id/cancel", cancelJob);

export default router;
