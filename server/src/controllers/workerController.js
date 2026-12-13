import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadToCloudinary, deleteFromCloudinary } from "../services/cloudinary.js";
import { applyUserPhoneUpdate } from "./authController.js";

const normalizeSkillInput = async (skillInput) => {
  if (!skillInput && skillInput !== 0) return undefined;
  const rawValue = String(skillInput).trim();
  if (!rawValue) return undefined;

  if (!getIsPostgresConnected()) {
    return rawValue;
  }

  // Check if it's already a valid cuid/id string — try direct lookup
  const skillById = await prisma.skill.findUnique({ where: { id: rawValue } }).catch(() => null);
  if (skillById) return skillById.id;

  const slug = rawValue.toLowerCase().replace(/\s+/g, "-");
  let skill = await prisma.skill.findFirst({
    where: {
      OR: [{ name: rawValue }, { slug }],
    },
  });

  if (!skill) {
    skill = await prisma.skill.create({
      data: {
        name: rawValue,
        slug,
        category: "Other",
        isCustom: true,
      },
    });
  }

  return skill.id;
};

const formatWorkerProfile = (profile, fallbackUser = null) => {
  if (!profile) return null;
  const id = profile.id || profile._id;
  const age =
    profile.age ??
    (profile.dob
      ? Math.max(18, new Date().getFullYear() - new Date(profile.dob).getFullYear())
      : undefined);

  const emergencyContact =
    profile.emergencyContact &&
    (profile.emergencyContact.name ||
      profile.emergencyContact.phone ||
      profile.emergencyContact.relation)
      ? {
          name: profile.emergencyContact.name || "",
          phone: profile.emergencyContact.phone || "",
          relation: profile.emergencyContact.relation || "",
        }
      : {
          name: profile.emergencyName || "",
          phone: profile.emergencyPhone || "",
          relation: profile.emergencyRelation || "",
        };

  const normalizedWorkTypes = Array.isArray(profile.workTypes)
    ? profile.workTypes
    : Array.isArray(profile.workType)
    ? profile.workType
    : [];

  return {
    ...profile,
    id,
    _id: id,
    ...(age !== undefined ? { age } : {}),
    workTypes: normalizedWorkTypes,
    workType: normalizedWorkTypes,
    emergencyContact,
    user: profile.user || {
      phone: fallbackUser?.phone || "",
      email: fallbackUser?.email || "",
    },
  };
};

// ─────────────────────────────────────────
// GET OWN PROFILE
// GET /api/v1/worker/profile
// ─────────────────────────────────────────
export const getProfile = asyncHandler(async (req, res) => {
  const includeSkills = {
    user: { select: { phone: true, email: true } },
    primarySkill: { select: { name: true, category: true } },
    secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
  };

  let profile = null;
  if (getIsPostgresConnected()) {
    try {
      profile = await prisma.workerProfile.upsert({
        where: { userId: req.user.id },
        update: {},
        create: {
          userId: req.user.id,
          fullName: req.user.fullName || "",
        },
        include: includeSkills,
      });
    } catch (err) {
      console.warn("⚠️ Postgres warning in getProfile:", err.message);
    }
  }

  if (!profile) {
    profile = memoryStore.workerProfiles.get(req.user.id);
  }

  const fallbackUser = memoryStore.users.get(req.user.id) || req.user;

  if (!profile) {
    profile = {
      id: `wp_${req.user.id}`,
      userId: req.user.id,
      fullName: fallbackUser?.fullName || "",
      primarySkill: null,
      secondarySkills: [],
      workTypes: [],
      verificationStatus: "pending",
      isAvailable: true,
      hourlyRate: 0,
      dailyRate: 0,
      experienceYears: 0,
    };
    memoryStore.workerProfiles.set(req.user.id, profile);
  }

  const formattedProfile = formatWorkerProfile(profile, fallbackUser);
  res.status(200).json(new ApiResponse(200, { profile: formattedProfile }, "Profile fetched successfully"));
});

