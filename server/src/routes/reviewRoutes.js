import express from "express";
import { createReview, getWorkerReviews } from "../controllers/reviewController.js";
import { verifyJWT, restrictTo } from "../middlewares/auth.js";

const router = express.Router();

router.get("/worker/:workerId", getWorkerReviews);

router.use(verifyJWT);
router.post("/", restrictTo("give2work"), createReview);

export default router;
