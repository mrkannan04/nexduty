import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { workerMatchesSkillOrCategory } from "../utils/skillMatcher.js";
import { ApiError as AppError } from "../utils/ApiError.js";
import { io } from "../server.js";
import { emitToUser } from "../socket/socketHandlers.js";
import { createNotification } from "./notificationController.js";

// Helper to generate unique work ticket ID
const generateWorkTicketId = () => {
  return `ND-${Math.floor(100000 + Math.random() * 900000)}`;
};

const formatJob = (job) => {
  if (!job) return null;
  const wp =
    memoryStore.workerProfiles.get(job.workerUserId) ||
    memoryStore.workerProfiles.get(job.workerId) ||
    job.worker ||
    job.workerProfile;
  const ep = job.employer || job.employerProfile;
  const hasCoords =
    Number.isFinite(Number(job.locationLat)) &&
    Number.isFinite(Number(job.locationLng)) &&
    (Number(job.locationLat) !== 0 || Number(job.locationLng) !== 0);

  return {
    ...job,
    _id: job.id,
    employerUserId: job.employerUserId || ep?.userId || null,
    workerUserId: job.workerUserId || wp?.userId || null,
    workerProfile: wp || null,
    employerProfile: ep || null,
    location:
      job.location ||
      (job.locationAddress || hasCoords
        ? {
            address: job.locationAddress || "Work Location",
            lat: job.locationLat || 0,
            lng: job.locationLng || 0,
            coordinates: [job.locationLng || 0, job.locationLat || 0],
          }
        : undefined),
  };
};

// Resolve worker profile & userId across PostgreSQL and memoryStore
const resolveWorkerTarget = async (workerId) => {
  if (getIsPostgresConnected()) {
    const wp = await prisma.workerProfile
      .findFirst({
        where: { OR: [{ id: workerId }, { userId: workerId }] },
        include: { user: { select: { phone: true } }, primarySkill: true },
      })
      .catch(() => null);
    if (wp) return wp;
  }
  return (
    memoryStore.workerProfiles.get(workerId) ||
    Array.from(memoryStore.workerProfiles.values()).find(
      (w) => w.id === workerId || w.userId === workerId
    ) ||
    null
  );
};

// Resolve employer profile & userId
const resolveEmployerTarget = async (userId) => {
  if (getIsPostgresConnected()) {
    let ep = await prisma.employerProfile.findUnique({ where: { userId } }).catch(() => null);
    if (!ep) {
      ep = await prisma.employerProfile
        .create({
          data: {
            userId,
            fullName: "Enterprise Employer",
            companyName: "Business Enterprise",
          },
        })
        .catch(() => null);
    }
    if (ep) return ep;
  }
  return (
    memoryStore.employerProfiles.get(userId) || {
      id: `ep_${userId}`,
      userId,
      fullName: "Enterprise Employer",
      companyName: "Prime Workforce Solutions",
    }
  );
};