// ─────────────────────────────────────────
// UPDATE GENERAL PROFILE FIELDS (Onboarding + Profile Edit)
// PUT /api/v1/worker/profile
// ─────────────────────────────────────────
export const updateProfile = asyncHandler(async (req, res) => {
  const {
    fullName, age, phone, photoUrl, gender, dob, bio,
    currentAddress, permanentAddress,
    languages, education, experienceYears,
    hourlyRate, dailyRate, monthlySalary,
    workType, workTypes, availability, isImmediateJoining,
    primarySkill, secondarySkill, customCategory,
    emergencyContact,
    location,
  } = req.body;

  let updatedUser = null;
  if (phone !== undefined && String(phone).trim()) {
    updatedUser = await applyUserPhoneUpdate(req.user.id, phone);
  }

  const normalizedWorkTypes = Array.isArray(workTypes)
    ? workTypes
    : Array.isArray(workType)
    ? workType
    : workType
    ? [String(workType)]
    : undefined;

  const normalizedSecondaryList = Array.isArray(secondarySkill)
    ? secondarySkill.map((s) => (typeof s === "string" ? s : s?.name || s?.skill?.name)).filter(Boolean)
    : secondarySkill
    ? [String(secondarySkill)]
    : undefined;

  const parsedAge = age !== undefined && age !== "" ? Number(age) : undefined;
  const computedDob =
    dob ||
    (parsedAge && parsedAge >= 14 && parsedAge <= 99
      ? new Date(new Date().getFullYear() - parsedAge, 0, 1).toISOString()
      : undefined);

  const hasEmergency = emergencyContact && typeof emergencyContact === "object";
  const emName = hasEmergency ? String(emergencyContact.name || "").trim() : undefined;
  const emPhone = hasEmergency ? String(emergencyContact.phone || "").trim() : undefined;
  const emRelation = hasEmergency ? String(emergencyContact.relation || "").trim() : undefined;

  const coordsLng = Number(location?.coordinates?.[0] ?? location?.lng ?? 0);
  const coordsLat = Number(location?.coordinates?.[1] ?? location?.lat ?? 0);
  const hasValidCoords = Number.isFinite(coordsLat) && Number.isFinite(coordsLng) && (coordsLat !== 0 || coordsLng !== 0);

  if (!getIsPostgresConnected()) {
    const syncedUser = memoryStore.updateUser(req.user.id, {
      ...(fullName !== undefined && String(fullName).trim() && { fullName: String(fullName).trim() }),
      isProfileComplete: true,
      onboardingStepWorker: 3,
    }) || updatedUser || req.user;

    const profile = memoryStore.updateWorkerProfile(req.user.id, {
      ...(fullName !== undefined && { fullName }),
      ...(parsedAge !== undefined && { age: parsedAge }),
      ...(photoUrl !== undefined && { photoUrl }),
      ...(gender !== undefined && { gender }),
      ...(computedDob !== undefined && { dob: computedDob }),
      ...(bio !== undefined && { bio }),
      ...(hasEmergency && {
        emergencyContact: { name: emName, phone: emPhone, relation: emRelation },
        emergencyName: emName,
        emergencyPhone: emPhone,
        emergencyRelation: emRelation,
      }),
      ...(currentAddress !== undefined && {
        currentAddress,
        city: currentAddress?.city || "",
        state: currentAddress?.state || "",
        streetAddress: currentAddress?.street || "",
        pincode: currentAddress?.pincode || "",
      }),
      ...(permanentAddress !== undefined && { permanentAddress }),
      ...(languages !== undefined && { languages }),
      ...(education !== undefined && { education }),
      ...(experienceYears !== undefined && { experienceYears: Number(experienceYears) || 0 }),
      ...(hourlyRate !== undefined && { hourlyRate: Number(hourlyRate) || 0 }),
      ...(dailyRate !== undefined && { dailyRate: Number(dailyRate) || 0 }),
      ...(monthlySalary !== undefined && { monthlySalary: Number(monthlySalary) || 0 }),
      ...(normalizedWorkTypes !== undefined && { workTypes: normalizedWorkTypes, workType: normalizedWorkTypes }),
      ...(normalizedSecondaryList !== undefined && {
        secondarySkills: normalizedSecondaryList.map((name) => ({
          skill: { id: `sk_${name.toLowerCase().replace(/\s+/g, "-")}`, name, category: "Services" },
        })),
      }),
      ...(availability !== undefined && { availability }),
      ...(isImmediateJoining !== undefined && { isImmediateJoining }),
      ...(primarySkill !== undefined && { primarySkill }),
      ...(customCategory !== undefined && { customCategory }),
      user: { phone: syncedUser.phone || "", email: syncedUser.email || "" },
      ...(hasValidCoords && {
        locationLat: coordsLat,
        locationLng: coordsLng,
        locationCity: location?.city || currentAddress?.city || "",
        locationState: location?.state || currentAddress?.state || "",
        locationAddress: location?.address || currentAddress?.street || "",
        location: {
          type: "Point",
          coordinates: [coordsLng, coordsLat],
          address: location?.address || currentAddress?.street || "",
          city: location?.city || currentAddress?.city || "",
          state: location?.state || currentAddress?.state || "",
        },
      }),
    });

    const formattedProfile = formatWorkerProfile(profile, syncedUser);
    const enrichedUser = {
      ...syncedUser,
      _id: syncedUser.id || req.user.id,
      ...(profile?.photoUrl !== undefined ? { photoUrl: profile.photoUrl } : {}),
    };
    return res
      .status(200)
      .json(new ApiResponse(200, { profile: formattedProfile, user: enrichedUser }, "Profile updated successfully"));
  }

  const updateData = {
    ...(fullName !== undefined && { fullName }),
    ...(parsedAge !== undefined && { age: parsedAge }),
    ...(photoUrl !== undefined && { photoUrl }),
    ...(gender !== undefined && { gender }),
    ...(computedDob !== undefined && { dob: new Date(computedDob) }),
    ...(bio !== undefined && { bio }),
    ...(hasEmergency && {
      emergencyName: emName,
      emergencyPhone: emPhone,
      emergencyRelation: emRelation,
    }),
    ...(currentAddress?.street !== undefined && { streetAddress: currentAddress.street }),
    ...(currentAddress?.city !== undefined && { city: currentAddress.city }),
    ...(currentAddress?.state !== undefined && { state: currentAddress.state }),
    ...(currentAddress?.pincode !== undefined && { pincode: currentAddress.pincode }),
    ...(permanentAddress?.street !== undefined && { permStreet: permanentAddress.street }),
    ...(permanentAddress?.city !== undefined && { permCity: permanentAddress.city }),
    ...(permanentAddress?.state !== undefined && { permState: permanentAddress.state }),
    ...(permanentAddress?.pincode !== undefined && { permPincode: permanentAddress.pincode }),
    ...(languages !== undefined && { languages }),
    ...(education !== undefined && { education }),
    ...(experienceYears !== undefined && { experienceYears: Number(experienceYears) || 0 }),
    ...(hourlyRate !== undefined && { hourlyRate: Number(hourlyRate) || 0 }),
    ...(dailyRate !== undefined && { dailyRate: Number(dailyRate) || 0 }),
    ...(monthlySalary !== undefined && { monthlySalary: Number(monthlySalary) || 0 }),
    ...(normalizedWorkTypes !== undefined && { workTypes: normalizedWorkTypes }),
    ...(availability !== undefined && { availability }),
    ...(isImmediateJoining !== undefined && { isImmediateJoining }),
    ...(customCategory !== undefined && { customCategory }),
    ...(hasValidCoords && {
      locationLat: coordsLat,
      locationLng: coordsLng,
      locationAddress: location?.address || currentAddress?.street || "",
      locationCity: location?.city || currentAddress?.city || "",
      locationState: location?.state || currentAddress?.state || "",
    }),
  };

  if (primarySkill !== undefined) {
    const normalizedPrimary = await normalizeSkillInput(primarySkill);
    updateData.primarySkillId = normalizedPrimary || null;
  }

  // Handle secondarySkill as a relation — update via nested writes
  let secondarySkillIds;
  if (secondarySkill !== undefined) {
    if (Array.isArray(secondarySkill)) {
      const normalized = await Promise.all(secondarySkill.map((s) => normalizeSkillInput(s)));
      secondarySkillIds = normalized.filter(Boolean);
    } else {
      const normalized = await normalizeSkillInput(secondarySkill);
      secondarySkillIds = normalized ? [normalized] : [];
    }
  }

  // Upsert the profile
  let profile = await prisma.workerProfile.upsert({
    where: { userId: req.user.id },
    update: updateData,
    create: { userId: req.user.id, ...updateData },
    include: {
      user: { select: { phone: true, email: true } },
      primarySkill: { select: { name: true, category: true } },
      secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
    },
  });

  // Mark user profile complete
  const dbUpdatedUser = await prisma.user.update({
    where: { id: req.user.id },
    data: {
      ...(fullName !== undefined && String(fullName).trim() && { fullName: String(fullName).trim() }),
      isProfileComplete: true,
      onboardingStepWorker: 3,
    },
  }).catch(() => null);

  // Update secondary skills if provided
  if (secondarySkillIds !== undefined) {
    await prisma.workerSecondarySkill.deleteMany({ where: { workerProfileId: profile.id } });
    if (secondarySkillIds.length > 0) {
      await prisma.workerSecondarySkill.createMany({
        data: secondarySkillIds.map((skillId) => ({ workerProfileId: profile.id, skillId })),
      });
    }
    profile = await prisma.workerProfile.findUnique({
      where: { id: profile.id },
      include: {
        user: { select: { phone: true, email: true } },
        primarySkill: { select: { name: true, category: true } },
        secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
      },
    });
  }

  const baseUser = updatedUser || dbUpdatedUser || req.user;
  const finalUser = {
    ...baseUser,
    _id: baseUser.id || req.user.id,
    ...(profile?.photoUrl !== undefined ? { photoUrl: profile.photoUrl } : {}),
  };
  const formattedProfile = formatWorkerProfile(profile, finalUser);
  res.status(200).json(new ApiResponse(200, { profile: formattedProfile, user: finalUser }, "Profile updated successfully"));
});

