import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { workerMatchesSkillOrCategory } from "../utils/skillMatcher.js";

const toRad = (deg) => (deg * Math.PI) / 180;
const haversineKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// @desc    Search workers by skill, location, and filters
// @route   GET /api/v1/search/workers
// @access  Private (give2work only)
export const searchWorkers = async (req, res, next) => {
  try {
    const {
      skill,
      lat,
      lng,
      maxDistance = 25, // Default 25km
      minRate,
      maxRate,
      minRating = 0,
      minExperienceYears,
      category,
      availability,
      sortBy = "rating",
      page = 1,
      limit = 20,
    } = req.query;

    // Resilient fallback when PostgreSQL is offline or in development
    if (!getIsPostgresConnected()) {
      const searchResult = memoryStore.searchWorkers({
        skill,
        category,
        lat,
        lng,
        maxDistance,
        minRating,
        minRate,
        maxRate,
        sortBy,
        page,
        limit,
      });

      return res.status(200).json({
        status: "success",
        data: searchResult,
      });
    }

    const hasLocation =
      Number.isFinite(Number(lat)) &&
      Number.isFinite(Number(lng)) &&
      (Number(lat) !== 0 || Number(lng) !== 0);
    const searchLat = hasLocation ? Number(lat) : null;
    const searchLng = hasLocation ? Number(lng) : null;
    const rawMax = Number(maxDistance) || 25;
    const maxDistKm = rawMax > 500 ? rawMax / 1000 : rawMax;
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.max(1, Number(limit) || 20);
    const skip = (pageNum - 1) * limitNum;

    const onlineCutoff = new Date(Date.now() - 5 * 60 * 1000); // Logged-in & active within last 5 min

    // Strictly return only logged-in, currently online & available workers
    const where = {
      isAvailable: true,
      updatedAt: { gte: onlineCutoff },
      verificationStatus: { not: "rejected" },
      avgRating: { gte: Number(minRating) || 0 },
      user: {
        isBanned: false,
        isActive: true,
        refreshTokens: { isEmpty: false },
      },
    };

    if (minRate || maxRate) {
      where.dailyRate = {};
      if (minRate) where.dailyRate.gte = Number(minRate);
      if (maxRate) where.dailyRate.lte = Number(maxRate);
    }

    if (minExperienceYears) {
      where.experienceYears = { gte: Number(minExperienceYears) };
    }

    if (availability) {
      where.availability = { has: availability };
    }

    const dbWorkers = await prisma.workerProfile.findMany({
      where,
      include: {
        primarySkill: { select: { id: true, name: true, category: true } },
        secondarySkills: { include: { skill: { select: { id: true, name: true, category: true } } } },
        user: { select: { phone: true, roles: true } },
      },
      take: 250,
    });

    let filtered = dbWorkers.filter((w) => {
      if (
        w.user &&
        Array.isArray(w.user.roles) &&
        w.user.roles.length > 0 &&
        !w.user.roles.includes("ready2work")
      ) {
        return false;
      }
      const hasName = Boolean(w.fullName && w.fullName.trim());
      const hasCoords = Boolean(w.locationLat && w.locationLng);
      return hasName || hasCoords;
    });

    if (skill && String(skill).trim().toLowerCase() !== "all skills") {
      filtered = filtered.filter((w) => workerMatchesSkillOrCategory(w, skill));
    }

    if (category && String(category).trim()) {
      filtered = filtered.filter((w) => workerMatchesSkillOrCategory(w, category));
    }

    let normalizedWorkers = filtered.map((w) => {
      const hasWorkerCoords =
        Number.isFinite(Number(w.locationLat)) &&
        Number.isFinite(Number(w.locationLng)) &&
        (Number(w.locationLat) !== 0 || Number(w.locationLng) !== 0);
      const distKm =
        hasLocation && hasWorkerCoords
          ? haversineKm(searchLat, searchLng, Number(w.locationLat), Number(w.locationLng))
          : null;

      return {
        ...w,
        _id: w.id,
        fullName:
          (w.fullName && w.fullName.trim()) ||
          (w.user?.phone ? `Worker (${w.user.phone.slice(-4)})` : "Available Worker"),
        primarySkill:
          w.primarySkill ||
          (w.customCategory
            ? { name: w.customCategory, category: "Services" }
            : { name: "Skilled Worker", category: "General" }),
        ...(distKm !== null ? { distanceFromUser: Math.round(distKm * 1000) } : {}),
        location: hasWorkerCoords
          ? {
              type: "Point",
              coordinates: [Number(w.locationLng), Number(w.locationLat)],
              city: w.locationCity || w.city || "",
              state: w.locationState || w.state || "",
              address: w.locationAddress || w.streetAddress || "",
            }
          : null,
      };
    });

    if (hasLocation && maxDistKm > 0) {
      normalizedWorkers = normalizedWorkers.filter(
        (w) => w.distanceFromUser === undefined || w.distanceFromUser <= maxDistKm * 1000
      );
    }

    if (sortBy === "distance" && hasLocation) {
      normalizedWorkers.sort((a, b) => {
        const diff = (a.distanceFromUser ?? 1e9) - (b.distanceFromUser ?? 1e9);
        if (Math.abs(diff) > 100) return diff;
        return (b.verificationStatus === "verified" ? 1 : 0) - (a.verificationStatus === "verified" ? 1 : 0);
      });
    } else if (sortBy === "rating") {
      normalizedWorkers.sort((a, b) => (b.avgRating || 0) - (a.avgRating || 0));
    } else if (sortBy === "rate") {
      normalizedWorkers.sort((a, b) => (a.dailyRate || 0) - (b.dailyRate || 0));
    } else {
      normalizedWorkers.sort(
        (a, b) =>
          (b.verificationStatus === "verified" ? 1 : 0) - (a.verificationStatus === "verified" ? 1 : 0) ||
          (b.trustScore || 0) - (a.trustScore || 0)
      );
    }

    const total = normalizedWorkers.length;
    const paginated = normalizedWorkers.slice(skip, skip + limitNum);

    res.status(200).json({
      status: "success",
      data: {
        workers: paginated,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum) || 1,
        },
      },
    });
  } catch (error) {
    // If Prisma query failed, fallback cleanly to memoryStore
    console.warn("⚠️ Search workers fallback to memoryStore:", error.message);
    const fallbackData = memoryStore.searchWorkers(req.query);
    res.status(200).json({
      status: "success",
      data: fallbackData,
    });
  }
};

