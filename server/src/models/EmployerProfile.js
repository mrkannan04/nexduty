import mongoose from "mongoose";

const employerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    // Basic info
    fullName: String,
    companyName: String,
    businessType: String,
    email: String,
    gstNumber: String,
    panNumber: String,
    website: String,

    // Photo / Logo
    photo: {
      url: String,
      publicId: String,
    },

    // Address
    address: {
      street: String,
      city: String,
      state: String,
      pincode: String,
    },

    // Geolocation (for nearby worker search context)
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [0, 0],
      },
      address: String,
      city: String,
      state: String,
    },

    // Saved workers list
    savedWorkers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "WorkerProfile",
      },
    ],

    // Profile verification (for GST/business type changes)
    verificationStatus: {
      type: String,
      enum: ["pending", "verified", "rejected"],
      default: "pending",
    },
    verificationReason: String,

    // Profile completeness
    isProfileComplete: {
      type: Boolean,
      default: false,
    },

    // Gamification
    rewardPoints: {
      type: Number,
      default: 0,
    },
    loyaltyTier: {
      type: String,
      enum: ["bronze", "silver", "gold", "platinum"],
      default: "bronze",
    },

    // Stats
    totalJobsPosted: { type: Number, default: 0 },
    totalJobsCompleted: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
  },
  {
    timestamps: true,
  }
);

// Geo index for location-based queries
employerProfileSchema.index({ location: "2dsphere" });

export const EmployerProfile = mongoose.model("EmployerProfile", employerProfileSchema);
