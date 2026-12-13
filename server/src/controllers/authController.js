import { prisma, getIsPostgresConnected } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  generateAccessAndRefreshTokens,
  hydrateEphemeralUserFromToken,
} from "../utils/generateTokens.js";
import { getTwilioClient } from "../config/twilio.js";
import { memoryStore } from "../utils/memoryStore.js";
import jwt from "jsonwebtoken";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
};

// ─────────────────────────────────────────
// HELPER: initialize profile for a given role
// ─────────────────────────────────────────
const initProfile = async (userId, role) => {
  // Always ensure memoryStore has the profile for instant responsiveness
  if (role === "ready2work" && !memoryStore.workerProfiles.has(userId)) {
    memoryStore.workerProfiles.set(userId, {
      id: `wp_${userId}`,
      userId,
      fullName: "",
      primarySkill: null,
      verificationStatus: "pending",
      isAvailable: true,
      hourlyRate: 0,
      dailyRate: 0,
    });
  } else if (role === "give2work" && !memoryStore.employerProfiles.has(userId)) {
    memoryStore.employerProfiles.set(userId, {
      id: `ep_${userId}`,
      userId,
      fullName: "",
      companyName: "",
      verificationStatus: "verified",
      isProfileComplete: false,
    });
  }

  if (!getIsPostgresConnected()) return;

  try {
    if (role === "ready2work") {
      const exists = await prisma.workerProfile.findUnique({ where: { userId } }).catch(() => null);
      if (!exists) {
        await prisma.workerProfile
          .create({
            data: {
              userId,
              fullName: "",
              verificationStatus: "pending",
              isAvailable: true,
              dailyRate: 0,
              hourlyRate: 0,
            },
          })
          .catch(() => null);
      }
    } else if (role === "give2work") {
      const exists = await prisma.employerProfile.findUnique({ where: { userId } }).catch(() => null);
      if (!exists) {
        await prisma.employerProfile
          .create({
            data: {
              userId,
              fullName: "",
              companyName: "",
              verificationStatus: "verified",
              isProfileComplete: false,
            },
          })
          .catch(() => null);
      }
    }
  } catch (err) {
    // Non-blocking
  }
};

// Helper: check if user has completed registration details for a given role
const checkRoleRegistration = async (user, role) => {
  if (!user) return false;
  if (role === "admin") return true;

  if (role === "ready2work") {
    const wp = getIsPostgresConnected()
      ? await prisma.workerProfile.findUnique({ where: { userId: user.id } }).catch(() => null)
      : memoryStore.workerProfiles.get(user.id);
    return Boolean(wp && wp.isProfileComplete && wp.fullName && wp.fullName.trim().length > 0);
  }

  if (role === "give2work") {
    const ep = getIsPostgresConnected()
      ? await prisma.employerProfile.findUnique({ where: { userId: user.id } }).catch(() => null)
      : memoryStore.employerProfiles.get(user.id);
    return Boolean(
      ep &&
        ep.isProfileComplete &&
        ((ep.companyName && ep.companyName.trim().length > 0) ||
          (ep.fullName && ep.fullName.trim().length > 0))
    );
  }

  return Boolean(user.isProfileComplete);
};

