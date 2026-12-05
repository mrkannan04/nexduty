import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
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
  const latestWp =
    memoryStore.workerProfiles.get(job.workerUserId) ||
    memoryStore.workerProfiles.get(job.workerId) ||
    job.workerProfile;
  return {
    ...job,
    _id: job.id,
    workerProfile: latestWp || job.workerProfile,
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
      let matched = memoryStore.searchWorkers({
        skill: skillFilter,
        ...(hasCoords ? { lat: jobLat, lng: jobLng, maxDistance: Number(maxDistanceKm) || 25 } : {}),
        sortBy: hasCoords ? "distance" : "rating",
        limit: 50,
      }).workers;

      // Fallback without radius cap if strict radius yielded 0 skill-matched workers
      if (matched.length === 0 && skillFilter) {
        matched = memoryStore.searchWorkers({ skill: skillFilter, limit: 50 }).workers;
      }

      broadcastWorkerIds = matched
        .map((w) => w.userId)
        .filter((uid) => uid && uid !== req.user.id);
    }

    const targetWorkerUserId = workerProfile?.userId || null;

    let createdJob = null;

    if (getIsPostgresConnected() && workerProfile) {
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

        const job = await prisma.job.create({
          data: {
            jobId: generateWorkTicketId(),
            employerId: employerProfile.id,
            workerId: workerProfile.id,
            title: title || (isEmergency ? "Emergency Workforce Request" : "Workforce Task"),
            description: description || "On-demand service task",
            workType: workType || "One-time Task",
            numberOfWorkers: Number(numberOfWorkers) || 1,
            workDate: workDate || new Date().toISOString().split("T")[0],
            startTime: startTime || "10:00",
            duration: duration || "Half Day (5h)",
            budget: baseBudget,
            negotiatedPrice: baseBudget,
            specialInstructions,
            location,
            isEmergency: Boolean(isEmergency),
            status: "pending",
          },
          include: {
            workerProfile: { include: { user: { select: { phone: true } }, primarySkill: true } },
            employerProfile: { include: { user: { select: { phone: true } } } },
          },
        });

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
          startOtp: String(Math.floor(1000 + Math.random() * 9000)),
          employerUserId: req.user.id,
          workerUserId: targetWorkerUserId,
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
      const jobs = memoryStore.getJobs(req.user.id, req.user.role).map(formatJob);
      return res.status(200).json({
        status: "success",
        results: jobs.length,
        data: { jobs },
      });
    }

    let where = {};
    if (req.user.role === "ready2work") {
      const workerProfile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
      if (workerProfile) where.workerId = workerProfile.id;
    } else if (req.user.role === "give2work") {
      const employerProfile = await prisma.employerProfile.findUnique({ where: { userId: req.user.id } });
      if (employerProfile) where.employerId = employerProfile.id;
    }

    const jobs = await prisma.job.findMany({
      where,
      include: {
        workerProfile: {
          include: { user: { select: { phone: true } }, primarySkill: true },
        },
        employerProfile: {
          include: { user: { select: { phone: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });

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

// @desc    Get job by ID
// @route   GET /api/v1/jobs/:id
// @access  Private
export const getJobById = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const job = await prisma.job.findUnique({
      where: { id: req.params.id },
      include: {
        workerProfile: {
          include: { user: { select: { phone: true } }, primarySkill: true },
        },
        employerProfile: {
          include: { user: { select: { phone: true } } },
        },
      },
    });

    if (!job) {
      const fallbackJob = memoryStore.getJobById(req.params.id);
      if (fallbackJob) {
        return res.status(200).json({ status: "success", data: { job: formatJob(fallbackJob) } });
      }
      return next(new AppError("Job not found", 404));
    }

    res.status(200).json({
      status: "success",
      data: { job: formatJob(job) },
    });
  } catch (error) {
    const job = memoryStore.getJobById(req.params.id);
    if (job) {
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }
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

    const workerProfile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
    if (!workerProfile) {
      return next(new AppError("Worker profile not found", 404));
    }

    const job = await prisma.job.findFirst({
      where: { id: req.params.id, workerId: workerProfile.id },
      include: { employerProfile: true, workerProfile: true },
    });
    if (!job) {
      return next(new AppError("Job not found or unauthorized", 404));
    }

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: { status: "accepted" },
      include: { employerProfile: true, workerProfile: { include: { primarySkill: true } } },
    });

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

// @desc    Start the job (optionally verifying 4-digit startOtp)
// @route   PATCH /api/v1/jobs/:id/start
// @access  Private (ready2work only)
export const startJob = async (req, res, next) => {
  try {
    const { checkInPhoto, startOtp } = req.body || {};

    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (!job) return next(new AppError("Job not found", 404));
      if (startOtp && job.startOtp && String(startOtp).trim() !== String(job.startOtp)) {
        return next(new AppError("Invalid 4-digit Start PIN from employer", 400));
      }
      job.status = "started";
      job.checkInTime = new Date();
      if (checkInPhoto) job.checkInPhoto = checkInPhoto;
      memoryStore.saveToDisk();
      await notifyEmployerJobStatus(job, "started", "Worker arrived & checked in! Work has started.");
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const workerProfile = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
    const job = await prisma.job.findFirst({ where: { id: req.params.id, workerId: workerProfile.id } });

    if (!job) return next(new AppError("Job not found", 404));

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "started",
        checkInTime: new Date(),
        ...(checkInPhoto && { checkInPhoto }),
      },
      include: { employerProfile: true, workerProfile: { include: { primarySkill: true } } },
    });

    await notifyEmployerJobStatus(updatedJob, "started", "Worker arrived & checked in! Work has started.");

    res.status(200).json({
      status: "success",
      data: { job: formatJob(updatedJob) },
    });
  } catch (error) {
    const job = memoryStore.getJobById(req.params.id);
    if (job) {
      job.status = "started";
      await notifyEmployerJobStatus(job, "started", "Worker checked in! Work has started.");
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }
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
    const job = await prisma.job.findFirst({ where: { id: req.params.id, workerId: workerProfile.id } });

    if (!job) return next(new AppError("Job not found", 404));

    const amount = job.negotiatedPrice || job.budget || 2500;
    const platformFee = Math.round(amount * 0.05);
    const workerPayout = amount - platformFee;

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "completed",
        checkOutTime: new Date(),
        paymentStatus: "paid",
        ...(req.body?.checkOutPhoto && { checkOutPhoto: req.body.checkOutPhoto }),
      },
      include: { employerProfile: true, workerProfile: { include: { primarySkill: true } } },
    });

    const workerWallet = await prisma.wallet.findUnique({ where: { userId: req.user.id } });
    if (workerWallet) {
      await prisma.wallet.update({
        where: { id: workerWallet.id },
        data: {
          balance: { increment: workerPayout },
          totalEarned: { increment: workerPayout },
        },
      });

      await prisma.transaction.create({
        data: {
          walletId: workerWallet.id,
          userId: req.user.id,
          type: "credit",
          amount: workerPayout,
          description: `Payout for Job ${job.jobId} (net 95% after 5% platform fee)`,
          status: "success",
        },
      });
    }

    await notifyEmployerJobStatus(updatedJob, "completed", `Job completed! Escrow payout of ₹${workerPayout} released.`);

    res.status(200).json({
      status: "success",
      message: `Job completed! ₹${workerPayout} credited.`,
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
      if (job) {
        job.status = "rejected";
        job.rejectionReason = rejectionReason || "Declined by worker";
        memoryStore.saveToDisk();
        await notifyEmployerJobStatus(job, "rejected", "Worker declined this work ticket.");
      }
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const job = await prisma.job.update({
      where: { id: req.params.id },
      data: {
        status: "rejected",
        rejectionReason: rejectionReason || "Declined by worker",
      },
      include: { employerProfile: true },
    });

    await notifyEmployerJobStatus(job, "rejected", "Worker declined this work ticket.");

    res.status(200).json({ status: "success", data: { job: formatJob(job) } });
  } catch (error) {
    const job = memoryStore.getJobById(req.params.id);
    if (job) {
      job.status = "rejected";
      await notifyEmployerJobStatus(job, "rejected", "Worker declined this work ticket.");
    }
    res.status(200).json({ status: "success", data: { job: formatJob(job) } });
  }
};

