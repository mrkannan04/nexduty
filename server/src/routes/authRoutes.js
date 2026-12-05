import { Router } from "express";
import {
  sendOtp,
  verifyOtp,
  adminLogin,
  submitBanAppeal,
  updatePhone,
  setRole,
  addSecondRole,
  switchRole,
  refreshAccessToken,
  logoutUser,
  logoutAllDevices,
  getMe,
  updateNotificationPrefs,
  deleteAccount,
} from "../controllers/authController.js";
import { verifyJWT } from "../middlewares/auth.js";

const router = Router();

// ── Public routes (no JWT required) ──────────────────────
router.post("/send-otp", sendOtp);
router.post("/verify-otp", verifyOtp);
router.post("/admin-login", adminLogin);
router.post("/refresh-token", refreshAccessToken);

// ── Protected routes ──────────────────────────────────────
router.use(verifyJWT); // All routes below require authentication

router.post("/set-role", setRole);
router.post("/add-role", addSecondRole);       // Add second role
router.post("/switch-role", switchRole);       // Switch active role
router.get("/me", getMe);                      // Get current user info
router.put("/phone", updatePhone);               // Update mobile number
router.post("/appeal", submitBanAppeal);
router.put("/notification-prefs", updateNotificationPrefs);
router.delete("/account", deleteAccount);
router.post("/logout", logoutUser);
router.post("/logout-all", logoutAllDevices);

export default router;