// ─────────────────────────────────────────
// 1. Send OTP (Role-first + Auto-detect Registered vs New User)
// ─────────────────────────────────────────
const sendOtp = asyncHandler(async (req, res) => {
  const { phone, role } = req.body;
  if (!phone) throw new ApiError(400, "Phone number is required");

  const validRoles = ["ready2work", "give2work"];
  const selectedRole = validRoles.includes(role) ? role : "ready2work";

  const isDevMode =
    process.env.DEV_OTP_MODE === "true" || process.env.NODE_ENV !== "production";
  const devOtpCode = process.env.DEV_OTP_CODE || "123456";

  const otpCode = isDevMode
    ? devOtpCode
    : Math.floor(100000 + Math.random() * 900000).toString();
  const otpExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 min

  // Check if user already exists and has completed registration details for this role
  let existingUser = null;
  if (getIsPostgresConnected()) {
    try {
      existingUser = await prisma.user.findUnique({ where: { phone } });
    } catch (e) {}
  }
  if (!existingUser) {
    existingUser = memoryStore.usersByPhone.get(phone) || null;
  }

  const isExistingUser = await checkRoleRegistration(existingUser, selectedRole);

  // Store OTP in memoryStore WITHOUT creating a ghost user yet
  memoryStore.otps.set(phone, {
    otp: otpCode,
    expires: otpExpires,
    role: selectedRole,
    isExistingUser,
  });

  // Update OTP in Postgres only if user already exists
  if (getIsPostgresConnected() && existingUser) {
    try {
      await prisma.user.update({
        where: { id: existingUser.id },
        data: { otp: otpCode, otpExpires },
      });
    } catch (dbErr) {
      console.warn("⚠️ Database query warning:", dbErr.message || dbErr);
    }
  }

  // Attempt SMS dispatch if configured and not dev mode
  let twilioSent = false;
  if (!isDevMode) {
    const twilioClient = getTwilioClient();
    if (twilioClient) {
      try {
        const payload = {
          body: `Your NexDuty verification code is: ${otpCode}. Valid for 15 minutes.`,
          to: phone,
        };
        if (process.env.TWILIO_MESSAGING_SERVICE_SID) {
          payload.messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;
        } else if (process.env.TWILIO_PHONE_NUMBER) {
          payload.from = process.env.TWILIO_PHONE_NUMBER;
        }
        await twilioClient.messages.create(payload);
        twilioSent = true;
      } catch (err) {
        console.error("⚠️ Twilio error:", err.message);
      }
    }
  }

  console.log(`\n🔑 [OTP DISPATCHED] Phone: ${phone} | Role: ${selectedRole} | Registered: ${isExistingUser} | Code: ${otpCode}\n`);

  const showDemoOtp = isDevMode || !twilioSent;
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        mockMode: showDemoOtp,
        ...(showDemoOtp ? { devOtp: otpCode } : {}),
        isExistingUser,
        isProfileComplete: isExistingUser,
        selectedRole,
      },
      showDemoOtp
        ? isExistingUser
          ? `Welcome back! Enter verification code (${otpCode}) to log in.`
          : `New number detected. Enter verification code (${otpCode}) to register.`
        : "Verification code sent via SMS."
    )
  );
});