// @desc    Create a new job (Work Ticket) & dispatch live alert to worker
// @route   POST /api/v1/jobs
// @access  Private (give2work only)
export const createJob = async (req, res, next) => {
  try {
    const {
      workerId,
      requiredSkill,
      maxDistanceKm = 25,
      title,
      description,
      workType,
      numberOfWorkers,
      workDate,
      startTime,
      duration,
      budget,
      specialInstructions,
      isEmergency,
      location,
    } = req.body;

    // Apply 1.3x Emergency Surge Pricing if flagged as emergency
    let baseBudget = Number(budget) || 2500;
    if (isEmergency) {
      baseBudget = Math.round(baseBudget * 1.3);
    }

    const employerProfile = await resolveEmployerTarget(req.user.id);
    const workerProfile = workerId ? await resolveWorkerTarget(workerId) : null;
    if (workerId && !workerProfile) {
      return next(new AppError("Selected worker not found", 404));
    }

    const isBroadcast = !workerProfile;
    const jobLat = Number(location?.coordinates?.[1] ?? location?.lat ?? 0);
    const jobLng = Number(location?.coordinates?.[0] ?? location?.lng ?? 0);
    const hasCoords = Number.isFinite(jobLat) && Number.isFinite(jobLng) && (jobLat !== 0 || jobLng !== 0);

    let broadcastWorkerIds = [];
    if (isBroadcast) {
      const skillFilter = requiredSkill && requiredSkill !== "All Skills" ? requiredSkill : undefined;

      if (getIsPostgresConnected()) {
        const allDbWorkers = await prisma.workerProfile
          .findMany({
            where: {
              isAvailable: true,
              verificationStatus: { not: "rejected" },
              user: { isBanned: false, isActive: true },
            },
            include: {
              primarySkill: { select: { name: true, category: true } },
              secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
            },
            take: 150,
          })
          .catch(() => []);

        let matchedDb = skillFilter
          ? allDbWorkers.filter((w) => workerMatchesSkillOrCategory(w, skillFilter))
          : allDbWorkers;

        if (matchedDb.length === 0) {
          matchedDb = allDbWorkers;
        }
        broadcastWorkerIds = matchedDb
          .map((w) => w.userId)
          .filter((uid) => uid && uid !== req.user.id);
      }

      if (broadcastWorkerIds.length === 0) {
        let matched = memoryStore.searchWorkers({
          skill: skillFilter,
          ...(hasCoords ? { lat: jobLat, lng: jobLng, maxDistance: Number(maxDistanceKm) || 25 } : {}),
          sortBy: hasCoords ? "distance" : "rating",
          limit: 50,
        }).workers;

        if (matched.length === 0 && skillFilter) {
          matched = memoryStore.searchWorkers({ skill: skillFilter, limit: 50 }).workers;
        }
        if (matched.length === 0) {
          matched = memoryStore.searchWorkers({ limit: 50 }).workers;
        }

        broadcastWorkerIds = matched
          .map((w) => w.userId)
          .filter((uid) => uid && uid !== req.user.id);
      }
    }

    const targetWorkerUserId = workerProfile?.userId || null;

    let createdJob = null;

    if (getIsPostgresConnected()) {
      try {
        let wallet = await prisma.wallet.findUnique({ where: { userId: req.user.id } });
        if (!wallet) {
          wallet = await prisma.wallet.create({
            data: {
              userId: req.user.id,
              userType: "employer",
              balance: 25000,
            },
          });
        }

        // For broadcast jobs in Postgres, broadcastWorkerIds already resolved above; also keep fallback
        if (isBroadcast && broadcastWorkerIds.length === 0) {
          const dbWorkers = await prisma.workerProfile
            .findMany({
              where: {
                isAvailable: true,
                verificationStatus: { not: "rejected" },
                user: { isBanned: false, isActive: true },
              },
              select: { userId: true },
              take: 50,
            })
            .catch(() => []);
          broadcastWorkerIds = dbWorkers
            .map((w) => w.userId)
            .filter((uid) => uid && uid !== req.user.id);
        }

        const startOtp = String(Math.floor(1000 + Math.random() * 9000));
        const job = await prisma.job.create({
          data: {
            jobId: generateWorkTicketId(),
            employerId: employerProfile.id,
            workerId: workerProfile?.id || null,
            isBroadcast,
            requiredSkill: requiredSkill || workerProfile?.primarySkill?.name || "General",
            broadcastWorkerIds,
            startOtp,
            title: title || (isEmergency ? "Emergency Workforce Request" : "Workforce Task"),
            description: description || "On-demand service task",
            workType: workType || "One-time Task",
            numberOfWorkers: Number(numberOfWorkers) || 1,
            workDate: workDate ? new Date(workDate) : new Date(),
            startTime: startTime || "10:00",
            duration: duration || "Half Day (5h)",
            budget: baseBudget,
            negotiatedPrice: baseBudget,
            specialInstructions,
            locationLat: hasCoords ? jobLat : null,
            locationLng: hasCoords ? jobLng : null,
            locationAddress: location?.address || "Employer Work Site",
            isEmergency: Boolean(isEmergency),
            status: "pending",
          },
          include: {
            worker: { include: { user: { select: { phone: true } }, primarySkill: true } },
            employer: { include: { user: { select: { phone: true } } } },
          },
        });

        await prisma.employerProfile
          .update({
            where: { id: employerProfile.id },
            data: { totalJobsPosted: { increment: 1 } },
          })
          .catch(() => null);

        if (wallet && baseBudget > 0 && wallet.balance >= baseBudget) {
          await prisma.wallet.update({
            where: { id: wallet.id },
            data: {
              balance: { decrement: baseBudget },
              totalSpent: { increment: baseBudget },
            },
          });

          await prisma.transaction.create({
            data: {
              walletId: wallet.id,
              userId: req.user.id,
              type: "debit",
              amount: baseBudget,
              description: `Escrow payment for Job ${job.jobId} ${isEmergency ? "(includes 1.3x Emergency Surge)" : ""}`,
              jobId: job.id,
              status: "success",
            },
          });
        }

        createdJob = {
          ...job,
          _id: job.id,
          employerUserId: req.user.id,
          workerUserId: targetWorkerUserId,
          matchedWorkerCount: isBroadcast ? broadcastWorkerIds.length : 1,
        };
      } catch (dbErr) {
        console.warn("⚠️ createJob Postgres fallback:", dbErr.message);
      }
    }

    if (!createdJob) {
      createdJob = memoryStore.createJob({
        workerId: workerProfile?.id || null,
        workerUserId: targetWorkerUserId,
        employerId: employerProfile.id,
        employerUserId: req.user.id,
        workerProfile: workerProfile || null,
        employerProfile,
        isBroadcast,
        requiredSkill: requiredSkill || workerProfile?.primarySkill?.name || "General",
        broadcastWorkerIds,
        matchedWorkerCount: isBroadcast ? broadcastWorkerIds.length : 1,
        title: title || (isEmergency ? "Emergency Workforce Request" : "On-Demand Service Task"),
        description: description || "Workforce task",
        workType: workType || "One-time Task",
        numberOfWorkers: Number(numberOfWorkers) || 1,
        workDate: workDate || new Date().toISOString().split("T")[0],
        startTime: startTime || "10:00 AM",
        duration: duration || "1 day",
        budget: baseBudget,
        negotiatedPrice: baseBudget,
        specialInstructions,
        location: location || { address: "Employer Work Site", coordinates: [77.5946, 12.9716] },
        isEmergency: Boolean(isEmergency),
        surgeMultiplier: isEmergency ? 1.3 : 1.0,
      });
    }

    // Dispatch live Rapido/Zomato ringing alert + persistent notification to matched worker(s)
    const recipients = isBroadcast
      ? broadcastWorkerIds
      : targetWorkerUserId
      ? [targetWorkerUserId]
      : [];

    for (const recipientUserId of recipients) {
      await createNotification({
        userId: recipientUserId,
        title: isBroadcast
          ? `🔔 Nearby ${requiredSkill || ""} Job Alert!`
          : isEmergency
          ? "⚡ Emergency Work Request!"
          : "🔔 New Work Ticket!",
        body: `${createdJob.title} • ${createdJob.location?.address || "Near you"} • ₹${baseBudget}`,
        type: "job",
        data: {
          jobId: createdJob.id,
          jobCode: createdJob.jobId,
          status: "pending",
          isBroadcast,
        },
        io,
      });

      emitToUser(io, recipientUserId, "job:new-request", {
        job: formatJob(createdJob),
        message: `${isEmergency ? "⚡ EMERGENCY: " : ""}${
          isBroadcast ? `Nearby ${requiredSkill || ""} Job Alert` : "New Work Ticket"
        } from ${employerProfile.companyName || employerProfile.fullName || "Employer"}`,
      });
    }

    res.status(201).json({
      status: "success",
      data: { job: formatJob(createdJob) },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all jobs for logged in user (Worker or Employer)
// @route   GET /api/v1/jobs
// @access  Private
export const getJobs = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      if (req.user.role === "ready2work") {
        const wp = memoryStore.workerProfiles.get(req.user.id);
        if (wp) wp.lastSeenAt = Date.now();
      }
      const jobs = memoryStore.getJobs(req.user.id, req.user.role).map(formatJob);
      return res.status(200).json({
        status: "success",
        results: jobs.length,
        data: { jobs },
      });
    }

    let where = {};
    let workerProfile = null;
    if (req.user.role === "ready2work") {
      workerProfile = await prisma.workerProfile.findUnique({
        where: { userId: req.user.id },
        include: {
          primarySkill: { select: { name: true, category: true } },
          secondarySkills: { include: { skill: { select: { name: true, category: true } } } },
        },
      });
      if (workerProfile && Date.now() - new Date(workerProfile.updatedAt).getTime() > 30000) {
        await prisma.workerProfile
          .update({ where: { id: workerProfile.id }, data: { updatedAt: new Date() } })
          .catch(() => null);
      }
      where = workerProfile
        ? {
            OR: [
              { workerId: workerProfile.id },
              { isBroadcast: true, status: "pending" },
            ],
          }
        : { isBroadcast: true, status: "pending" };
    } else if (req.user.role === "give2work") {
      const employerProfile = await prisma.employerProfile.findUnique({ where: { userId: req.user.id } });
      if (employerProfile) where.employerId = employerProfile.id;
    }

    let jobs = await prisma.job.findMany({
      where,
      include: {
        worker: {
          include: { user: { select: { phone: true } }, primarySkill: true },
        },
        employer: {
          include: { user: { select: { phone: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (req.user.role === "ready2work") {
      jobs = jobs.filter((j) => {
        if (workerProfile && j.workerId === workerProfile.id) return true;
        if (j.isBroadcast && j.status === "pending") {
          if (Array.isArray(j.broadcastWorkerIds) && j.broadcastWorkerIds.includes(req.user.id)) {
            return true;
          }
          if (workerProfile && workerProfile.isAvailable !== false) {
            return workerMatchesSkillOrCategory(workerProfile, j.requiredSkill);
          }
          return true;
        }
        return false;
      });
    }

    res.status(200).json({
      status: "success",
      results: jobs.length,
      data: { jobs: jobs.map(formatJob) },
    });
  } catch (error) {
    console.warn("⚠️ getJobs fallback to memoryStore:", error.message);
    const jobs = memoryStore.getJobs(req.user.id, req.user.role).map(formatJob);
    res.status(200).json({
      status: "success",
      results: jobs.length,
      data: { jobs },
    });
  }
};

// Authorization guard helper: prevents cross-user IDOR on work tickets
const isJobParticipant = (job, user, { allowPendingBroadcast = false, requireWorker = false } = {}) => {
  if (!job || !user) return false;
  if (user.role === "admin") return true;
  const employerUid = job.employerUserId || job.employer?.userId || job.employerProfile?.userId;
  const workerUid = job.workerUserId || job.worker?.userId || job.workerProfile?.userId;
  if (requireWorker) {
    if (workerUid && workerUid === user.id) return true;
    const wp = memoryStore.workerProfiles.get(user.id);
    return Boolean(wp && job.workerId === wp.id);
  }
  if (employerUid === user.id || workerUid === user.id) return true;
  const wp = memoryStore.workerProfiles.get(user.id);
  const ep = memoryStore.employerProfiles.get(user.id);
  if (wp && job.workerId === wp.id) return true;
  if (ep && job.employerId === ep.id) return true;
  if (
    allowPendingBroadcast &&
    user.role === "ready2work" &&
    job.isBroadcast &&
    job.status === "pending"
  ) {
    return true;
  }
  return false;
};

// @desc    Get job by ID
// @route   GET /api/v1/jobs/:id
// @access  Private
export const getJobById = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));
      if (!isJobParticipant(job, req.user, { allowPendingBroadcast: true })) {
        return next(new AppError("Not authorized to view this job", 403));
      }
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const job = await prisma.job.findUnique({
      where: { id: req.params.id },
      include: {
        worker: {
          include: { user: { select: { phone: true } }, primarySkill: true },
        },
        employer: {
          include: { user: { select: { phone: true } } },
        },
      },
    });

    if (!job) {
      const fallbackJob = memoryStore.getJobById(req.params.id);
      if (fallbackJob) {
        if (!isJobParticipant(fallbackJob, req.user, { allowPendingBroadcast: true })) {
          return next(new AppError("Not authorized to view this job", 403));
        }
        return res.status(200).json({ status: "success", data: { job: formatJob(fallbackJob) } });
      }
      return next(new AppError("Job not found", 404));
    }

    if (!isJobParticipant(job, req.user, { allowPendingBroadcast: true })) {
      return next(new AppError("Not authorized to view this job", 403));
    }

    res.status(200).json({
      status: "success",
      data: { job: formatJob(job) },
    });
  } catch (error) {
    next(error);
  }
};

// Helper to notify employer of status change
const notifyEmployerJobStatus = async (job, status, message) => {
  let employerUserId = job?.employerUserId || job?.employerProfile?.userId;
  if (!employerUserId && job?.employerId) {
    const ep = memoryStore.employerProfiles.get(job.employerId);
    employerUserId = ep?.userId;
    if (!employerUserId && getIsPostgresConnected()) {
      const dbEp = await prisma.employerProfile.findUnique({ where: { id: job.employerId } }).catch(() => null);
      employerUserId = dbEp?.userId;
    }
  }
  if (employerUserId) {
    emitToUser(io, employerUserId, "job:status-changed", {
      jobId: job.id,
      job: formatJob(job),
      status,
      message,
    });
    await createNotification({
      userId: employerUserId,
      title: `Work Ticket ${status.toUpperCase()}`,
      body: message,
      type: "job",
      data: { jobId: job.id, status },
      io,
    });
  }
};

// @desc    Accept job request
// @route   PATCH /api/v1/jobs/:id/accept
// @access  Private (ready2work only)
export const acceptJob = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));

      if (job.status !== "pending" && job.workerUserId !== req.user.id) {
        return next(new AppError("This booking was already accepted by another worker", 409));
      }

      const liveWp = memoryStore.workerProfiles.get(req.user.id);
      job.workerUserId = req.user.id;
      job.workerId = liveWp?.id || job.workerId || `wp_${req.user.id}`;
      if (liveWp) {
        job.workerProfile = liveWp;
      }
      job.status = "accepted";
      job.acceptedAt = new Date().toISOString();

      memoryStore.saveToDisk();

      // Dismiss popup on any other workers who received this broadcast alert
      if (Array.isArray(job.broadcastWorkerIds)) {
        for (const otherWorkerUserId of job.broadcastWorkerIds) {
          if (otherWorkerUserId !== req.user.id) {
            emitToUser(io, otherWorkerUserId, "job:status-changed", {
              jobId: job.id,
              status: "claimed",
              message: "Another nearby worker accepted this booking.",
            });
          }
        }
      }

      await notifyEmployerJobStatus(job, "accepted", `${job.workerProfile?.fullName || "Worker"} accepted your booking! Live tracking active.`);

      if (job.employerUserId && liveWp?.locationLat && liveWp?.locationLng) {
        emitToUser(io, job.employerUserId, "worker:location-changed", {
          workerId: req.user.id,
          lat: liveWp.locationLat,
          lng: liveWp.locationLng,
          jobId: job.id,
          timestamp: Date.now(),
        });
      }

      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    let workerProfile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
    if (!workerProfile) {
      workerProfile = await prisma.workerProfile.create({ data: { userId: req.user.id } });
    }

    const job = await prisma.job.findFirst({
      where: {
        id: req.params.id,
        OR: [
          { workerId: workerProfile.id },
          { isBroadcast: true, status: "pending" },
        ],
      },
      include: { employer: true, worker: true },
    });
    if (!job) {
      return next(new AppError("Job not found or already accepted by another worker", 409));
    }

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "accepted",
        workerId: workerProfile.id,
        acceptedAt: new Date(),
      },
      include: {
        employer: { include: { user: { select: { phone: true } } } },
        worker: { include: { user: { select: { phone: true } }, primarySkill: true } },
      },
    });

    if (Array.isArray(job.broadcastWorkerIds)) {
      for (const otherWorkerUserId of job.broadcastWorkerIds) {
        if (otherWorkerUserId !== req.user.id) {
          emitToUser(io, otherWorkerUserId, "job:status-changed", {
            jobId: job.id,
            status: "claimed",
            message: "Another nearby worker accepted this booking.",
          });
        }
      }
    }

    await notifyEmployerJobStatus(updatedJob, "accepted", `${workerProfile.fullName || "Worker"} accepted your booking! Live tracking active.`);

    res.status(200).json({
      status: "success",
      data: { job: formatJob(updatedJob) },
    });
  } catch (error) {
    const job = memoryStore.getJobById(req.params.id);
    if (job) {
      job.status = "accepted";
      await notifyEmployerJobStatus(job, "accepted", "Worker accepted your booking!");
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }
    next(error);
  }
};

