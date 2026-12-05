import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { ApiError as AppError } from "../utils/ApiError.js";
import { io } from "../server.js";
import { emitToUser } from "../socket/socketHandlers.js";

const memReviews = [];

// @desc    Create a review for a completed job
// @route   POST /api/v1/reviews
// @access  Private (give2work only)
export const createReview = async (req, res, next) => {
  try {
    const { jobId, rating, comment, tags } = req.body;

    if (!getIsPostgresConnected()) {
      const job = jobId ? memoryStore.getJobById(jobId) : null;
      const workerId = job?.workerId || req.body.workerId;
      const numRating = Math.min(5, Math.max(1, Number(rating) || 5));

      const review = {
        id: `rev_${Date.now()}`,
        jobId,
        workerId,
        reviewerId: req.user.id,
        rating: numRating,
        comment: comment || "Great work!",
        tags: tags || [],
        createdAt: new Date(),
      };
      memReviews.unshift(review);

      if (job) {
        const wp =
          memoryStore.workerProfiles.get(job.workerUserId) ||
          memoryStore.workerProfiles.get(job.workerId);
        if (wp) {
          const workerReviews = memReviews.filter((r) => r.workerId === wp.id || r.workerId === wp.userId);
          const avg = workerReviews.reduce((acc, r) => acc + r.rating, 0) / Math.max(1, workerReviews.length);
          wp.avgRating = Number(avg.toFixed(1));
          memoryStore.saveToDisk();
          emitToUser(io, wp.userId, "review:received", {
            jobId,
            rating: numRating,
            message: `You received a ${numRating}★ rating from an employer!`,
          });
        }
      }

      return res.status(201).json({ status: "success", data: { review } });
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { employerProfile: true },
    });
    if (!job) return next(new AppError("Job not found", 404));
    if (job.status !== "completed") {
      return next(new AppError("Can only review completed jobs", 400));
    }
    if (job.employerProfile.userId !== req.user.id) {
      return next(new AppError("You are not authorized to review this job", 403));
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
        rating,
        comment,
        tags,
      },
    });

    const result = await prisma.review.aggregate({
      where: { workerId: job.workerId },
      _avg: { rating: true },
      _count: { rating: true },
    });
    await prisma.workerProfile.update({
      where: { id: job.workerId },
      data: { avgRating: result._avg.rating || 0 },
    });

    const workerProfile = await prisma.workerProfile.findUnique({ where: { id: job.workerId } });
    if (workerProfile) {
      emitToUser(io, workerProfile.userId, "review:received", {
        jobId,
        rating,
        message: "You received a new rating from an employer!",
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
      return res.status(200).json({
        status: "success",
        results: memReviews.length,
        data: { reviews: memReviews },
      });
    }

    const reviews = await prisma.review.findMany({
      where: { workerId },
      include: {
        reviewer: { select: { fullName: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      status: "success",
      results: reviews.length,
      data: { reviews },
    });
  } catch (error) {
    res.status(200).json({ status: "success", results: 0, data: { reviews: [] } });
  }
};