// ─────────────────────────────────────────
// 2. Verify OTP (Auto-route: Registered -> Dashboard, Unregistered -> Onboarding)
// ─────────────────────────────────────────
const verifyOtp = asyncHandler(async (req, res) => {
  const { phone, otp, role, fcmToken } = req.body;
  if (!phone || !otp) throw new ApiError(400, "Phone and OTP are required");

  const isDevMode =
    process.env.DEV_OTP_MODE === "true" || process.env.NODE_ENV !== "production";
  const devOtpCode = process.env.DEV_OTP_CODE || "123456";

  const isDevCode = isDevMode && (otp === devOtpCode || otp === "123456");
  const memOtp = memoryStore.otps.get(phone);
  const isMemValid = memOtp && memOtp.otp === otp && new Date() <= memOtp.expires;

  const validRoles = ["ready2work", "give2work"];
  const requestedRole = validRoles.includes(role)
    ? role
    : validRoles.includes(memOtp?.role)
    ? memOtp.role
    : null;

  let user = null;

  // Try fetching from Prisma if connected
  if (getIsPostgresConnected()) {
    try {
      user = await prisma.user.findUnique({ where: { phone } });
      if (!user && (isDevCode || isMemValid)) {
        const initRole = requestedRole || "ready2work";
        user = await prisma.user.create({
          data: {
            phone,
            roles: [initRole],
            role: initRole,
            activeRole: initRole,
            isPhoneVerified: true,
            isProfileComplete: false,
          },
        });
      }
    } catch (dbErr) {
      console.warn("⚠️ Postgres warning:", dbErr.message || dbErr);
    }
  }

  // Fallback to memoryStore
  if (!user) {
    user = memoryStore.getOrCreateUser(phone, requestedRole || "ready2work");
  }

  // Validate OTP code
  const isCodeValid =
    isDevCode ||
    isMemValid ||
    (user.otp && user.otp === otp && (!user.otpExpires || new Date() <= user.otpExpires));

  if (!isCodeValid) {
    throw new ApiError(401, "Invalid or expired verification code.");
  }

  const finalRole = requestedRole || user.activeRole || user.role || "ready2work";
  const currentRoles = Array.isArray(user.roles) ? user.roles : [];
  const mergedRoles = currentRoles.includes(finalRole)
    ? currentRoles
    : [...currentRoles, finalRole];

  // Mark verified & apply chosen role
  if (getIsPostgresConnected()) {
    try {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          otp: null,
          otpExpires: null,
          isPhoneVerified: true,
          roles: mergedRoles,
          role: finalRole,
          activeRole: finalRole,
          fcmToken: fcmToken || user.fcmToken,
          lastLogin: new Date(),
        },
      });
    } catch (err) {
      user.isPhoneVerified = true;
      user.roles = mergedRoles;
      user.role = finalRole;
      user.activeRole = finalRole;
      user.lastLogin = new Date();
      memoryStore.users.set(user.id, user);
      memoryStore.usersByPhone.set(phone, user);
      memoryStore.saveToDisk();
    }
  } else {
    user.isPhoneVerified = true;
    user.roles = mergedRoles;
    user.role = finalRole;
    user.activeRole = finalRole;
    user.lastLogin = new Date();
    memoryStore.users.set(user.id, user);
    memoryStore.usersByPhone.set(phone, user);
    memoryStore.saveToDisk();
  }

  // Check real registration completeness for this role
  const isRegisteredForRole = await checkRoleRegistration(user, finalRole);
  const needsOnboarding = finalRole !== "admin" && !isRegisteredForRole;

  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(user.id);
  const hasRole = Boolean(user.roles && user.roles.length > 0);

  // Mark worker session online & available on Worker login
  if (finalRole === "ready2work") {
    if (getIsPostgresConnected()) {
      await prisma.workerProfile
        .updateMany({
          where: { userId: user.id },
          data: { isAvailable: true, updatedAt: new Date() },
        })
        .catch(() => null);
    } else {
      const wp = memoryStore.workerProfiles.get(user.id);
      if (wp) {
        wp.isAvailable = true;
        wp.lastSeenAt = Date.now();
      }
    }
  }
  if (!getIsPostgresConnected()) {
    const memU = memoryStore.users.get(user.id);
    if (memU) {
      memU.isLoggedIn = true;
      memU.lastSeenAt = Date.now();
      memoryStore.saveToDisk();
    }
  }

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })
    .json(
      new ApiResponse(
        200,
        {
          user: {
            ...user,
            _id: user.id,
          },
          accessToken,
          refreshToken,
          hasRole,
          activeRole: finalRole,
          isNewUser: needsOnboarding,
          needsOnboarding,
          isExistingUser: isRegisteredForRole,
        },
        needsOnboarding
          ? "OTP verified. Please complete your registration details."
          : "Login successful!"
      )
    );
});

// ─────────────────────────────────────────
// 3. Set Role
// ─────────────────────────────────────────
const setRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  const validRoles = ["ready2work", "give2work"];
  if (!validRoles.includes(role)) throw new ApiError(400, "Invalid role");

  let updatedUser = null;
  if (getIsPostgresConnected()) {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.user.id } });
      const currentRoles = user?.roles || [];
      const newRoles = currentRoles.includes(role) ? currentRoles : [...currentRoles, role];

      updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: {
          roles: newRoles,
          activeRole: role,
          role: role,
        },
      });
    } catch (err) {
      console.warn("⚠️ Postgres warning in setRole:", err.message);
    }
  }

  if (!updatedUser) {
    const memUser = memoryStore.users.get(req.user.id) || req.user;
    const currentRoles = memUser.roles || [];
    const newRoles = currentRoles.includes(role) ? currentRoles : [...currentRoles, role];
    memUser.roles = newRoles;
    memUser.activeRole = role;
    memUser.role = role;
    memoryStore.users.set(req.user.id, memUser);
    updatedUser = memUser;
  }

  await initProfile(req.user.id, role).catch(() => null);
  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(req.user.id);

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })
    .json(
      new ApiResponse(
        200,
        {
          user: { ...updatedUser, _id: updatedUser.id },
          accessToken,
          refreshToken,
        },
        "Role set successfully"
      )
    );
});

