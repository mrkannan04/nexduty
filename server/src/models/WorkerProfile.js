import mongoose from "mongoose";

const addressSchema = new mongoose.Schema(
  {
    street: String,
    city: String,
    state: String,
    pincode: String,
  },
  { _id: false }
);

const workerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    fullName: String,
    photo: {
      url: String,
      publicId: String,
    },
    gender: {
      type: String,
      enum: ["male", "female", "other"],
    },
    dob: Date,
    bio: String,
    languages: [String],
    currentAddress: addressSchema,
    permanentAddress: addressSchema,
    emergencyContact: {
      name: String,
      phone: String,
      relation: String,
    },
    primarySkill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Skill",
    },
    secondarySkill: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Skill",
      },
    ],
    customCategory: String,
    experience: {
      years: Number,
      certificates: [String],
      portfolio: [String],
    },
    education: [String],
    resumeUrl: String,
    hourlyRate: Number,
    dailyRate: Number,
    monthlySalary: Number,
    workType: [
      {
        type: String,
        enum: ["fulltime", "parttime", "contract", "temporary", "remote", "onsite", "hybrid"],
      },
    ],
    availability: [String],
    isImmediateJoining: {
      type: Boolean,
      default: false,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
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
    verificationStatus: {
      type: String,
      enum: ["pending", "verified", "rejected"],
      default: "pending",
    },
    verificationReason: String,
    totalJobsCompleted: {
      type: Number,
      default: 0,
    },
    successRate: {
      type: Number,
      default: 0,
    },
    onTimePercent: {
      type: Number,
      default: 0,
    },
    cancellationPercent: {
      type: Number,
      default: 0,
    },
    avgRating: {
      type: Number,
      default: 0,
    },
    qualityScore: {
      type: Number,
      default: 0,
    },
    responseTimeMinutes: {
      type: Number,
      default: 0,
    },
    trustScore: {
      type: Number,
      default: 0,
    },
    level: {
      type: Number,
      default: 1,
    },
    xpPoints: {
      type: Number,
      default: 0,
    },
    coins: {
      type: Number,
      default: 0,
    },
    dailyStreak: {
      type: Number,
      default: 0,
    },
    lastActiveDate: Date,
    badges: [String],
    searchRankScore: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
workerProfileSchema.index({ location: "2dsphere" });
workerProfileSchema.index({ primarySkill: 1, verificationStatus: 1, isAvailable: 1 });
workerProfileSchema.index({ avgRating: -1 });
workerProfileSchema.index({ dailyRate: 1 });
workerProfileSchema.index({ trustScore: -1 });

export const WorkerProfile = mongoose.model("WorkerProfile", workerProfileSchema);
