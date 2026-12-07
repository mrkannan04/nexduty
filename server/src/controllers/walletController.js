import Razorpay from "razorpay";
import crypto from "crypto";
import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { ApiError as AppError } from "../utils/ApiError.js";

// Initialize Razorpay with fallback values to prevent startup crashes
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || "rzp_test_fallback",
  key_secret: process.env.RAZORPAY_KEY_SECRET || "fallback_secret",
});

// @desc    Get logged in user's wallet & transaction history
// @route   GET /api/v1/wallet
// @access  Private
export const getWallet = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      const data = memoryStore.getWallet(req.user.id, req.user.role);
      if (req.user.role === "give2work") {
        const ep = memoryStore.employerProfiles.get(req.user.id);
        if (ep && (ep.totalSpent || 0) > (data.wallet.totalSpent || 0)) {
          data.wallet.totalSpent = ep.totalSpent;
        }
      }
      return res.status(200).json({
        status: "success",
        data,
      });
    }

    let wallet = await prisma.wallet.findUnique({ where: { userId: req.user.id } });

    // Auto-create wallet if it doesn't exist (starts at ₹0)
    if (!wallet) {
      wallet = await prisma.wallet.create({
        data: {
          userId: req.user.id,
          userType: req.user.role === "ready2work" ? "worker" : "employer",
          balance: 0,
        },
      });
    }

    if (req.user.role === "give2work") {
      const ep = await prisma.employerProfile.findUnique({
        where: { userId: req.user.id },
        select: { totalSpent: true },
      }).catch(() => null);
      if (ep && (ep.totalSpent || 0) > (wallet.totalSpent || 0)) {
        wallet = await prisma.wallet
          .update({ where: { id: wallet.id }, data: { totalSpent: ep.totalSpent } })
          .catch(() => ({ ...wallet, totalSpent: ep.totalSpent }));
      }
    }

    const transactions = await prisma.transaction.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    res.status(200).json({
      status: "success",
      data: {
        wallet,
        transactions,
      },
    });
  } catch (error) {
    console.warn("⚠️ getWallet fallback to memoryStore:", error.message);
    const data = memoryStore.getWallet(req.user.id, req.user.role);
    res.status(200).json({
      status: "success",
      data,
    });
  }
};

// @desc    Create Razorpay Order for adding funds
// @route   POST /api/v1/wallet/order
// @access  Private
export const createRazorpayOrder = async (req, res, next) => {
  try {
    const { amount } = req.body;
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0 || Number(amount) > 500000) {
      return next(new AppError("Please provide a valid amount between ₹1 and ₹5,00,000", 400));
    }

    if (!getIsPostgresConnected()) {
      const mockOrder = {
        id: `order_${Date.now()}`,
        entity: "order",
        amount: Math.round(amount * 100),
        currency: "INR",
        status: "created",
      };
      return res.status(200).json({
        status: "success",
        data: { order: mockOrder },
      });
    }

    let wallet = await prisma.wallet.findUnique({ where: { userId: req.user.id } });
    if (!wallet) {
      wallet = await prisma.wallet.create({
        data: {
          userId: req.user.id,
          userType: req.user.role === "ready2work" ? "worker" : "employer",
          balance: 0,
        },
      });
    }

    const options = {
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: `receipt_wallet_${wallet.id}_${Date.now()}`,
    };

    const order = await razorpay.orders.create(options);

    await prisma.transaction.create({
      data: {
        walletId: wallet.id,
        userId: req.user.id,
        type: "credit",
        amount,
        description: "Added funds to wallet via Razorpay",
        razorpayOrderId: order.id,
        status: "pending",
      },
    });

    res.status(200).json({
      status: "success",
      data: { order },
    });
  } catch (error) {
    // Graceful fallback for mock payment order in dev
    const mockOrder = {
      id: `order_dev_${Date.now()}`,
      entity: "order",
      amount: Math.round((Number(req.body?.amount) || 1000) * 100),
      currency: "INR",
      status: "created",
    };
    res.status(200).json({
      status: "success",
      data: { order: mockOrder },
    });
  }
};

