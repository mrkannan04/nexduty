import mongoose from "mongoose";

const documentStatusSchema = new mongoose.Schema(
  {
    url: String,
    publicId: String,
    number: String,
    status: {
      type: String,
      enum: ["pending", "verified", "rejected"],
      default: "pending",
    },
    rejectionReason: String,
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    aadhaar: documentStatusSchema,
    pan: documentStatusSchema,
    drivingLicense: documentStatusSchema,
    passport: {
      url: String,
      publicId: String,
      status: {
        type: String,
        enum: ["pending", "verified", "rejected"],
        default: "pending",
      },
    },
    voterId: {
      url: String,
      publicId: String,
      status: {
        type: String,
        enum: ["pending", "verified", "rejected"],
        default: "pending",
      },
    },
    overallStatus: {
      type: String,
      enum: ["pending", "verified", "rejected"],
      default: "pending",
    },
    adminNote: String,
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    verifiedAt: Date,
  },
  {
    timestamps: true,
  }
);

export const Document = mongoose.model("Document", documentSchema);