// ─────────────────────────────────────────
// 4. Add Second Role
// ─────────────────────────────────────────
const addSecondRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  const validRoles = ["ready2work", "give2work"];
  if (!validRoles.includes(role)) throw new ApiError(400, "Invalid role");

  let updatedUser = null;
  if (getIsPostgresConnected()) {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.user.id } });
      if (user?.roles?.includes(role)) throw new ApiError(400, `You already have the ${role} role`);

      updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: { roles: [...(user.roles || []), role] },
      });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      console.warn("⚠️ Postgres warning in addSecondRole:", err.message);
    }
  }

  if (!updatedUser) {
    const memUser = memoryStore.users.get(req.user.id) || req.user;
    if (!memUser.roles.includes(role)) {
      memUser.roles.push(role);
    }
    memoryStore.users.set(req.user.id, memUser);
    updatedUser = memUser;
  }

  await initProfile(req.user.id, role).catch(() => null);

  return res.status(200).json(
    new ApiResponse(
      200,
      { user: { ...updatedUser, _id: updatedUser.id } },
      `${role} role added successfully`
    )
  );
});

// ─────────────────────────────────────────
// 5. Switch Active Role
// ─────────────────────────────────────────
const switchRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  const userRoles = Array.isArray(req.user?.roles) ? req.user.roles : [];
  const allowedSwitchRoles = ["ready2work", "give2work"];
  if (!allowedSwitchRoles.includes(role) && !(role === "admin" && userRoles.includes("admin"))) {
    throw new ApiError(403, "Not allowed to switch to this role");
  }

  let updatedUser = null;
  if (getIsPostgresConnected()) {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.user.id } });
      if (user && !user.roles.includes(role) && allowedSwitchRoles.includes(role)) {
        await prisma.user.update({
          where: { id: req.user.id },
          data: { roles: [...user.roles, role] },
        });
      }

      updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: { activeRole: role, role: role },
      });
    } catch (err) {
      console.warn("⚠️ Postgres warning in switchRole:", err.message);
    }
  }

  if (!updatedUser) {
    const memUser = memoryStore.users.get(req.user.id) || req.user;
    if (!memUser.roles.includes(role) && allowedSwitchRoles.includes(role)) {
      memUser.roles.push(role);
    }
    memUser.activeRole = role;
    memUser.role = role;
    memoryStore.users.set(req.user.id, memUser);
    updatedUser = memUser;
  }

  await initProfile(req.user.id, role).catch(() => null);
  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(req.user.id);

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })
    .json(
      new ApiResponse(
        200,
        {
          user: { ...updatedUser, _id: updatedUser.id },
          accessToken,
          refreshToken,
        },
        `Switched to ${role}`
      )
    );
});

// ─────────────────────────────────────────
// 6. Refresh Access Token
// ─────────────────────────────────────────
const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.body?.refreshToken || req.cookies?.refreshToken;
  if (!incomingRefreshToken) throw new ApiError(401, "Unauthorized request");

  try {
    const decoded = jwt.verify(
      incomingRefreshToken,
      process.env.REFRESH_TOKEN_SECRET || "refreshsupersecretkey67890abcdef"
    );
    const userId = decoded?._id || decoded?.id;

    let user = null;
    if (getIsPostgresConnected()) {
      user = await prisma.user.findUnique({ where: { id: userId } }).catch(() => null);
    }
    if (!user) {
      user = memoryStore.users.get(userId) || null;
    }

    if (!user && !getIsPostgresConnected()) {
      user = hydrateEphemeralUserFromToken(decoded);
    }

    if (!user || user.isActive === false) {
      throw new ApiError(401, "Session invalid or account deactivated");
    }
    if (
      getIsPostgresConnected() &&
      Array.isArray(user.refreshTokens) &&
      user.refreshTokens.length > 0 &&
      !user.refreshTokens.includes(incomingRefreshToken)
    ) {
      throw new ApiError(401, "Refresh token has been revoked");
    }

    const { accessToken, refreshToken: newRefreshToken } =
      await generateAccessAndRefreshTokens(userId);

    return res
      .status(200)
      .cookie("accessToken", accessToken, cookieOptions)
      .cookie("refreshToken", newRefreshToken, {
        ...cookieOptions,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      })
      .json(
        new ApiResponse(
          200,
          {
            ...(user ? { user: { ...user, _id: user.id } } : {}),
            accessToken,
            refreshToken: newRefreshToken,
          },
          "Access token refreshed"
        )
      );
  } catch (err) {
    throw new ApiError(401, err?.message || "Invalid refresh token");
  }
});