// @desc    Negotiate Price
// @route   PATCH /api/v1/jobs/:id/negotiate
// @access  Private
export const negotiatePrice = async (req, res, next) => {
  try {
    const { proposedPrice } = req.body;
    const price = Number(proposedPrice);
    if (!price || price <= 0) {
      return next(new AppError("Invalid proposed price", 400));
    }

    if (!getIsPostgresConnected()) {
      const job = memoryStore.getJobById(req.params.id);
      if (job) job.negotiatedPrice = price;
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const job = await prisma.job.update({
      where: { id: req.params.id },
      data: { negotiatedPrice: price },
    });

    res.status(200).json({ status: "success", data: { job: formatJob(job) } });
  } catch (error) {
    const job = memoryStore.getJobById(req.params.id);
    if (job) job.negotiatedPrice = Number(req.body?.proposedPrice) || job.budget;
    res.status(200).json({ status: "success", data: { job: formatJob(job) } });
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
      if (job) {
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
      }
      return res.status(200).json({ status: "success", data: { job: formatJob(job) } });
    }

    const job = await prisma.job.findUnique({ where: { id: req.params.id } });
    if (!job) return next(new AppError("Job not found", 404));

    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "cancelled",
        cancelledBy: req.user.id,
        cancellationReason: reason,
      },
      include: { employerProfile: true, workerProfile: true },
    });

    await notifyEmployerJobStatus(updatedJob, "cancelled", `Job cancelled: ${reason}`);
    if (updatedJob.workerProfile?.userId) {
      emitToUser(io, updatedJob.workerProfile.userId, "job:status-changed", {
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
    const job = memoryStore.getJobById(req.params.id);
    if (job) job.status = "cancelled";
    res.status(200).json({ status: "success", data: { job: formatJob(job) } });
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
      include: { employerProfile: true, workerProfile: true },
    });
    if (!job) return next(new AppError("Job not found", 404));

    if (
      req.user.role !== "admin" &&
      job.employerProfile?.userId &&
      job.employerProfile.userId !== req.user.id
    ) {
      return next(new AppError("Not authorized to delete this job", 403));
    }

    await prisma.job.delete({ where: { id: job.id } });

    if (job.workerProfile?.userId) {
      emitToUser(io, job.workerProfile.userId, "job:status-changed", {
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
            link: `/employer/track/${rawJob.id}`,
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
            link: `/worker/active-job/${rawJob.id}`,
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

    const job = await prisma.job.findUnique({ where: { id: req.params.id } });
    if (!job) return next(new AppError("Job not found", 404));
    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: { paymentStatus: "paid" },
      include: { employerProfile: true, workerProfile: { include: { primarySkill: true } } },
    });
    res.status(200).json({
      status: "success",
      message: `Payment acknowledged via ${method.toUpperCase()}`,
      data: {
        job: {
          ...formatJob(updatedJob),
          paymentMethod: method,
          paymentReference: paymentReference || null,
          paymentAcknowledged: true,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};
