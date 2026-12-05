import express from "express";
import { verifyJWT, restrictTo } from "../middlewares/auth.js";
import { getAiInsights } from "../controllers/insightController.js";

const router = express.Router();

// All insight routes are strictly for Admins
router.use(verifyJWT);
router.use(restrictTo("admin"));

router.route("/").get(getAiInsights);

export default router;