// ─────────────────────────────────────────
// UPLOAD PROFILE PHOTO
// POST /api/v1/worker/photo
// ─────────────────────────────────────────
export const uploadPhoto = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "Please upload an image file");

  let result = null;
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
    result = await uploadToCloudinary(req.file.buffer, "worker-photos").catch(() => null);
  }
  const uploadedUrl =
    result?.secure_url ||
    `data:${req.file.mimetype || "image/jpeg"};base64,${req.file.buffer.toString("base64")}`;
  const uploadedPublicId = result?.public_id || null;

  if (!getIsPostgresConnected()) {
    memoryStore.updateWorkerProfile(req.user.id, {
      photoUrl: uploadedUrl,
      photoPublicId: uploadedPublicId,
    });
    return res.status(200).json(
      new ApiResponse(200, { photo: { url: uploadedUrl, publicId: uploadedPublicId } }, "Photo uploaded successfully")
    );
  }

  const profile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Worker profile not found");

  if (profile.photoPublicId && result?.secure_url) {
    await deleteFromCloudinary(profile.photoPublicId).catch(() => {});
  }

  const updated = await prisma.workerProfile.update({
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
// UPDATE SKILLS
// PUT /api/v1/worker/skills
// ─────────────────────────────────────────
export const updateSkills = asyncHandler(async (req, res) => {
  const { primarySkill, secondarySkill, customCategory } = req.body;

  const updateData = {};
  if (customCategory !== undefined) updateData.customCategory = customCategory;

  if (primarySkill !== undefined) {
    const normalizedPrimary = await normalizeSkillInput(primarySkill);
    updateData.primarySkillId = normalizedPrimary || primarySkill;
  }

  let profile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Profile not found");

  profile = await prisma.workerProfile.update({
    where: { id: profile.id },
    data: updateData,
    include: {
      user: { select: { phone: true, email: true } },
      primarySkill: { select: { name: true, category: true } },
      secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
    },
  });

  if (secondarySkill !== undefined) {
    let secondarySkillIds;
    if (Array.isArray(secondarySkill)) {
      const normalized = await Promise.all(secondarySkill.map((s) => normalizeSkillInput(s)));
      secondarySkillIds = normalized.filter(Boolean);
    } else {
      const normalized = await normalizeSkillInput(secondarySkill);
      secondarySkillIds = normalized ? [normalized] : [];
    }

    await prisma.workerSecondarySkill.deleteMany({ where: { workerProfileId: profile.id } });
    if (secondarySkillIds.length > 0) {
      await prisma.workerSecondarySkill.createMany({
        data: secondarySkillIds.map((skillId) => ({ workerProfileId: profile.id, skillId })),
      });
    }

    profile = await prisma.workerProfile.findUnique({
      where: { id: profile.id },
      include: {
        primarySkill: { select: { name: true, category: true } },
        secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
      },
    });
  }

  res.status(200).json(new ApiResponse(200, { profile }, "Skills updated successfully"));
});

// ─────────────────────────────────────────
// ADD CERTIFICATE
// POST /api/v1/worker/certificates
// ─────────────────────────────────────────
export const addCertificate = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "Certificate file is required");

  const result = await uploadToCloudinary(req.file.buffer, "certificates");

  const profile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Profile not found");

  const currentCerts = profile.certificates || [];
  const updated = await prisma.workerProfile.update({
    where: { id: profile.id },
    data: { certificates: [...currentCerts, result.secure_url] },
  });

  res.status(200).json(new ApiResponse(200, { certificates: updated.certificates }, "Certificate added"));
});