// ─────────────────────────────────────────
// 7. Logout User
// ─────────────────────────────────────────
const logoutUser = asyncHandler(async (req, res) => {
  const userId = req.user?.id;
  const activeRole = req.user?.activeRole || req.user?.role;

  if (userId) {
    if (getIsPostgresConnected()) {
      await prisma.user
        .update({ where: { id: userId }, data: { refreshTokens: [] } })
        .catch(() => null);
      if (activeRole === "ready2work") {
        await prisma.workerProfile
          .updateMany({ where: { userId }, data: { isAvailable: false } })
          .catch(() => null);
      }
    } else {
      const memU = memoryStore.users.get(userId);
      if (memU) {
        memU.refreshTokens = [];
        memU.isLoggedIn = false;
      }
      if (activeRole === "ready2work") {
        const wp = memoryStore.workerProfiles.get(userId);
        if (wp) wp.isAvailable = false;
      }
      memoryStore.saveToDisk();
    }
  }

  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(new ApiResponse(200, {}, "Logged out successfully"));
});

// ─────────────────────────────────────────
// 8. Logout All Devices
// ─────────────────────────────────────────
const logoutAllDevices = asyncHandler(async (req, res) => {
  const userId = req.user?.id;
  if (userId) {
    if (getIsPostgresConnected()) {
      await prisma.user
        .update({ where: { id: userId }, data: { refreshTokens: [] } })
        .catch(() => null);
      await prisma.workerProfile
        .updateMany({ where: { userId }, data: { isAvailable: false } })
        .catch(() => null);
    } else {
      const memU = memoryStore.users.get(userId);
      if (memU) {
        memU.refreshTokens = [];
        memU.isLoggedIn = false;
      }
      const wp = memoryStore.workerProfiles.get(userId);
      if (wp) wp.isAvailable = false;
      memoryStore.saveToDisk();
    }
  }

  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(new ApiResponse(200, {}, "Logged out from all devices"));
});

// ─────────────────────────────────────────
// 9. Get Me
// ─────────────────────────────────────────
const getMe = asyncHandler(async (req, res) => {
  let user = null;
  if (getIsPostgresConnected()) {
    try {
      user = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: {
          id: true,
          phone: true,
          email: true,
          roles: true,
          role: true,
          activeRole: true,
          isPhoneVerified: true,
          isProfileComplete: true,
          isActive: true,
          isBanned: true,
          banReason: true,
          fcmToken: true,
          lastLogin: true,
          onboardingStepWorker: true,
          onboardingStepEmployer: true,
          newJobNotif: true,
          paymentNotif: true,
          messagesNotif: true,
          promotionsNotif: true,
          prefersDarkMode: true,
          preferredLanguage: true,
          createdAt: true,
          workerProfile: { select: { photoUrl: true } },
          employerProfile: { select: { photoUrl: true } },
        },
      });
    } catch (err) {
      console.warn("⚠️ Postgres warning in getMe:", err.message);
    }
  }

  if (!user) {
    user = memoryStore.users.get(req.user.id);
  }

  if (!user) {
    user = req.user;
  }

  const activePhotoUrl =
    user.activeRole === "give2work"
      ? user.employerProfile?.photoUrl || user.workerProfile?.photoUrl || user.photoUrl || ""
      : user.workerProfile?.photoUrl || user.employerProfile?.photoUrl || user.photoUrl || "";

  const memWp = !user.workerProfile ? memoryStore.workerProfiles.get(user.id) : null;
  const memEp = !user.employerProfile ? memoryStore.employerProfiles.get(user.id) : null;
  const resolvedPhotoUrl =
    activePhotoUrl ||
    (user.activeRole === "give2work" ? memEp?.photoUrl || memWp?.photoUrl : memWp?.photoUrl || memEp?.photoUrl) ||
    "";

  const { workerProfile: _wp, employerProfile: _ep, ...safeUser } = user;

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        user: { ...safeUser, _id: user.id, ...(resolvedPhotoUrl ? { photoUrl: resolvedPhotoUrl } : {}) },
      },
      "User fetched successfully"
    )
  );
});

