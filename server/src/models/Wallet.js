import mongoose from "mongoose";

const walletSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    userType: {
      type: String,
      enum: ["worker", "employer"],
      required: true,
    },
    balance: {
      type: Number,
      default: 0,
    },
    totalEarned: {
      type: Number,
      default: 0,
    },
    totalSpent: {
      type: Number,
      default: 0,
    },
    bankAccount: {
      accountNumber: String,
      ifsc: String,
      bankName: String,
      holder: String,
    },
    upiId: String,
    pendingWithdrawal: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

export const Wallet = mongoose.model("Wallet", walletSchema);