const MAX_START_DISTANCE_METERS = 100;

const calcDistanceMeters = (lat1, lng1, lat2, lng2) => {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// @desc    Start the job (requires 50-100m GPS proximity to work site + optional 4-digit startOtp)
// @route   PATCH /api/v1/jobs/:id/start
// @access  Private (ready2work only)
export const startJob = async (req, res, next) => {
  try {
    const { checkInPhoto, startOtp, workerLat, workerLng } = req.body || {};

    const parseCoord = (v) => {
      const n = Number(v);
      return Number.isFinite(n) && n !== 0 ? n : null;
    };

    const verifyProximity = (jobObj, wpObj) => {
      const jobLat = parseCoord(jobObj?.locationLat ?? jobObj?.location?.coordinates?.[1] ?? jobObj?.location?.lat);
      const jobLng = parseCoord(jobObj?.locationLng ?? jobObj?.location?.coordinates?.[0] ?? jobObj?.location?.lng);
      if (jobLat === null || jobLng === null) return { ok: true, distanceMeters: null };

      const wLat = parseCoord(workerLat) ?? parseCoord(wpObj?.locationLat ?? wpObj?.location?.coordinates?.[1]);
      const wLng = parseCoord(workerLng) ?? parseCoord(wpObj?.locationLng ?? wpObj?.location?.coordinates?.[0]);
      if (wLat === null || wLng === null) {
        return {
          ok: false,
          message:
            "Please enable GPS location on your device before starting work — you must be within 100 meters of the employer's work site.",
        };
      }

      const distMeters = Math.round(calcDistanceMeters(wLat, wLng, jobLat, jobLng));
      if (distMeters > MAX_START_DISTANCE_METERS) {
        return {
          ok: false,
          distanceMeters: distMeters,
          message: `You are ${distMeters}m away from the work location. Move within 100 meters (50–100m range) of the employer's site to start work.`,
        };
      }
      return { ok: true, distanceMeters: distMeters, wLat, wLng };
    };

    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));
      if (!isJobParticipant(job, req.user, { requireWorker: true })) {
        return next(new AppError("Not authorized to start this job", 403));
      }
      if (startOtp && job.startOtp && String(startOtp).trim() !== String(job.startOtp)) {
        return next(new AppError("Invalid 4-digit Start PIN from employer", 400));
      }
      const wp = memoryStore.workerProfiles.get(req.user.id);
      const proximity = verifyProximity(job, wp);
      if (!proximity.ok) {
        return next(new AppError(proximity.message, 400));
      }
      if (proximity.wLat && proximity.wLng && wp) {
        memoryStore.updateWorkerProfile(req.user.id, {
          locationLat: proximity.wLat,
          locationLng: proximity.wLng,
        });
      }
      job.status = "started";
      job.checkInTime = new Date();
      if (checkInPhoto) job.checkInPhoto = checkInPhoto;
      memoryStore.saveToDisk();
      await notifyEmployerJobStatus(job, "started", "Worker arrived within work zone & checked in! Work has started.");
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const workerProfile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
    const job = await prisma.job.findFirst({ where: { id: req.params.id, workerId: workerProfile?.id } });

    if (!job) return next(new AppError("Job not found", 404));

    if (startOtp && job.startOtp && String(startOtp).trim() !== String(job.startOtp)) {
      return next(new AppError("Invalid 4-digit Start PIN from employer", 400));
    }

    const proximity = verifyProximity(job, workerProfile);
    if (!proximity.ok) {
      return next(new AppError(proximity.message, 400));
    }
    if (proximity.wLat && proximity.wLng && workerProfile) {
      await prisma.workerProfile
        .update({
          where: { id: workerProfile.id },
          data: { locationLat: proximity.wLat, locationLng: proximity.wLng },
        })
        .catch(() => null);
    }

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "started",
        checkInTime: new Date(),
        ...(checkInPhoto && { checkInPhoto }),
      },
      include: {
        employer: { include: { user: { select: { phone: true } } } },
        worker: { include: { user: { select: { phone: true } }, primarySkill: true } },
      },
    });

    await notifyEmployerJobStatus(updatedJob, "started", "Worker arrived within work zone & checked in! Work has started.");

    res.status(200).json({
      status: "success",
      data: { job: formatJob(updatedJob) },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Complete the job (5% fee / 95% worker net payout)
// @route   PATCH /api/v1/jobs/:id/complete
// @access  Private (ready2work only)
export const completeJob = async (req, res, next) => {
  try {
    const rawJob = memoryStore.getJobById(req.params.id);

    if (!getIsPostgresConnected()) {
      if (!rawJob) return next(new AppError("Job not found", 404));
      if (!isJobParticipant(rawJob, req.user, { requireWorker: true })) {
        return next(new AppError("Not authorized to complete this job", 403));
      }

      const amount = rawJob.negotiatedPrice || rawJob.budget || 2500;
      const platformFee = Math.round(amount * 0.05);
      const workerPayout = amount - platformFee;

      if (rawJob.status === "completed") {
        return res.status(200).json({
          status: "success",
          message: rawJob.paymentAcknowledged
            ? `Job already completed & settled! ₹${rawJob.workerPayout || workerPayout} credited.`
            : `Job completed! Proceed to Cash or UPI payment acknowledgement.`,
          data: {
            job: formatJob(rawJob),
            platformFee: rawJob.platformFee ?? platformFee,
            workerPayout: rawJob.workerPayout ?? workerPayout,
          },
        });
      }

      rawJob.status = "completed";
      rawJob.checkOutTime = new Date();
      rawJob.paymentStatus = "awaiting_acknowledgement";
      rawJob.paymentAcknowledged = false;
      rawJob.payoutCredited = false;
      rawJob.platformFee = platformFee;
      rawJob.workerPayout = workerPayout;
      if (req.body?.checkOutPhoto) rawJob.checkOutPhoto = req.body.checkOutPhoto;

      const workerUserId = rawJob.workerUserId || req.user.id;
      const wp = memoryStore.workerProfiles.get(workerUserId);
      if (wp) {
        wp.totalJobsCompleted = (wp.totalJobsCompleted || 0) + 1;
        wp.xpPoints = (wp.xpPoints || 0) + 50;
      }
      const ep = rawJob.employerUserId ? memoryStore.employerProfiles.get(rawJob.employerUserId) : null;
      if (ep) {
        ep.totalJobsCompleted = (ep.totalJobsCompleted || 0) + 1;
        ep.totalSpent = (ep.totalSpent || 0) + amount;
      }

      memoryStore.saveToDisk();

      await notifyEmployerJobStatus(
        rawJob,
        "completed",
        `Work completed! Please choose By Cash or By UPI and acknowledge ₹${amount} payment.`
      );
      if (workerUserId) {
        emitToUser(io, workerUserId, "job:status-changed", {
          jobId: rawJob.id,
          job: formatJob(rawJob),
          status: "completed",
          message: `Work marked completed! Choose Cash or UPI and acknowledge payment.`,
        });
      }

      return res.status(200).json({
        status: "success",
        message: `Work completed! Please select By Cash or By UPI to acknowledge payment.`,
        data: { job: formatJob(rawJob), platformFee, workerPayout },
      });
    }

    const workerProfile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
    const job = await prisma.job.findFirst({
      where: { id: req.params.id, workerId: workerProfile?.id },
      include: { employer: true, worker: { include: { primarySkill: true } } },
    });

    if (!job) return next(new AppError("Job not found", 404));

    const amount = job.negotiatedPrice || job.budget || 2500;
    const platformFee = Math.round(amount * 0.05);
    const workerPayout = amount - platformFee;

    if (job.status === "completed") {
      return res.status(200).json({
        status: "success",
        message: job.paymentAcknowledged
          ? `Job already completed & settled! ₹${job.workerPayout || workerPayout} credited.`
          : "Job completed! Proceed to Cash or UPI payment acknowledgement.",
        data: {
          job: formatJob(job),
          platformFee: job.platformFee ?? platformFee,
          workerPayout: job.workerPayout ?? workerPayout,
        },
      });
    }

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "completed",
        checkOutTime: new Date(),
        paymentStatus: "awaiting_acknowledgement",
        paymentAcknowledged: false,
        payoutCredited: false,
        platformFee,
        workerPayout,
        ...(req.body?.checkOutPhoto && { checkOutPhoto: req.body.checkOutPhoto }),
      },
      include: {
        employer: { include: { user: { select: { phone: true } } } },
        worker: { include: { user: { select: { phone: true } }, primarySkill: true } },
      },
    });

    if (workerProfile) {
      await prisma.workerProfile.update({
        where: { id: workerProfile.id },
        data: {
          totalJobsCompleted: { increment: 1 },
          xpPoints: { increment: 50 },
        },
      }).catch(() => null);
    }
    if (job.employerId) {
      await prisma.employerProfile.update({
        where: { id: job.employerId },
        data: {
          totalJobsCompleted: { increment: 1 },
          totalSpent: { increment: amount },
        },
      }).catch(() => null);
    }

    await notifyEmployerJobStatus(
      updatedJob,
      "completed",
      `Work completed! Please choose By Cash or By UPI and acknowledge ₹${amount} payment.`
    );
    emitToUser(io, req.user.id, "job:status-changed", {
      jobId: updatedJob.id,
      job: formatJob(updatedJob),
      status: "completed",
      message: "Work marked completed! Choose Cash or UPI and acknowledge payment.",
    });

    res.status(200).json({
      status: "success",
      message: "Work completed! Please select By Cash or By UPI to acknowledge payment.",
      data: { job: formatJob(updatedJob), platformFee, workerPayout },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reject job request
// @route   PATCH /api/v1/jobs/:id/reject
// @access  Private (ready2work only)
export const rejectJob = async (req, res, next) => {
  try {
    const { rejectionReason } = req.body || {};
    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));
      if (!isJobParticipant(job, req.user, { allowPendingBroadcast: true })) {
        return next(new AppError("Not authorized to reject this job", 403));
      }
      job.status = "rejected";
      job.rejectionReason = rejectionReason || "Declined by worker";
      memoryStore.saveToDisk();
      await notifyEmployerJobStatus(job, "rejected", "Worker declined this work ticket.");
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const workerProfile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
    const existing = await prisma.job.findFirst({
      where: {
        id: req.params.id,
        OR: [
          ...(workerProfile ? [{ workerId: workerProfile.id }] : []),
          { isBroadcast: true, status: "pending" },
        ],
      },
    });
    if (!existing) return next(new AppError("Job not found or unauthorized", 403));

    const job = await prisma.job.update({
      where: { id: existing.id },
      data: {
        status: "rejected",
        rejectionReason: rejectionReason || "Declined by worker",
      },
      include: { employer: true },
    });

    await notifyEmployerJobStatus(job, "rejected", "Worker declined this work ticket.");

    res.status(200).json({ status: "success", data: { job: formatJob(job) } });
  } catch (error) {
    next(error);
  }
};

// @desc    Negotiate Price
// @route   PATCH /api/v1/jobs/:id/negotiate
// @access  Private
export const negotiatePrice = async (req, res, next) => {
  try {
    const { proposedPrice } = req.body || {};
    const price = Number(proposedPrice);
    if (!Number.isFinite(price) || price <= 0 || price > 10000000) {
      return next(new AppError("Invalid proposed price", 400));
    }

    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));
      if (!isJobParticipant(job, req.user)) {
        return next(new AppError("Not authorized to negotiate this job", 403));
      }
      job.negotiatedPrice = price;
      memoryStore.saveToDisk();
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const existing = await prisma.job.findUnique({
      where: { id: req.params.id },
      include: { employer: true, worker: true },
    });
    if (!existing) return next(new AppError("Job not found", 404));
    if (!isJobParticipant(existing, req.user)) {
      return next(new AppError("Not authorized to negotiate this job", 403));
    }

    const job = await prisma.job.update({
      where: { id: existing.id },
      data: { negotiatedPrice: price },
    });

    res.status(200).json({ status: "success", data: { job: formatJob(job) } });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel the job
// @route   PATCH /api/v1/jobs/:id/cancel
// @access  Private
export const cancelJob = async (req, res, next) => {
  try {
    const reason = req.body?.cancellationReason || "Cancelled by user";
    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));
      if (!isJobParticipant(job, req.user)) {
        return next(new AppError("Not authorized to cancel this job", 403));
      }
      job.status = "cancelled";
      job.cancellationReason = reason;
      memoryStore.saveToDisk();
      await notifyEmployerJobStatus(job, "cancelled", `Job cancelled: ${reason}`);
      if (job.workerUserId) {
        emitToUser(io, job.workerUserId, "job:status-changed", {
          jobId: job.id,
          job: formatJob(job),
          status: "cancelled",
          message: `Job cancelled: ${reason}`,
        });
      }
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const job = await prisma.job.findUnique({
      where: { id: req.params.id },
      include: { employer: true, worker: true },
    });
    if (!job) return next(new AppError("Job not found", 404));
    if (!isJobParticipant(job, req.user)) {
      return next(new AppError("Not authorized to cancel this job", 403));
    }

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "cancelled",
        cancelledById: req.user.id,
        cancellationReason: reason,
      },
      include: { employer: true, worker: true },
    });

    await notifyEmployerJobStatus(updatedJob, "cancelled", `Job cancelled: ${reason}`);
    if (updatedJob.worker?.userId) {
      emitToUser(io, updatedJob.worker.userId, "job:status-changed", {
        jobId: updatedJob.id,
        job: formatJob(updatedJob),
        status: "cancelled",
        message: `Job cancelled: ${reason}`,
      });
    }

    res.status(200).json({
      status: "success",
      data: { job: formatJob(updatedJob) },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a posted job
// @route   DELETE /api/v1/jobs/:id
// @access  Private (give2work or admin)
export const deleteJob = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));

      if (
        req.user.role !== "admin" &&
        job.employerUserId &&
        job.employerUserId !== req.user.id
      ) {
        return next(new AppError("Not authorized to delete this job", 403));
      }

      // Notify assigned worker and any broadcast recipients so popups close cleanly
      const notifyIds = new Set();
      if (job.workerUserId) notifyIds.add(job.workerUserId);
      if (Array.isArray(job.broadcastWorkerIds)) {
        job.broadcastWorkerIds.forEach((wid) => notifyIds.add(wid));
      }
      for (const wid of notifyIds) {
        emitToUser(io, wid, "job:status-changed", {
          jobId: job.id,
          status: "cancelled",
          message: `Job "${job.title}" was deleted by the employer.`,
        });
      }

      memoryStore.jobs.delete(job.id);
      memoryStore.saveToDisk();

      return res.status(200).json({
        status: "success",
        message: "Job deleted successfully",
        data: { deletedId: job.id },
      });
    }

    const job = await prisma.job.findUnique({
      where: { id: req.params.id },
      include: { employer: true, worker: true },
    });
    if (!job) return next(new AppError("Job not found", 404));

    if (
      req.user.role !== "admin" &&
      job.employer?.userId &&
      job.employer.userId !== req.user.id
    ) {
      return next(new AppError("Not authorized to delete this job", 403));
    }

    await prisma.job.delete({ where: { id: job.id } });

    if (job.worker?.userId) {
      emitToUser(io, job.worker.userId, "job:status-changed", {
        jobId: job.id,
        status: "cancelled",
        message: `Job "${job.title}" was deleted by the employer.`,
      });
    }

    res.status(200).json({
      status: "success",
      message: "Job deleted successfully",
      data: { deletedId: job.id },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Select payment method (Cash / UPI) and acknowledge completed job payment
// @route   PATCH /api/v1/jobs/:id/acknowledge-payment
// @access  Private (employer, assigned worker, or admin)
export const acknowledgePayment = async (req, res, next) => {
  try {
    const { paymentMethod, paymentReference } = req.body || {};
    const method = String(paymentMethod || "").toLowerCase();

    if (!["cash", "upi"].includes(method)) {
      return next(new AppError("Please choose paymentMethod: 'cash' or 'upi'", 400));
    }

    if (!getIsPostgresConnected()) {
      const rawJob = memoryStore.getJobById(req.params.id);
      if (!rawJob) return next(new AppError("Job not found", 404));
      if (rawJob.status !== "completed") {
        return next(new AppError("Complete the work ticket before acknowledging payment", 400));
      }

      const isAuthorized =
        req.user.role === "admin" ||
        rawJob.employerUserId === req.user.id ||
        rawJob.workerUserId === req.user.id;
      if (!isAuthorized) {
        return next(new AppError("Not authorized to acknowledge payment for this job", 403));
      }

      const amount = rawJob.negotiatedPrice || rawJob.budget || 2500;
      const platformFee = rawJob.platformFee ?? Math.round(amount * 0.05);
      const workerPayout = rawJob.workerPayout ?? amount - platformFee;

      if (rawJob.paymentAcknowledged && rawJob.paymentStatus === "paid") {
        return res.status(200).json({
          status: "success",
          message: `Payment already acknowledged (${rawJob.paymentMethod?.toUpperCase() || method.toUpperCase()}).`,
          data: { job: formatJob(rawJob), platformFee, workerPayout },
        });
      }

      rawJob.paymentMethod = method;
      rawJob.paymentReference = paymentReference ? String(paymentReference).trim() : null;
      rawJob.paymentAcknowledged = true;
      rawJob.paymentAcknowledgedAt = new Date().toISOString();
      rawJob.paymentAcknowledgedBy = req.user.role === "ready2work" ? "Worker" : "Employer";
      rawJob.paymentStatus = "paid";
      rawJob.platformFee = platformFee;
      rawJob.workerPayout = workerPayout;

      const workerUserId = rawJob.workerUserId;
      if (!rawJob.payoutCredited && workerUserId) {
        const { wallet } = memoryStore.getWallet(workerUserId, "ready2work");
        wallet.balance += workerPayout;
        wallet.totalEarned += workerPayout;
        memoryStore.addTransaction(wallet, {
          userId: workerUserId,
          type: "credit",
          amount: workerPayout,
          description: `${method.toUpperCase()} payout acknowledged for Job ${rawJob.jobId} (net 95% after 5% platform fee)`,
          jobId: rawJob.id,
          status: "success",
        });
        rawJob.payoutCredited = true;
      }

      if (rawJob.employerUserId) {
        const { wallet: empWallet, transactions: empTxs } = memoryStore.getWallet(
          rawJob.employerUserId,
          "give2work"
        );
        const hasJobDebit = (empTxs || []).some((t) => t.jobId === rawJob.id && t.type === "debit");
        if (!hasJobDebit) {
          empWallet.totalSpent = (empWallet.totalSpent || 0) + amount;
          memoryStore.addTransaction(empWallet, {
            userId: rawJob.employerUserId,
            type: "debit",
            amount,
            description: `${method.toUpperCase()} payment settled for Job ${rawJob.jobId}`,
            jobId: rawJob.id,
            status: "success",
          });
        }
      }

      memoryStore.saveToDisk();

      const msg = `Payment of ₹${amount} settled via ${method.toUpperCase()} and acknowledged by ${rawJob.paymentAcknowledgedBy}.`;
      const formatted = formatJob(rawJob);

      if (rawJob.employerUserId) {
        if (rawJob.employerUserId !== req.user.id) {
          await createNotification({
            userId: rawJob.employerUserId,
            type: "payment_acknowledged",
            title: "Payment Acknowledged",
            message: msg,
            link: `/employer/jobs/track/${rawJob.id}`,
          });
        }
        emitToUser(io, rawJob.employerUserId, "job:payment-acknowledged", {
          jobId: rawJob.id,
          job: formatted,
          paymentMethod: method,
          paymentAcknowledged: true,
          message: msg,
        });
        emitToUser(io, rawJob.employerUserId, "job:status-changed", {
          jobId: rawJob.id,
          job: formatted,
          status: "completed",
          message: msg,
        });
      }

      if (workerUserId) {
        if (workerUserId !== req.user.id) {
          await createNotification({
            userId: workerUserId,
            type: "payment_acknowledged",
            title: "Payment Acknowledged",
            message: `${msg} ₹${workerPayout} recorded in your earnings.`,
            link: `/worker/jobs/active/${rawJob.id}`,
          });
        }
        emitToUser(io, workerUserId, "job:payment-acknowledged", {
          jobId: rawJob.id,
          job: formatted,
          paymentMethod: method,
          paymentAcknowledged: true,
          message: msg,
        });
        emitToUser(io, workerUserId, "job:status-changed", {
          jobId: rawJob.id,
          job: formatted,
          status: "completed",
          message: msg,
        });
      }

      return res.status(200).json({
        status: "success",
        message: msg,
        data: { job: formatted, platformFee, workerPayout },
      });
    }

    const job = await prisma.job.findUnique({
      where: { id: req.params.id },
      include: { employer: true, worker: { include: { primarySkill: true } } },
    });
    if (!job) return next(new AppError("Job not found", 404));
    if (job.status !== "completed") {
      return next(new AppError("Complete the work ticket before acknowledging payment", 400));
    }

    const isAuthorized =
      req.user.role === "admin" ||
      job.employer?.userId === req.user.id ||
      job.worker?.userId === req.user.id;
    if (!isAuthorized) {
      return next(new AppError("Not authorized to acknowledge payment for this job", 403));
    }

    const amount = job.negotiatedPrice || job.budget || 2500;
    const platformFee = job.platformFee ?? Math.round(amount * 0.05);
    const workerPayout = job.workerPayout ?? amount - platformFee;

    if (job.paymentAcknowledged && job.paymentStatus === "paid") {
      return res.status(200).json({
        status: "success",
        message: `Payment already acknowledged (${(job.paymentMethod || method).toUpperCase()}).`,
        data: { job: formatJob(job), platformFee, workerPayout },
      });
    }

    const acknowledgedBy = req.user.role === "ready2work" ? "Worker" : "Employer";
    const refTrimmed = paymentReference ? String(paymentReference).trim() : null;

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        paymentMethod: method,
        paymentReference: refTrimmed,
        paymentAcknowledged: true,
        paymentAcknowledgedAt: new Date(),
        paymentAcknowledgedBy: acknowledgedBy,
        paymentStatus: "paid",
        platformFee,
        workerPayout,
      },
      include: { employer: true, worker: { include: { primarySkill: true } } },
    });

    const workerUserId = job.worker?.userId;
    if (!job.payoutCredited && workerUserId) {
      let workerWallet = await prisma.wallet.findUnique({ where: { userId: workerUserId } });
      if (!workerWallet) {
        workerWallet = await prisma.wallet.create({
          data: {
            userId: workerUserId,
            userType: "ready2work",
            balance: workerPayout,
            totalEarned: workerPayout,
          },
        });
      } else {
        workerWallet = await prisma.wallet.update({
          where: { id: workerWallet.id },
          data: {
            balance: { increment: workerPayout },
            totalEarned: { increment: workerPayout },
          },
        });
      }
      await prisma.transaction.create({
        data: {
          walletId: workerWallet.id,
          userId: workerUserId,
          type: "credit",
          amount: workerPayout,
          description: `${method.toUpperCase()} payout acknowledged for Job ${job.jobId} (net 95% after 5% platform fee)`,
          jobId: job.id,
          status: "success",
        },
      });
      await prisma.job.update({
        where: { id: job.id },
        data: { payoutCredited: true },
      });
    }

    const employerUserId = job.employer?.userId;
    if (employerUserId) {
      const existingEmpDebit = await prisma.transaction.findFirst({
        where: { userId: employerUserId, jobId: job.id, type: "debit" },
      });
      if (!existingEmpDebit) {
        let empWallet = await prisma.wallet.findUnique({ where: { userId: employerUserId } });
        if (!empWallet) {
          empWallet = await prisma.wallet.create({
            data: {
              userId: employerUserId,
              userType: "employer",
              balance: 0,
              totalSpent: amount,
            },
          });
        } else {
          empWallet = await prisma.wallet.update({
            where: { id: empWallet.id },
            data: { totalSpent: { increment: amount } },
          });
        }
        await prisma.transaction.create({
          data: {
            walletId: empWallet.id,
            userId: employerUserId,
            type: "debit",
            amount,
            description: `${method.toUpperCase()} payment settled for Job ${job.jobId}`,
            jobId: job.id,
            status: "success",
          },
        });
      }
    }

    const msg = `Payment of ₹${amount} settled via ${method.toUpperCase()} and acknowledged by ${acknowledgedBy}.`;
    const formatted = formatJob({ ...updatedJob, payoutCredited: true });
    if (job.employer?.userId && job.employer.userId !== req.user.id) {
      await createNotification({
        userId: job.employer.userId,
        type: "payment_acknowledged",
        title: "Payment Acknowledged",
        message: msg,
        link: `/employer/jobs/track/${job.id}`,
      });
    }
    if (workerUserId && workerUserId !== req.user.id) {
      await createNotification({
        userId: workerUserId,
        type: "payment_acknowledged",
        title: "Payment Acknowledged",
        message: `${msg} ₹${workerPayout} recorded in your earnings.`,
        link: `/worker/jobs/active/${job.id}`,
      });
    }

    res.status(200).json({
      status: "success",
      message: msg,
      data: {
        job: formatted,
        platformFee,
        workerPayout,
      },
    });
  } catch (error) {
    next(error);
  }
};
