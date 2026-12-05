import { Prisma } from "@prisma/client";
import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";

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

    const hasLocation = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
    const searchLat = hasLocation ? Number(lat) : null;
    const searchLng = hasLocation ? Number(lng) : null;

    const skip = (Number(page) - 1) * Number(limit);

    // Build Prisma where clause
    const where = {
      isAvailable: true,
      verificationStatus: "verified",
      avgRating: { gte: Number(minRating) },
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

    // Skill filtering — search against skill name/slug via relation
    if (skill) {
      const rawSkill = String(skill).trim();
      const searchTerms = rawSkill
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const skillOrClauses = [];
      searchTerms.forEach((term) => {
        skillOrClauses.push({ customCategory: { contains: term, mode: "insensitive" } });
        skillOrClauses.push({
          primarySkill: {
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              { slug: { contains: term, mode: "insensitive" } },
            ],
          },
        });
        skillOrClauses.push({
          secondarySkills: {
            some: {
              skill: {
                OR: [
                  { name: { contains: term, mode: "insensitive" } },
                  { slug: { contains: term, mode: "insensitive" } },
                ],
              },
            },
          },
        });
      });

      where.OR = skillOrClauses;
    }

    // Category filtering
    if (category) {
      const categoryClause = {
        OR: [
          { primarySkill: { category: { contains: category, mode: "insensitive" } } },
          { customCategory: { contains: category, mode: "insensitive" } },
        ],
      };
      if (where.OR) {
        where.AND = [{ OR: where.OR }, categoryClause];
        delete where.OR;
      } else {
        where.OR = categoryClause.OR;
      }
    }

    // Determine sort order
    let orderBy = [];
    if (sortBy === "rating") orderBy.push({ avgRating: "desc" });
    else if (sortBy === "rate") orderBy.push({ dailyRate: "asc" });
    else orderBy.push({ trustScore: "desc" });
    orderBy.push({ avgRating: "desc" });

    // If location provided, use raw query for geo distance filtering and sorting
    if (hasLocation) {
      const rawMax = Number(maxDistance) || 25;
      const maxDist = rawMax > 500 ? rawMax / 1000 : rawMax;

      let extraWhere = `wp."isAvailable" = true AND wp."verificationStatus" = 'verified' AND wp."avgRating" >= ${Number(minRating)}`;
      if (minRate) extraWhere += ` AND wp."dailyRate" >= ${Number(minRate)}`;
      if (maxRate) extraWhere += ` AND wp."dailyRate" <= ${Number(maxRate)}`;
      if (minExperienceYears) extraWhere += ` AND wp."experienceYears" >= ${Number(minExperienceYears)}`;

      try {
        const countResult = await prisma.$queryRaw`
          SELECT COUNT(*) as total
          FROM "WorkerProfile" wp
          WHERE ${Prisma.raw(extraWhere)}
            AND wp."locationLat" IS NOT NULL
            AND wp."locationLng" IS NOT NULL
            AND (
              6371 * acos(
                LEAST(1, GREATEST(-1,
                  cos(radians(${searchLat})) * cos(radians(wp."locationLat")) *
                  cos(radians(wp."locationLng") - radians(${searchLng})) +
                  sin(radians(${searchLat})) * sin(radians(wp."locationLat"))
                ))
              )
            ) <= ${maxDist}
        `;

        const total = Number(countResult[0]?.total || 0);

        const rawWorkers = await prisma.$queryRaw`
          SELECT wp.*,
            (
              6371000 * acos(
                LEAST(1, GREATEST(-1,
                  cos(radians(${searchLat})) * cos(radians(wp."locationLat")) *
                  cos(radians(wp."locationLng") - radians(${searchLng})) +
                  sin(radians(${searchLat})) * sin(radians(wp."locationLat"))
                ))
              )
            ) AS "distanceFromUser"
          FROM "WorkerProfile" wp
          WHERE ${Prisma.raw(extraWhere)}
            AND wp."locationLat" IS NOT NULL
            AND wp."locationLng" IS NOT NULL
            AND (
              6371 * acos(
                LEAST(1, GREATEST(-1,
                  cos(radians(${searchLat})) * cos(radians(wp."locationLat")) *
                  cos(radians(wp."locationLng") - radians(${searchLng})) +
                  sin(radians(${searchLat})) * sin(radians(wp."locationLat"))
                ))
              )
            ) <= ${maxDist}
          ORDER BY "distanceFromUser" ASC, wp."avgRating" DESC
          LIMIT ${Number(limit)}
          OFFSET ${skip}
        `;

        const workers = rawWorkers.map((w) => ({
          ...w,
          distanceFromUser: Math.round(Number(w.distanceFromUser || 0)),
          location: {
            type: "Point",
            coordinates: [w.locationLng, w.locationLat],
            city: w.locationCity || w.city || "",
            state: w.locationState || w.state || "",
            address: w.locationAddress || w.streetAddress || "",
          },
        }));

        return res.status(200).json({
          status: "success",
          data: {
            workers,
            pagination: {
              total,
              page: Number(page),
              limit: Number(limit),
              totalPages: Math.ceil(total / Number(limit)),
            },
          },
        });
      } catch (rawError) {
        console.warn("⚠️ Geo query fallback:", rawError.message);
      }
    }

    // Non-geo search using Prisma ORM
    const [workers, total] = await Promise.all([
      prisma.workerProfile.findMany({
        where,
        include: {
          primarySkill: { select: { id: true, name: true, category: true } },
          secondarySkills: { include: { skill: { select: { id: true, name: true, category: true } } } },
          user: { select: { phone: true } },
        },
        orderBy,
        skip,
        take: Number(limit),
      }),
      prisma.workerProfile.count({ where }),
    ]);

    const normalizedWorkers = workers.map((w) => ({
      ...w,
      location:
        w.locationLat && w.locationLng
          ? {
              type: "Point",
              coordinates: [w.locationLng, w.locationLat],
              city: w.locationCity || w.city || "",
              state: w.locationState || w.state || "",
              address: w.locationAddress || w.streetAddress || "",
            }
          : w.location || null,
    }));

    res.status(200).json({
      status: "success",
      data: {
        workers: normalizedWorkers,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / Number(limit)),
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
        profile = await prisma.workerProfile.findUnique({
          where: { id: workerId },
          include: {
            primarySkill: { select: { name: true, category: true, icon: true } },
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