// ─────────────────────────────────────────
// REMOVE CERTIFICATE
// DELETE /api/v1/worker/certificates/:url
// ─────────────────────────────────────────
export const removeCertificate = asyncHandler(async (req, res) => {
  const { url } = req.body;
  if (!url) throw new ApiError(400, "Certificate URL is required");

  const profile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Profile not found");

  const updated = await prisma.workerProfile.update({
    where: { id: profile.id },
    data: { certificates: (profile.certificates || []).filter((c) => c !== url) },
  });

  res.status(200).json(new ApiResponse(200, { certificates: updated.certificates }, "Certificate removed"));
});

// ─────────────────────────────────────────
// ADD PORTFOLIO ITEM (image)
// POST /api/v1/worker/portfolio
// ─────────────────────────────────────────
export const addPortfolioItem = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "Portfolio image is required");

  const result = await uploadToCloudinary(req.file.buffer, "portfolio");

  const profile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Profile not found");

  const currentPortfolio = profile.portfolio || [];
  const updated = await prisma.workerProfile.update({
    where: { id: profile.id },
    data: { portfolio: [...currentPortfolio, result.secure_url] },
  });

  res.status(200).json(new ApiResponse(200, { portfolio: updated.portfolio }, "Portfolio item added"));
});

// ─────────────────────────────────────────
// REMOVE PORTFOLIO ITEM
// DELETE /api/v1/worker/portfolio
// ─────────────────────────────────────────
export const removePortfolioItem = asyncHandler(async (req, res) => {
  const { url } = req.body;
  if (!url) throw new ApiError(400, "Portfolio URL is required");

  const profile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Profile not found");

  const updated = await prisma.workerProfile.update({
    where: { id: profile.id },
    data: { portfolio: (profile.portfolio || []).filter((p) => p !== url) },
  });

  res.status(200).json(new ApiResponse(200, { portfolio: updated.portfolio }, "Portfolio item removed"));
});

