import express from "express";
import {
  getProfile,
  updateProfile,
  uploadPhoto,
  saveWorker,
  unsaveWorker,
  getSavedWorkers,
  updateLocation,
} from "../controllers/employerController.js";
import { verifyJWT, restrictTo } from "../middlewares/auth.js";
import { upload } from "../middlewares/upload.js";

const router = express.Router();

// All employer routes require JWT + give2work role
router.use(verifyJWT);
router.use(restrictTo("give2work"));

// Profile
router.get("/profile", getProfile);
router.put("/profile", updateProfile);

// Photo / logo upload
router.post("/photo", upload.single("photo"), uploadPhoto);

// Location
router.put("/location", updateLocation);

// Saved workers
router.get("/saved-workers", getSavedWorkers);
router.post("/saved-workers/:workerId", saveWorker);
router.delete("/saved-workers/:workerId", unsaveWorker);

export default router;