// @desc    Verify Razorpay payment and credit wallet
// @route   POST /api/v1/wallet/verify
// @access  Private
export const verifyPayment = async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};

    if (!getIsPostgresConnected()) {
      const creditAmt = Number(req.body?.amount);
      if (!Number.isFinite(creditAmt) || creditAmt <= 0 || creditAmt > 500000) {
        return next(new AppError("Please provide a valid positive payment amount", 400));
      }
      if (process.env.NODE_ENV === "production" && process.env.RAZORPAY_KEY_SECRET) {
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
          return next(new AppError("Payment verification details missing", 400));
        }
        const expected = crypto
          .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
          .update(`${razorpay_order_id}|${razorpay_payment_id}`)
          .digest("hex");
        const sigBuf = Buffer.from(String(razorpay_signature));
        const expBuf = Buffer.from(expected);
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
          return next(new AppError("Payment signature verification failed", 400));
        }
      }
      const { wallet } = memoryStore.getWallet(req.user.id, req.user.role);
      wallet.balance += creditAmt;
      const transaction = memoryStore.addTransaction(wallet, {
        userId: req.user.id,
        type: "credit",
        amount: creditAmt,
        description: "Added funds to wallet",
        status: "success",
      });
      memoryStore.saveToDisk();
      return res.status(200).json({
        status: "success",
        message: "Payment verified and wallet credited",
        data: { wallet, transaction },
      });
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return next(new AppError("Payment details missing", 400));
    }

    const shasum = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "fallback_secret");
    shasum.update(`${razorpay_order_id}|${razorpay_payment_id}`);
    const digest = shasum.digest("hex");

    const sigBuf = Buffer.from(String(razorpay_signature));
    const expBuf = Buffer.from(digest);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return next(new AppError("Payment signature verification failed", 400));
    }

    const transaction = await prisma.transaction.findFirst({
      where: { razorpayOrderId: razorpay_order_id, userId: req.user.id },
    });
    if (!transaction) {
      return next(new AppError("Transaction record not found", 404));
    }

    if (transaction.status === "success") {
      return next(new AppError("Payment already processed", 400));
    }

    await prisma.transaction.update({
      where: { id: transaction.id },
      data: {
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        status: "success",
      },
    });

    const wallet = await prisma.wallet.update({
      where: { id: transaction.walletId },
      data: { balance: { increment: transaction.amount } },
    });

    res.status(200).json({
      status: "success",
      message: "Payment verified and wallet credited successfully",
      data: { wallet },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update bank account details
// @route   POST /api/v1/wallet/withdraw
// @access  Private (ready2work only)
export const updateBankAccount = async (req, res, next) => {
  try {
    const { bankAccount } = req.body;
    if (!bankAccount?.accountNumber || !bankAccount?.ifsc || !bankAccount?.bankName || !bankAccount?.holder) {
      return next(new AppError("Please provide complete bank account details", 400));
    }

    if (!getIsPostgresConnected()) {
      const { wallet } = memoryStore.getWallet(req.user.id, req.user.role);
      wallet.bankAccount = bankAccount;
      return res.status(200).json({
        status: "success",
        message: "Bank account updated successfully.",
        data: { wallet },
      });
    }

    let wallet = await prisma.wallet.findUnique({ where: { userId: req.user.id } });
    if (!wallet) {
      wallet = await prisma.wallet.create({
        data: {
          userId: req.user.id,
          userType: req.user.role === "ready2work" ? "worker" : "employer",
          balance: 0,
        },
      });
    }

    const updatedWallet = await prisma.wallet.update({
      where: { id: wallet.id },
      data: {
        bankAccountNumber: String(bankAccount.accountNumber),
        bankIfsc: String(bankAccount.ifsc),
        bankName: String(bankAccount.bankName),
        bankHolder: String(bankAccount.holder),
      },
    });

    res.status(200).json({
      status: "success",
      message: "Bank account updated successfully.",
      data: { wallet: updatedWallet },
    });
  } catch (error) {
    next(error);
  }
};

export const withdrawFunds = async (req, res, next) => {
  try {
    const { amount, bankAccount, upiId } = req.body;
    const amountNum = Number(amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return next(new AppError("Please provide a valid positive withdrawal amount", 400));
    }

    if (!getIsPostgresConnected()) {
      const { wallet } = memoryStore.getWallet(req.user.id, req.user.role);
      if (amountNum > wallet.balance) {
        return next(new AppError("Insufficient balance for withdrawal", 400));
      }
      wallet.balance = Math.max(0, wallet.balance - amountNum);
      const transaction = memoryStore.addTransaction(wallet, {
        userId: req.user.id,
        type: "withdrawal",
        amount: amountNum,
        description: `Withdrawal request to ${upiId ? "UPI: " + upiId : "Bank Account"}`,
        status: "pending",
      });
      memoryStore.saveToDisk();
      return res.status(200).json({
        status: "success",
        message: "Withdrawal request submitted successfully.",
        data: { wallet, transaction },
      });
    }

    const wallet = await prisma.wallet.findUnique({ where: { userId: req.user.id } });
    if (!wallet || wallet.balance < amountNum) {
      return next(new AppError("Insufficient balance for withdrawal", 400));
    }

    const updatedWallet = await prisma.wallet.update({
      where: { id: wallet.id },
      data: {
        balance: { decrement: amountNum },
        pendingWithdrawal: { increment: amountNum },
        ...(bankAccount?.accountNumber && { bankAccountNumber: String(bankAccount.accountNumber) }),
        ...(bankAccount?.ifsc && { bankIfsc: String(bankAccount.ifsc) }),
        ...(bankAccount?.bankName && { bankName: String(bankAccount.bankName) }),
        ...(bankAccount?.holder && { bankHolder: String(bankAccount.holder) }),
        ...(upiId && { upiId: String(upiId) }),
      },
    });

    const transaction = await prisma.transaction.create({
      data: {
        walletId: wallet.id,
        userId: req.user.id,
        type: "withdrawal",
        amount: amountNum,
        description: `Withdrawal request to ${upiId ? "UPI: " + upiId : "Bank Account"}`,
        status: "pending",
      },
    });

    res.status(200).json({
      status: "success",
      message: "Withdrawal request submitted successfully.",
      data: { wallet: updatedWallet, transaction },
    });
  } catch (error) {
    next(error);
  }
};