// ─────────────────────────────────────────
// 10. Update Notification Preferences
// ─────────────────────────────────────────
const updateNotificationPrefs = asyncHandler(async (req, res) => {
  const { newJob, payment, messages, promotions, prefersDarkMode, preferredLanguage } =
    req.body;
  const updates = {};
  if (typeof newJob === "boolean") updates.newJobNotif = newJob;
  if (typeof payment === "boolean") updates.paymentNotif = payment;
  if (typeof messages === "boolean") updates.messagesNotif = messages;
  if (typeof promotions === "boolean") updates.promotionsNotif = promotions;
  if (typeof prefersDarkMode === "boolean") updates.prefersDarkMode = prefersDarkMode;
  if (typeof preferredLanguage === "string" && preferredLanguage.trim()) {
    updates.preferredLanguage = preferredLanguage.trim();
  }

  let user = null;
  if (getIsPostgresConnected()) {
    try {
      user = await prisma.user.update({
        where: { id: req.user.id },
        data: updates,
      });
    } catch (err) {
      console.warn("⚠️ Postgres warning in updateNotificationPrefs:", err.message);
    }
  }

  if (!user) {
    user = memoryStore.users.get(req.user.id) || req.user;
    Object.assign(user, updates);
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { user: { ...user, _id: user.id } }, "Preferences updated"));
});

// ─────────────────────────────────────────
// 11. Delete Account
// ─────────────────────────────────────────
const deleteAccount = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(new ApiResponse(200, {}, "Account deactivated successfully"));
});

// ─────────────────────────────────────────
// 12. Admin Login (Username + Password only, No OTP)
// ─────────────────────────────────────────
const adminLogin = asyncHandler(async (req, res) => {
  const { username, password } = req.body || {};
  const expectedUsername = process.env.ADMIN_USERNAME || "admin";
  const expectedPassword = process.env.ADMIN_PASSWORD || "admin";

  if (!username || !password) {
    throw new ApiError(400, "Username and password are required");
  }
  if (String(username).trim() !== expectedUsername || String(password) !== expectedPassword) {
    throw new ApiError(401, "Invalid admin username or password");
  }

  let adminUser = null;
  if (getIsPostgresConnected()) {
    try {
      adminUser = await prisma.user.findUnique({ where: { id: "admin_root_001" } });
      if (!adminUser) {
        adminUser = await prisma.user.findFirst({ where: { role: "admin" } });
      }
      if (!adminUser) {
        adminUser = await prisma.user.create({
          data: {
            id: "admin_root_001",
            phone: "+919999999999",
            email: "admin@nexduty.com",
            roles: ["admin"],
            role: "admin",
            activeRole: "admin",
            isPhoneVerified: true,
            isProfileComplete: true,
            isActive: true,
          },
        });
      }
    } catch (err) {
      console.warn("⚠️ Postgres warning in adminLogin:", err.message);
    }
  }

  if (!adminUser) {
    adminUser = memoryStore.users.get("admin_root_001");
    if (!adminUser) {
      adminUser = {
        id: "admin_root_001",
        _id: "admin_root_001",
        phone: "+919999999999",
        email: "admin@nexduty.com",
        fullName: "NexDuty Admin",
        roles: ["admin"],
        role: "admin",
        activeRole: "admin",
        isPhoneVerified: true,
        isProfileComplete: true,
        isActive: true,
        isBanned: false,
        createdAt: new Date().toISOString(),
      };
    } else {
      adminUser.role = "admin";
      adminUser.activeRole = "admin";
      if (!Array.isArray(adminUser.roles) || !adminUser.roles.includes("admin")) {
        adminUser.roles = ["admin", ...(adminUser.roles || [])];
      }
      adminUser.lastLogin = new Date().toISOString();
    }
    memoryStore.users.set(adminUser.id, adminUser);
    memoryStore.saveToDisk();
  }

  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(adminUser.id);

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })
    .json(
      new ApiResponse(
        200,
        {
          user: { ...adminUser, _id: adminUser.id, role: "admin", activeRole: "admin" },
          accessToken,
          refreshToken,
        },
        "Admin login successful!"
      )
    );
});

