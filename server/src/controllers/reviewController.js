import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { ApiError as AppError } from "../utils/ApiError.js";
import { io } from "../server.js";
import { emitToUser } from "../socket/socketHandlers.js";
import { createNotification } from "./notificationController.js";

// @desc    Create a review for a completed job
// @route   POST /api/v1/reviews
// @access  Private (give2work only)
export const createReview = async (req, res, next) => {
  try {
    const { jobId, rating, comment, tags } = req.body;
    const cleanTags = Array.isArray(tags) ? tags : [];
    const numRating = Math.min(5, Math.max(1, Number(rating) || 5));

    if (!getIsPostgresConnected()) {
      const job = jobId ? memoryStore.getJobById(jobId) : null;
      if (!job && !req.body.workerId) {
        return next(new AppError("Job or worker ID is required", 400));
      }
      if (job && job.employerUserId && job.employerUserId !== req.user.id) {
        return next(new AppError("You are not authorized to review this job", 403));
      }
      if (jobId && memoryStore.reviews.some((r) => r.jobId === jobId)) {
        return next(new AppError("You have already reviewed this job", 400));
      }

      const wp =
        (job?.workerUserId && memoryStore.workerProfiles.get(job.workerUserId)) ||
        (job?.workerId && memoryStore.workerProfiles.get(job.workerId)) ||
        (req.body.workerId && memoryStore.workerProfiles.get(req.body.workerId));
      const workerProfileId = wp?.id || job?.workerId || req.body.workerId;
      const workerUserId = wp?.userId || job?.workerUserId || null;

      const empProfile = memoryStore.employerProfiles.get(req.user.id);
      const reviewerName = empProfile?.companyName || empProfile?.fullName || "Employer";

      const review = {
        id: `rev_${Date.now()}`,
        _id: `rev_${Date.now()}`,
        jobId: jobId || null,
        workerId: workerProfileId,
        workerUserId,
        reviewerId: req.user.id,
        reviewer: {
          id: req.user.id,
          phone: req.user.phone || "",
          employerProfile: {
            fullName: empProfile?.fullName || "",
            companyName: empProfile?.companyName || "",
          },
        },
        rating: numRating,
        comment: comment || "",
        tags: cleanTags,
        createdAt: new Date().toISOString(),
      };
      memoryStore.reviews.unshift(review);

      if (wp) {
        const workerReviews = memoryStore.reviews.filter(
          (r) => r.workerId === wp.id || (wp.userId && r.workerUserId === wp.userId)
        );
        const avg = workerReviews.reduce((acc, r) => acc + r.rating, 0) / Math.max(1, workerReviews.length);
        wp.avgRating = Number(avg.toFixed(1));
        wp.xpPoints = (wp.xpPoints || 0) + numRating * 5;
      }
      memoryStore.saveToDisk();

      if (workerUserId) {
        const msg = `${reviewerName} rated you ${numRating}★${comment ? `: "${String(comment).slice(0, 60)}"` : "!"}`;
        await createNotification({
          userId: workerUserId,
          type: "review_received",
          title: `New ${numRating}★ Employer Rating`,
          message: msg,
          link: "/worker/profile",
        });
        emitToUser(io, workerUserId, "review:received", {
          jobId,
          rating: numRating,
          avgRating: wp?.avgRating || numRating,
          review,
          message: msg,
        });
      }

      return res.status(201).json({ status: "success", data: { review } });
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { employer: true },
    });
    if (!job) return next(new AppError("Job not found", 404));
    if (job.status !== "completed") {
      return next(new AppError("Can only review completed jobs", 400));
    }
    if (job.employer?.userId !== req.user.id) {
      return next(new AppError("You are not authorized to review this job", 403));
    }
    if (!job.workerId) {
      return next(new AppError("No worker assigned to this job", 400));
    }

    const existingReview = await prisma.review.findFirst({ where: { jobId } });
    if (existingReview) {
      return next(new AppError("You have already reviewed this job", 400));
    }

    const review = await prisma.review.create({
      data: {
        jobId,
        reviewerId: req.user.id,
        workerId: job.workerId,
        rating: numRating,
        comment: comment || null,
        tags: cleanTags,
      },
      include: {
        reviewer: {
          select: {
            id: true,
            phone: true,
            employerProfile: { select: { fullName: true, companyName: true } },
          },
        },
      },
    });

    const result = await prisma.review.aggregate({
      where: { workerId: job.workerId },
      _avg: { rating: true },
      _count: { rating: true },
    });
    const newAvg = Number((result._avg.rating || numRating).toFixed(1));

    const workerProfile = await prisma.workerProfile.update({
      where: { id: job.workerId },
      data: {
        avgRating: newAvg,
        xpPoints: { increment: numRating * 5 },
      },
    });

    if (workerProfile?.userId) {
      const reviewerName =
        review.reviewer?.employerProfile?.companyName ||
        review.reviewer?.employerProfile?.fullName ||
        "Employer";
      const msg = `${reviewerName} rated you ${numRating}★${comment ? `: "${String(comment).slice(0, 60)}"` : "!"}`;
      await createNotification({
        userId: workerProfile.userId,
        type: "review_received",
        title: `New ${numRating}★ Employer Rating`,
        message: msg,
        link: "/worker/profile",
      });
      emitToUser(io, workerProfile.userId, "review:received", {
        jobId,
        rating: numRating,
        avgRating: newAvg,
        review,
        message: msg,
      });
    }

    res.status(201).json({
      status: "success",
      data: { review },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all reviews for a worker
// @route   GET /api/v1/reviews/worker/:workerId
// @access  Public
export const getWorkerReviews = async (req, res, next) => {
  try {
    const { workerId } = req.params;

    if (!getIsPostgresConnected()) {
      const wp =
        memoryStore.workerProfiles.get(workerId) ||
        Array.from(memoryStore.workerProfiles.values()).find(
          (w) => w.id === workerId || w.userId === workerId
        );
      const targetIds = new Set([workerId, wp?.id, wp?.userId].filter(Boolean));
      const matched = memoryStore.reviews.filter(
        (r) => targetIds.has(r.workerId) || targetIds.has(r.workerUserId)
      );
      return res.status(200).json({
        status: "success",
        results: matched.length,
        data: { reviews: matched },
      });
    }

    // Resolve WorkerProfile ID cleanly even if caller passed userId
    const wp = await prisma.workerProfile.findFirst({
      where: { OR: [{ id: workerId }, { userId: workerId }] },
      select: { id: true },
    });
    const targetWorkerProfileId = wp?.id || workerId;

    const reviews = await prisma.review.findMany({
      where: { workerId: targetWorkerProfileId },
      include: {
        reviewer: {
          select: {
            id: true,
            phone: true,
            employerProfile: { select: { fullName: true, companyName: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      status: "success",
      results: reviews.length,
      data: { reviews },
    });
  } catch (error) {
    console.warn("⚠️ getWorkerReviews error:", error.message);
    res.status(200).json({ status: "success", results: 0, data: { reviews: [] } });
  }
};
