import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadToS3, deleteFromS3 } from "../services/awsS3.js";
import { applyUserPhoneUpdate } from "./authController.js";

// ─────────────────────────────────────────
// GET OWN PROFILE
// GET /api/v1/employer/profile
// ─────────────────────────────────────────
export const getProfile = asyncHandler(async (req, res) => {
  let profile = null;
  if (getIsPostgresConnected()) {
    try {
      profile = await prisma.employerProfile.upsert({
        where: { userId: req.user.id },
        update: {},
        create: {
          userId: req.user.id,
          fullName: req.user.fullName || "",
          isProfileComplete: false,
        },
        include: {
          user: { select: { phone: true, email: true } },
          savedWorkers: {
            include: {
              workerProfile: {
                select: {
                  id: true,
                  fullName: true,
                  photoUrl: true,
                  avgRating: true,
                  dailyRate: true,
                  isAvailable: true,
                  verificationStatus: true,
                  primarySkill: { select: { name: true, category: true } },
                },
              },
            },
          },
        },
      });
    } catch (err) {
      console.warn("⚠️ Postgres warning in employer getProfile:", err.message);
    }
  }

  if (!profile) {
    profile = memoryStore.employerProfiles.get(req.user.id);
  }

  if (!profile) {
    profile = {
      id: `ep_${req.user.id}`,
      userId: req.user.id,
      fullName: req.user.phone ? `Employer (${req.user.phone.slice(-4)})` : "Employer",
      companyName: "Business Enterprise",
      businessType: "Contractor",
      verificationStatus: "verified",
      isProfileComplete: true,
      savedWorkers: [],
    };
    memoryStore.employerProfiles.set(req.user.id, profile);
  }

  if (profile && !profile.address && (profile.street || profile.city || profile.state || profile.pincode)) {
    profile = {
      ...profile,
      address: {
        street: profile.street || "",
        city: profile.city || "",
        state: profile.state || "",
        pincode: profile.pincode || "",
      },
    };
  }

  res.status(200).json(new ApiResponse(200, { profile }, "Profile fetched successfully"));
});

// ─────────────────────────────────────────
// UPDATE PROFILE (Onboarding + Profile Edit)
// PUT /api/v1/employer/profile
// ─────────────────────────────────────────
export const updateProfile = asyncHandler(async (req, res) => {
  const {
    fullName, contactPerson, phone, photoUrl, companyName, businessType, companyType, industry, email,
    gstNumber, panNumber, website, address,
  } = req.body;

  let updatedUser = null;
  if (phone !== undefined && String(phone).trim()) {
    updatedUser = await applyUserPhoneUpdate(req.user.id, phone);
  }

  const resolvedFullName = fullName || contactPerson;
  const resolvedBusinessType = businessType || companyType;

  if (!getIsPostgresConnected()) {
    const profile = memoryStore.updateEmployerProfile(req.user.id, {
      ...(resolvedFullName !== undefined && { fullName: resolvedFullName }),
      ...(photoUrl !== undefined && { photoUrl }),
      ...(companyName !== undefined && { companyName }),
      ...(resolvedBusinessType !== undefined && { businessType: resolvedBusinessType }),
      ...(industry !== undefined && { industry }),
      ...(email !== undefined && { email }),
      ...(gstNumber !== undefined && { gstNumber }),
      ...(panNumber !== undefined && { panNumber }),
      ...(website !== undefined && { website }),
      ...(address !== undefined && { address }),
    });
    return res.status(200).json(new ApiResponse(200, { profile, user: updatedUser }, "Profile updated successfully"));
  }

  // Flag for re-verification if business-critical fields change
  const sensitiveFields = ["gstNumber", "businessType", "panNumber"];
  const needsReverification = sensitiveFields.some((f) => req.body[f] !== undefined && req.body[f] !== "");

  const updateData = {
    ...(resolvedFullName !== undefined && { fullName: resolvedFullName }),
    ...(photoUrl !== undefined && { photoUrl }),
    ...(companyName !== undefined && { companyName }),
    ...(resolvedBusinessType !== undefined && { businessType: resolvedBusinessType }),
    ...(email !== undefined && { email }),
    ...(gstNumber !== undefined && { gstNumber }),
    ...(panNumber !== undefined && { panNumber }),
    ...(website !== undefined && { website }),
    ...(address?.street !== undefined && { street: address.street }),
    ...(address?.city !== undefined && { city: address.city }),
    ...(address?.state !== undefined && { state: address.state }),
    ...(address?.pincode !== undefined && { pincode: address.pincode }),
    isProfileComplete: true,
    ...(needsReverification && { verificationStatus: "pending" }),
  };

  let profile = await prisma.employerProfile.upsert({
    where: { userId: req.user.id },
    update: updateData,
    create: { userId: req.user.id, ...updateData },
    include: { user: { select: { phone: true, email: true } } },
  });

  if (profile && !profile.address) {
    profile = {
      ...profile,
      address: {
        street: profile.street || "",
        city: profile.city || "",
        state: profile.state || "",
        pincode: profile.pincode || "",
      },
    };
  }

  await prisma.user.update({
    where: { id: req.user.id },
    data: { isProfileComplete: true, onboardingStepEmployer: 2 },
  }).catch(() => null);

  res.status(200).json(new ApiResponse(200, { profile, user: updatedUser }, "Profile updated successfully"));
});