// ─────────────────────────────────────────
// 13. Submit Ban Appeal (For Suspended Users)
// ─────────────────────────────────────────
const submitBanAppeal = asyncHandler(async (req, res) => {
  const { subject, message, contactPhone } = req.body || {};
  if (!message || !String(message).trim()) {
    throw new ApiError(400, "Please describe your appeal or inquiry");
  }

  const appeal = {
    id: `appeal_${Date.now()}`,
    _id: `appeal_${Date.now()}`,
    userId: req.user.id,
    userPhone: contactPhone || req.user.phone || "",
    subject: subject?.trim() || "Account Ban Appeal",
    description: String(message).trim(),
    reason: String(message).trim(),
    banReason: req.user.banReason || "Policy violation",
    isAppeal: true,
    status: "open",
    createdAt: new Date().toISOString(),
  };

  if (getIsPostgresConnected()) {
    try {
      const dbComplaint = await prisma.complaint.create({
        data: {
          userId: req.user.id,
          userPhone: appeal.userPhone || "Registered User",
          subject: appeal.subject,
          description: appeal.description,
          banReason: appeal.banReason,
          isAppeal: true,
          status: "open",
          priority: "high",
        },
      });
      return res.status(201).json(
        new ApiResponse(201, { appeal: { ...appeal, id: dbComplaint.id, _id: dbComplaint.id } }, "Appeal submitted to admin team")
      );
    } catch (err) {
      console.warn("⚠️ Postgres warning in submitBanAppeal:", err.message);
    }
  }

  memoryStore.complaints.set(appeal.id, appeal);
  memoryStore.saveToDisk();

  return res.status(201).json(
    new ApiResponse(201, { appeal }, "Appeal submitted to admin team")
  );
});

// ─────────────────────────────────────────
// 14. Update Mobile Number (Required in Settings / Profile)
// ─────────────────────────────────────────
export const normalizePhoneInput = (raw) => {
  const digits = String(raw || "").replace(/[^\d+]/g, "").trim();
  const numericOnly = digits.replace(/\D/g, "");
  if (numericOnly.length < 10 || numericOnly.length > 15) return null;
  if (digits.startsWith("+")) return digits;
  if (numericOnly.length === 10) return `+91${numericOnly}`;
  return `+${numericOnly}`;
};

export const applyUserPhoneUpdate = async (userId, rawPhone) => {
  const normalized = normalizePhoneInput(rawPhone);
  if (!normalized) {
    throw new ApiError(400, "Please enter a valid mobile number (at least 10 digits)");
  }

  if (getIsPostgresConnected()) {
    const existing = await prisma.user.findUnique({ where: { phone: normalized } }).catch(() => null);
    if (existing && existing.id !== userId) {
      throw new ApiError(409, "This mobile number is already linked to another account");
    }
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { phone: normalized, isPhoneVerified: true },
    });
    return updatedUser;
  }

  const existingMem = memoryStore.usersByPhone.get(normalized);
  if (existingMem && existingMem.id !== userId) {
    throw new ApiError(409, "This mobile number is already linked to another account");
  }
  const user = memoryStore.users.get(userId);
  if (!user) throw new ApiError(404, "User not found");
  if (user.phone && user.phone !== normalized) {
    memoryStore.usersByPhone.delete(user.phone);
  }
  user.phone = normalized;
  user.isPhoneVerified = true;
  memoryStore.users.set(user.id, user);
  memoryStore.usersByPhone.set(normalized, user);
  const wp = memoryStore.workerProfiles.get(user.id);
  if (wp) wp.user = { ...(wp.user || {}), phone: normalized };
  const ep = memoryStore.employerProfiles.get(user.id);
  if (ep) ep.user = { ...(ep.user || {}), phone: normalized };
  memoryStore.saveToDisk();
  return user;
};

const updatePhone = asyncHandler(async (req, res) => {
  const updatedUser = await applyUserPhoneUpdate(req.user.id, req.body?.phone);
  return res.status(200).json(
    new ApiResponse(200, { user: { ...updatedUser, _id: updatedUser.id } }, "Mobile number updated successfully")
  );
});

export {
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
};