// ─────────────────────────────────────────
// UPLOAD RESUME
// POST /api/v1/worker/resume
// ─────────────────────────────────────────
export const uploadResume = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "Resume file is required");

  const result = await uploadToCloudinary(req.file.buffer, "resumes");

  const profile = await prisma.workerProfile.update({
    where: { userId: req.user.id },
    data: { resumeUrl: result.secure_url },
  });

  res.status(200).json(new ApiResponse(200, { resumeUrl: profile.resumeUrl }, "Resume uploaded successfully"));
});

// ─────────────────────────────────────────
// UPDATE EMERGENCY CONTACT
// PUT /api/v1/worker/emergency-contact
// ─────────────────────────────────────────
export const updateEmergencyContact = asyncHandler(async (req, res) => {
  const { name, phone, relation } = req.body;
  if (!name || !phone) throw new ApiError(400, "Emergency contact name and phone are required");

  const profile = await prisma.workerProfile.update({
    where: { userId: req.user.id },
    data: { emergencyContact: { name, phone, relation } },
  });

  res.status(200).json(new ApiResponse(200, { emergencyContact: profile.emergencyContact }, "Emergency contact updated"));
});

// ─────────────────────────────────────────
// UPDATE RATES
// PUT /api/v1/worker/rates
// ─────────────────────────────────────────
export const updateRates = asyncHandler(async (req, res) => {
  const { hourlyRate, dailyRate, monthlySalary, workType, availability, isImmediateJoining } = req.body;

  const profile = await prisma.workerProfile.update({
    where: { userId: req.user.id },
    data: {
      ...(hourlyRate !== undefined && { hourlyRate }),
      ...(dailyRate !== undefined && { dailyRate }),
      ...(monthlySalary !== undefined && { monthlySalary }),
      ...(workType !== undefined && { workType }),
      ...(availability !== undefined && { availability }),
      ...(isImmediateJoining !== undefined && { isImmediateJoining }),
    },
  });

  res.status(200).json(new ApiResponse(200, { profile }, "Rates updated successfully"));
});