// ─────────────────────────────────────────
// UPLOAD PHOTO / COMPANY LOGO
// POST /api/v1/employer/photo
// ─────────────────────────────────────────
export const uploadPhoto = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "Please upload an image file");

  let result = null;
  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_S3_BUCKET) {
    result = await uploadToS3(req.file.buffer, "employer-photos", req.file.mimetype).catch(() => null);
  }
  const uploadedUrl =
    result?.secure_url ||
    `data:${req.file.mimetype || "image/jpeg"};base64,${req.file.buffer.toString("base64")}`;
  const uploadedPublicId = result?.public_id || null;

  if (!getIsPostgresConnected()) {
    memoryStore.updateEmployerProfile(req.user.id, {
      photoUrl: uploadedUrl,
      photoPublicId: uploadedPublicId,
    });
    return res.status(200).json(
      new ApiResponse(200, { photo: { url: uploadedUrl, publicId: uploadedPublicId } }, "Photo uploaded successfully")
    );
  }

  const profile = await prisma.employerProfile.upsert({
    where: { userId: req.user.id },
    update: {},
    create: { userId: req.user.id },
  });

  if (profile.photoPublicId && result?.secure_url) {
    await deleteFromS3(profile.photoPublicId).catch(() => {});
  }

  const updated = await prisma.employerProfile.update({
    where: { id: profile.id },
    data: {
      photoUrl: uploadedUrl,
      photoPublicId: uploadedPublicId,
    },
  });

  res.status(200).json(
    new ApiResponse(200, { photo: { url: updated.photoUrl, publicId: updated.photoPublicId } }, "Photo uploaded successfully")
  );
});

// ─────────────────────────────────────────
// SAVE WORKER
// POST /api/v1/employer/saved-workers/:workerId
// ─────────────────────────────────────────
export const saveWorker = asyncHandler(async (req, res) => {
  const { workerId } = req.params;

  const worker = await prisma.workerProfile.findUnique({ where: { id: workerId } });
  if (!worker) throw new ApiError(404, "Worker not found");

  const profile = await prisma.employerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Employer profile not found");

  // Use upsert on the join table to prevent duplicates
  await prisma.savedWorker.upsert({
    where: { employerProfileId_workerProfileId: { employerProfileId: profile.id, workerProfileId: workerId } },
    update: {},
    create: { employerProfileId: profile.id, workerProfileId: workerId },
  });

  const updatedProfile = await prisma.employerProfile.findUnique({
    where: { id: profile.id },
    include: { savedWorkers: true },
  });

  res.status(200).json(new ApiResponse(200, { savedWorkers: updatedProfile.savedWorkers }, "Worker saved"));
});

// ─────────────────────────────────────────
// UNSAVE WORKER
// DELETE /api/v1/employer/saved-workers/:workerId
// ─────────────────────────────────────────
export const unsaveWorker = asyncHandler(async (req, res) => {
  const { workerId } = req.params;

  const profile = await prisma.employerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Employer profile not found");

  await prisma.savedWorker.deleteMany({
    where: { employerProfileId: profile.id, workerProfileId: workerId },
  });

  const updatedProfile = await prisma.employerProfile.findUnique({
    where: { id: profile.id },
    include: { savedWorkers: true },
  });

  res.status(200).json(new ApiResponse(200, { savedWorkers: updatedProfile.savedWorkers }, "Worker removed from saved"));
});

// ─────────────────────────────────────────
// GET SAVED WORKERS
// GET /api/v1/employer/saved-workers
// ─────────────────────────────────────────
export const getSavedWorkers = asyncHandler(async (req, res) => {
  const profile = await prisma.employerProfile.findUnique({
    where: { userId: req.user.id },
    include: {
      savedWorkers: {
        include: {
          workerProfile: {
            select: {
              id: true,
              fullName: true,
              photoUrl: true,
              avgRating: true,
              dailyRate: true,
              isAvailable: true,
              verificationStatus: true,
              locationCity: true,
              locationState: true,
              badges: true,
              primarySkill: { select: { name: true, category: true } },
              secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
            },
          },
        },
      },
    },
  });

  if (!profile) throw new ApiError(404, "Employer profile not found");

  const savedWorkers = profile.savedWorkers.map((sw) => sw.workerProfile);

  res.status(200).json(new ApiResponse(200, {
    savedWorkers,
    count: savedWorkers.length,
  }, "Saved workers fetched"));
});

// ─────────────────────────────────────────
// UPDATE LOCATION
// PUT /api/v1/employer/location
// ─────────────────────────────────────────
export const updateLocation = asyncHandler(async (req, res) => {
  const { lat, lng, address, city, state } = req.body;
  if (!lat || !lng) throw new ApiError(400, "Latitude and longitude are required");

  const profile = await prisma.employerProfile.upsert({
    where: { userId: req.user.id },
    update: {
      locationLat: Number(lat),
      locationLng: Number(lng),
      locationAddress: address,
      locationCity: city,
      locationState: state,
    },
    create: {
      userId: req.user.id,
      locationLat: Number(lat),
      locationLng: Number(lng),
      locationAddress: address,
      locationCity: city,
      locationState: state,
    },
  });

  res.status(200).json(new ApiResponse(200, {
    location: {
      lat: profile.locationLat,
      lng: profile.locationLng,
      address: profile.locationAddress,
      city: profile.locationCity,
      state: profile.locationState,
    },
  }, "Location updated"));
});
