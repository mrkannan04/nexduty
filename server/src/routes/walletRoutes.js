import express from "express";
import { getWallet, createRazorpayOrder, verifyPayment, updateBankAccount, withdrawFunds } from "../controllers/walletController.js";
import { verifyJWT, restrictTo } from "../middlewares/auth.js";

const router = express.Router();

router.use(verifyJWT);

router.get("/", getWallet);
router.get("/me", getWallet);
router.get("/transactions", getWallet);
router.post("/order", createRazorpayOrder);
router.post("/verify", verifyPayment);
router.put("/bank-account", updateBankAccount);
router.post("/withdraw", restrictTo("ready2work"), withdrawFunds);

export default router;
