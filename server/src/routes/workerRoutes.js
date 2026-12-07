import express from "express";
import {
  getProfile,
  updateProfile,
  uploadPhoto,
  updateSkills,
  addCertificate,
  removeCertificate,
  addPortfolioItem,
  removePortfolioItem,
  uploadResume,
  updateEmergencyContact,
  updateRates,
  uploadDocuments,
  getPublicProfile,
  updateLocation,
  toggleAvailability,
  heartbeat,
} from "../controllers/workerController.js";
import { verifyJWT, restrictTo } from "../middlewares/auth.js";
import { upload } from "../middlewares/upload.js";

const router = express.Router();

// ── Public route (no auth required) ──────────────────────
// Employer views a worker's public profile before hiring
router.get("/public/:workerId", getPublicProfile);

// ── Protected worker-only routes ──────────────────────────
router.use(verifyJWT);
router.use(restrictTo("ready2work"));

// Profile READ/UPDATE
router.get("/profile", getProfile);
router.put("/profile", updateProfile);

// Photo upload
router.post("/photo", upload.single("photo"), uploadPhoto);

// Resume upload
router.post("/resume", upload.single("resume"), uploadResume);

// Skills management
router.put("/skills", updateSkills);

// Certificate management
router.post("/certificates", upload.single("certificate"), addCertificate);
router.delete("/certificates", removeCertificate); // body: { url }

// Portfolio management
router.post("/portfolio", upload.single("portfolioItem"), addPortfolioItem);
router.delete("/portfolio", removePortfolioItem); // body: { url }

// Rates & availability
router.put("/rates", updateRates);
router.patch("/availability", toggleAvailability);
router.patch("/heartbeat", heartbeat);

// Emergency contact
router.put("/emergency-contact", updateEmergencyContact);

// Location update
router.put("/location", updateLocation);

// KYC document upload (up to 5 files)
router.post("/kyc", upload.array("documents", 5), uploadDocuments);

export default router;