// @desc    Get a single worker's public profile
// @route   GET /api/v1/search/worker/:workerId
// @access  Private
export const getWorkerProfile = async (req, res, next) => {
  try {
    const workerId = req.params.workerId;
    let profile = null;

    if (getIsPostgresConnected()) {
      try {
        profile = await prisma.workerProfile.findFirst({
          where: { OR: [{ id: workerId }, { userId: workerId }] },
          include: {
            primarySkill: { select: { name: true, category: true } },
            secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
            user: { select: { phone: true, email: true } },
          },
        });
      } catch (err) {
        console.warn("⚠️ Postgres error fetching single worker profile:", err.message);
      }
    }

    if (!profile) {
      profile =
        memoryStore.workerProfiles.get(workerId) ||
        Array.from(memoryStore.workerProfiles.values()).find(
          (w) => w.id === workerId || w.userId === workerId
        );
    }

    if (!profile) {
      return res.status(404).json({ status: "fail", message: "Worker not found" });
    }

    res.status(200).json({ status: "success", data: { profile } });
  } catch (error) {
    next(error);
  }
};

// @desc    Resolve approximate geo coordinates using Vercel Edge headers or IP lookup
// @route   GET /api/v1/search/geo
// @access  Private
export const getCurrentGeo = async (req, res) => {
  try {
    const vLat = Number(req.headers["x-vercel-ip-latitude"]);
    const vLng = Number(req.headers["x-vercel-ip-longitude"]);
    const vCity = req.headers["x-vercel-ip-city"] ? decodeURIComponent(String(req.headers["x-vercel-ip-city"])) : "";
    const vRegion = req.headers["x-vercel-ip-country-region"]
      ? decodeURIComponent(String(req.headers["x-vercel-ip-country-region"]))
      : "";
    const vCountry = req.headers["x-vercel-ip-country"] ? String(req.headers["x-vercel-ip-country"]) : "";

    if (Number.isFinite(vLat) && Number.isFinite(vLng) && (vLat !== 0 || vLng !== 0)) {
      const addrParts = [vCity, vRegion, vCountry].filter(Boolean);
      return res.status(200).json({
        status: "success",
        data: {
          lat: vLat,
          lng: vLng,
          city: vCity,
          state: vRegion,
          country: vCountry,
          address: addrParts.join(", ") || `${vLat.toFixed(4)}, ${vLng.toFixed(4)}`,
          source: "vercel-edge",
        },
      });
    }

    const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    const isPrivateIp =
      !fwd ||
      fwd === "::1" ||
      fwd.startsWith("127.") ||
      fwd.startsWith("10.") ||
      fwd.startsWith("192.168.");
    const lookupUrl = isPrivateIp ? "https://ipwho.is/" : `https://ipwho.is/${encodeURIComponent(fwd)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(lookupUrl, { signal: controller.signal }).finally(() => clearTimeout(timer));
    const json = await resp.json().catch(() => null);

    if (json?.success && Number.isFinite(Number(json.latitude)) && Number.isFinite(Number(json.longitude))) {
      const addrParts = [json.city, json.region, json.country].filter(Boolean);
      return res.status(200).json({
        status: "success",
        data: {
          lat: Number(json.latitude),
          lng: Number(json.longitude),
          city: json.city || "",
          state: json.region || "",
          country: json.country || "",
          address: addrParts.join(", "),
          source: "ip",
        },
      });
    }
  } catch {}

  res.status(200).json({
    status: "success",
    data: {
      lat: null,
      lng: null,
      city: "",
      state: "",
      address: "",
      source: "unavailable",
    },
  });
};
