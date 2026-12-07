import express from "express";
import { searchWorkers, getWorkerProfile, getCurrentGeo } from "../controllers/searchController.js";
import { verifyJWT, restrictTo } from "../middlewares/auth.js";

const router = express.Router();

router.use(verifyJWT);

router.get("/geo", getCurrentGeo);
router.get("/workers", restrictTo("give2work", "admin"), searchWorkers);
router.get("/worker/:workerId", restrictTo("give2work", "admin"), getWorkerProfile);

export default router;
