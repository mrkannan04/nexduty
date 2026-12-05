import mongoose from "mongoose";

/**
 * User Model
 * Central identity document. A single phone number can hold multiple roles
 * (dual-role support like Uber Driver / Uber Eats).
 * - role: array of assigned roles ["ready2work", "give2work"]
 * - activeRole: which role context is currently active
 */
const userSchema = new mongoose.Schema(
  {
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    phone: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    // DUAL-ROLE SUPPORT: array of roles
    roles: {
      type: [String],
      enum: ["ready2work", "give2work", "admin"],
      default: [],
    },
    // Backward-compat alias — kept for older middleware reads
    role: {
      type: String,
      enum: ["ready2work", "give2work", "admin"],
    },
    // Which role is currently active for this session
    activeRole: {
      type: String,
      enum: ["ready2work", "give2work", "admin"],
    },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isProfileComplete: {
      type: Boolean,
      default: false,
    },
    // Per-role onboarding progress (step number)
    onboardingStep: {
      ready2work: { type: Number, default: 0 },
      give2work: { type: Number, default: 0 },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isBanned: {
      type: Boolean,
      default: false,
    },
    banReason: String,
    lastLogin: Date,
    loginDevices: [String],
    refreshTokens: [String],
    fcmToken: String,
    otp: String,
    otpExpires: Date,
    // Notification preferences
    notificationPrefs: {
      newJob: { type: Boolean, default: true },
      payment: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      promotions: { type: Boolean, default: false },
    },
    // App settings
    prefersDarkMode: { type: Boolean, default: false },
    preferredLanguage: { type: String, default: "en" },
  },
  {
    timestamps: true,
  }
);

// Virtual: convenience getter for backward compat
userSchema.virtual("currentRole").get(function () {
  return this.activeRole || this.role || (this.roles && this.roles[0]);
});

// Pre-save hook: keep the scalar `role` field in sync with activeRole for legacy middleware
userSchema.pre("save", function () {
  if (this.activeRole) {
    this.role = this.activeRole;
  } else if (this.roles && this.roles.length > 0 && !this.role) {
    this.role = this.roles[0];
    this.activeRole = this.roles[0];
  }
});

export const User = mongoose.model("User", userSchema);