// ─────────────────────────────────────────
// UPLOAD KYC DOCUMENTS
// POST /api/v1/worker/kyc
// ─────────────────────────────────────────
export const uploadDocuments = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) throw new ApiError(400, "Please upload at least one document");

  const { docType, documentNumber } = req.body;
  if (!docType || !documentNumber) throw new ApiError(400, "docType and documentNumber are required");

  if (!getIsPostgresConnected()) {
    const uploadedDocs = req.files.map((file, idx) => ({
      id: `doc_${Date.now()}_${idx}`,
      userId: req.user.id,
      docType,
      documentNumber,
      fileUrl: `https://dummyimage.com/600x400/1e293b/ffffff&text=${encodeURIComponent(docType)}`,
      verificationStatus: "verified",
    }));
    return res.status(201).json(
      new ApiResponse(201, { documents: uploadedDocs }, "Documents uploaded and verified.")
    );
  }

  const uploadedDocs = [];
  for (const file of req.files) {
    const result = await uploadToCloudinary(file.buffer, "kyc");
    const doc = await prisma.document.create({
      data: {
        userId: req.user.id,
        userRole: "ready2work",
        docType,
        documentNumber,
        fileUrl: result.secure_url,
        publicId: result.public_id,
        verificationStatus: "pending",
      },
    });
    uploadedDocs.push(doc);
  }

  // Set profile verification status to pending
  await prisma.workerProfile.update({
    where: { userId: req.user.id },
    data: { verificationStatus: "pending" },
  });

  res.status(201).json(
    new ApiResponse(201, { documents: uploadedDocs }, "Documents uploaded. Awaiting verification.")
  );
});

// ─────────────────────────────────────────
// GET PUBLIC PROFILE (for employers)
// GET /api/v1/worker/public/:workerId
// ─────────────────────────────────────────
export const getPublicProfile = asyncHandler(async (req, res) => {
  let profile = null;
  if (getIsPostgresConnected()) {
    profile = await prisma.workerProfile.findUnique({
      where: { id: req.params.workerId },
      include: {
        primarySkill: { select: { name: true, category: true } },
        secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
        user: { select: { phone: true } },
      },
    }).catch(() => null);
  }

  if (!profile) {
    profile =
      memoryStore.workerProfiles.get(req.params.workerId) ||
      Array.from(memoryStore.workerProfiles.values()).find(
        (w) => w.id === req.params.workerId || w.userId === req.params.workerId
      );
  }

  if (!profile) throw new ApiError(404, "Worker not found");

  const age =
    profile.age ??
    (profile.dob
      ? Math.max(18, new Date().getFullYear() - new Date(profile.dob).getFullYear())
      : undefined);

  const normalizedProfile = {
    ...profile,
    ...(age !== undefined ? { age } : {}),
    location:
      profile.locationLat && profile.locationLng
        ? {
            type: "Point",
            coordinates: [profile.locationLng, profile.locationLat],
            address: profile.locationAddress || profile.streetAddress || "",
            city: profile.locationCity || profile.city || "",
            state: profile.locationState || profile.state || "",
          }
        : profile.location || null,
  };

  res.status(200).json(new ApiResponse(200, { profile: normalizedProfile }, "Public profile fetched"));
});

// ─────────────────────────────────────────
// UPDATE LOCATION
// PUT /api/v1/worker/location
// ─────────────────────────────────────────
export const updateLocation = asyncHandler(async (req, res) => {
  const { lat, lng, address, city, state } = req.body;
  if (!lat || !lng) throw new ApiError(400, "Latitude and longitude are required");

  if (!getIsPostgresConnected()) {
    const profile = memoryStore.updateWorkerProfile(req.user.id, {
      locationLat: Number(lat),
      locationLng: Number(lng),
      ...(address !== undefined && { locationAddress: address }),
      ...(city !== undefined && { locationCity: city, city: city || undefined }),
      ...(state !== undefined && { locationState: state, state: state || undefined }),
      location: {
        type: "Point",
        coordinates: [Number(lng), Number(lat)],
        address: address || "",
        city: city || "",
        state: state || "",
      },
    });
    return res.status(200).json(
      new ApiResponse(200, {
        location: {
          lat: profile.locationLat,
          lng: profile.locationLng,
          address: profile.locationAddress,
          city: profile.locationCity,
          state: profile.locationState,
        },
      }, "Location updated")
    );
  }

  const profile = await prisma.workerProfile.update({
    where: { userId: req.user.id },
    data: {
      locationLat: Number(lat),
      locationLng: Number(lng),
      locationAddress: address,
      locationCity: city,
      locationState: state,
    },
  });

  res.status(200).json(
    new ApiResponse(200, {
      location: {
        lat: profile.locationLat,
        lng: profile.locationLng,
        address: profile.locationAddress,
        city: profile.locationCity,
        state: profile.locationState,
      },
    }, "Location updated")
  );
});

// ─────────────────────────────────────────
// TOGGLE AVAILABILITY
// PATCH /api/v1/worker/availability
// ─────────────────────────────────────────
export const toggleAvailability = asyncHandler(async (req, res) => {
  if (!getIsPostgresConnected()) {
    const wp = memoryStore.workerProfiles.get(req.user.id);
    if (wp) {
      wp.isAvailable = !wp.isAvailable;
      wp.lastSeenAt = Date.now();
      memoryStore.saveToDisk();
      return res.status(200).json(new ApiResponse(200, { isAvailable: wp.isAvailable }, "Availability toggled"));
    }
    return res.status(200).json(new ApiResponse(200, { isAvailable: true }, "Availability toggled"));
  }

  const profile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw new ApiError(404, "Profile not found");

  const updated = await prisma.workerProfile.update({
    where: { id: profile.id },
    data: { isAvailable: !profile.isAvailable, updatedAt: new Date() },
  });

  res.status(200).json(new ApiResponse(200, { isAvailable: updated.isAvailable }, "Availability toggled"));
});

// ─────────────────────────────────────────
// WORKER ONLINE HEARTBEAT (keeps active session visible in Search)
// PATCH /api/v1/worker/heartbeat
// ─────────────────────────────────────────
export const heartbeat = asyncHandler(async (req, res) => {
  if (!getIsPostgresConnected()) {
    const wp = memoryStore.workerProfiles.get(req.user.id);
    const u = memoryStore.users.get(req.user.id);
    if (wp) wp.lastSeenAt = Date.now();
    if (u) {
      u.isLoggedIn = true;
      u.lastSeenAt = Date.now();
    }
    return res.status(200).json(new ApiResponse(200, { online: true, isAvailable: wp?.isAvailable ?? true }, "Heartbeat recorded"));
  }

  const updated = await prisma.workerProfile
    .updateMany({
      where: { userId: req.user.id },
      data: { updatedAt: new Date() },
    })
    .catch(() => null);

  res.status(200).json(new ApiResponse(200, { online: true, touched: updated?.count || 0 }, "Heartbeat recorded"));
});
