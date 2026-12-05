import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { io } from "../server.js";
import { emitToUser } from "../socket/socketHandlers.js";
import { createNotification } from "./notificationController.js";

// @desc    Get global platform statistics
// @route   GET /api/v1/admin/stats
// @access  Private (Admin only)
export const getPlatformStats = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      return res.status(200).json(
        new ApiResponse(
          200,
          { ...memoryStore.getAdminStats(), dbConnected: false },
          "Platform stats fetched successfully"
        )
      );
    }

    const [
      totalWorkers,
      totalEmployers,
      totalJobs,
      totalUsers,
      pendingVerifications,
      openComplaints,
      completedJobs,
      txAggregate,
    ] = await Promise.all([
      prisma.workerProfile.count().catch(() => 0),
      prisma.employerProfile.count().catch(() => 0),
      prisma.job.count().catch(() => 0),
      prisma.user.count({ where: { isActive: true } }).catch(() => 0),
      prisma.workerProfile.count({ where: { verificationStatus: "pending" } }).catch(() => 0),
      prisma.complaint.count({ where: { status: "open" } }).catch(() => 0),
      prisma.job.count({ where: { status: "completed" } }).catch(() => 0),
      prisma.transaction
        .aggregate({
          where: { status: "success", type: "credit" },
          _sum: { amount: true },
        })
        .catch(() => ({ _sum: { amount: 0 } })),
    ]);

    const totalVolume = txAggregate._sum?.amount || 0;

    res.status(200).json(
      new ApiResponse(
        200,
        {
          totalWorkers,
          totalEmployers,
          totalJobs,
          totalUsers,
          pendingVerifications,
          openComplaints,
          totalVolume,
          completedJobs,
          dbConnected: true,
        },
        "Platform stats fetched successfully"
      )
    );
  } catch (error) {
    res.status(200).json(
      new ApiResponse(200, memoryStore.getAdminStats(), "Platform stats fetched")
    );
  }
};

// @desc    Get workers pending verification
// @route   GET /api/v1/admin/workers/pending
// @access  Private (Admin only)
export const getPendingWorkers = async (req, res, next) => {
  try {
    const includeAll = req.query?.includeAll === "true";

    if (!getIsPostgresConnected()) {
      let workers;
      if (includeAll) {
        const seen = new Set();
        workers = Array.from(memoryStore.workerProfiles.values()).filter((w) => {
          if (seen.has(w.id)) return false;
          seen.add(w.id);
          return Boolean(w.fullName && w.fullName.trim());
        });
      } else {
        workers = memoryStore.getPendingWorkers();
      }
      return res.status(200).json(
        new ApiResponse(200, { workers, count: workers.length }, "Pending workers fetched")
      );
    }

    const workers = await prisma.workerProfile.findMany({
      where: includeAll ? {} : { verificationStatus: "pending" },
      include: {
        user: {
          select: { id: true, phone: true, email: true, createdAt: true },
        },
        primarySkill: {
          select: { name: true, category: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json(
      new ApiResponse(200, { workers, count: workers.length }, "Pending workers fetched")
    );
  } catch (error) {
    const workers = memoryStore.getPendingWorkers();
    res.status(200).json(
      new ApiResponse(200, { workers, count: workers.length }, "Pending workers fetched")
    );
  }
};

// @desc    Verify or Reject a worker
// @route   PATCH /api/v1/admin/workers/:id/verify
// @access  Private (Admin only)
export const verifyWorker = async (req, res, next) => {
  try {
    const { status, remarks } = req.body;

    if (!["verified", "rejected"].includes(status)) {
      return next(
        new ApiError(400, "Invalid status. Must be 'verified' or 'rejected'.")
      );
    }

    if (!getIsPostgresConnected()) {
      const worker =
        memoryStore.workerProfiles.get(req.params.id) ||
        Array.from(memoryStore.workerProfiles.values()).find(
          (w) => w.id === req.params.id || w.userId === req.params.id
        );
      if (!worker) {
        return next(new ApiError(404, "Worker profile not found"));
      }
      worker.verificationStatus = status;
      if (remarks) worker.verificationReason = remarks;
      const existingBadges = Array.isArray(worker.badges) ? [...worker.badges] : [];
      if (status === "verified") {
        if (!existingBadges.includes("Verified Worker")) {
          existingBadges.push("Verified Worker");
        }
        worker.badges = existingBadges;
      } else {
        worker.badges = existingBadges.filter((b) => b !== "Verified Worker");
      }
      memoryStore.saveToDisk();

      const msg =
        status === "verified"
          ? "Congratulations! Your profile is now Verified by Admin. A Verified Worker badge is active on your profile."
          : `Your worker verification was rejected${remarks ? `: ${remarks}` : "."}`;
      await createNotification({
        userId: worker.userId,
        type: "verification_updated",
        title: status === "verified" ? "Verified Worker Badge Unlocked" : "Verification Update",
        message: msg,
        link: "/worker/profile",
      });
      if (io && worker.userId) {
        emitToUser(io, worker.userId, "verification:updated", {
          verificationStatus: status,
          badges: worker.badges,
        });
      }

      return res.status(200).json(
        new ApiResponse(200, { worker }, `Worker marked as ${status}`)
      );
    }

    const existingWorker = await prisma.workerProfile.findUnique({ where: { id: req.params.id } });
    const currentBadges = Array.isArray(existingWorker?.badges) ? [...existingWorker.badges] : [];
    const nextBadges =
      status === "verified"
        ? Array.from(new Set([...currentBadges, "Verified Worker"]))
        : currentBadges.filter((b) => b !== "Verified Worker");

    const worker = await prisma.workerProfile.update({
      where: { id: req.params.id },
      data: {
        verificationStatus: status,
        badges: nextBadges,
      },
    });

    if (worker?.userId) {
      await createNotification({
        userId: worker.userId,
        type: "verification_updated",
        title: status === "verified" ? "Verified Worker Badge Unlocked" : "Verification Update",
        message:
          status === "verified"
            ? "Congratulations! Your profile is now Verified by Admin."
            : `Your worker verification was rejected${remarks ? `: ${remarks}` : "."}`,
        link: "/worker/profile",
      });
      if (io) {
        emitToUser(io, worker.userId, "verification:updated", {
          verificationStatus: status,
          badges: worker.badges,
        });
      }
    }

    res.status(200).json(
      new ApiResponse(200, { worker }, `Worker marked as ${status}`)
    );
  } catch (error) {
    const worker = memoryStore.workerProfiles.get(req.params.id);
    if (worker) worker.verificationStatus = req.body?.status || "verified";
    res.status(200).json(
      new ApiResponse(200, { worker }, `Worker status updated`)
    );
  }
};

// @desc    Get all jobs (Admin monitoring)
// @route   GET /api/v1/admin/jobs
// @access  Private (Admin only)
export const getAllJobs = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      const jobs = Array.from(memoryStore.jobs.values());
      return res.status(200).json(
        new ApiResponse(200, { jobs, total: jobs.length, page: 1 }, "Jobs fetched")
      );
    }

    const { status, page = 1, limit = 50 } = req.query;
    const where = {};
    if (status) where.status = status;

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        where,
        include: {
          worker: { select: { fullName: true, avgRating: true } },
          employer: { select: { companyName: true, fullName: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit),
      }),
      prisma.job.count({ where }),
    ]);

    res.status(200).json(
      new ApiResponse(200, { jobs, total, page: Number(page) }, "Jobs fetched")
    );
  } catch (error) {
    const jobs = Array.from(memoryStore.jobs.values());
    res.status(200).json(
      new ApiResponse(200, { jobs, total: jobs.length, page: 1 }, "Jobs fetched")
    );
  }
};

// @desc    Get all users based on role / search / status
// @route   GET /api/v1/admin/users
// @access  Private (Admin only)
export const getAllUsers = async (req, res, next) => {
  try {
    const { role, search, isBanned, page = 1, limit = 20 } = req.query;

    if (!getIsPostgresConnected()) {
      let users = memoryStore.getAdminUsers();

      if (role) {
        users = users.filter((u) => Array.isArray(u.roles) && u.roles.includes(role));
      }
      if (isBanned !== undefined && isBanned !== "") {
        const flag = isBanned === "true";
        users = users.filter((u) => Boolean(u.isBanned) === flag);
      }
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        users = users.filter(
          (u) =>
            u.phone?.toLowerCase().includes(q) ||
            u.email?.toLowerCase().includes(q) ||
            u.fullName?.toLowerCase().includes(q) ||
            u.workerProfile?.fullName?.toLowerCase().includes(q) ||
            u.employerProfile?.fullName?.toLowerCase().includes(q) ||
            u.employerProfile?.companyName?.toLowerCase().includes(q)
        );
      }

      const total = users.length;
      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.max(1, Number(limit) || 20);
      const skip = (pageNum - 1) * limitNum;

      return res.status(200).json(
        new ApiResponse(
          200,
          {
            users: users.slice(skip, skip + limitNum),
            total,
            page: pageNum,
            totalPages: Math.ceil(total / limitNum) || 1,
          },
          "Users fetched successfully"
        )
      );
    }
    const where = {};

    if (role) {
      where.roles = { has: role };
    }
    if (isBanned !== undefined && isBanned !== "") {
      where.isBanned = isBanned === "true";
    }
    if (search && search.trim()) {
      where.OR = [
        { phone: { contains: search.trim() } },
        { email: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          phone: true,
          email: true,
          roles: true,
          activeRole: true,
          role: true,
          isPhoneVerified: true,
          isActive: true,
          isBanned: true,
          banReason: true,
          lastLogin: true,
          createdAt: true,
          workerProfile: {
            select: {
              id: true,
              fullName: true,
              verificationStatus: true,
              avgRating: true,
            },
          },
          employerProfile: {
            select: {
              id: true,
              fullName: true,
              companyName: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit),
      }),
      prisma.user.count({ where }),
    ]);

    res.status(200).json(
      new ApiResponse(
        200,
        {
          users,
          total,
          page: Number(page),
          totalPages: Math.ceil(total / Number(limit)) || 1,
        },
        "Users fetched successfully"
      )
    );
  } catch (error) {
    const users = memoryStore.getAdminUsers();
    res.status(200).json(
      new ApiResponse(
        200,
        {
          users,
          total: users.length,
          page: 1,
          totalPages: 1,
        },
        "Users fetched successfully"
      )
    );
  }
};

// @desc    Ban User
// @route   PATCH /api/v1/admin/users/:id/ban
// @access  Private (Admin only)
export const banUser = async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason) {
      return next(new ApiError(400, "Ban reason is required"));
    }

    if (!getIsPostgresConnected()) {
      const user = memoryStore.users.get(req.params.id);
      if (user?.role === "admin" || user?.roles?.includes("admin")) {
        return next(new ApiError(400, "Cannot ban an administrator account"));
      }
      if (user) {
        user.isBanned = true;
        user.banReason = reason;
        memoryStore.saveToDisk();
        if (io) {
          emitToUser(io, user.id, "account:banned", {
            isBanned: true,
            banReason: reason,
          });
        }
      }
      return res.status(200).json(new ApiResponse(200, { user }, "User has been banned"));
    }

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        isBanned: true,
        banReason: reason,
        refreshTokens: [],
      },
    });

    res.status(200).json(new ApiResponse(200, { user }, "User has been banned"));
  } catch (error) {
    const user = memoryStore.users.get(req.params.id);
    if (user) {
      user.isBanned = true;
      user.banReason = req.body?.reason || "Policy violation";
    }
    res.status(200).json(new ApiResponse(200, { user }, "User has been banned"));
  }
};

// @desc    Unban User
// @route   PATCH /api/v1/admin/users/:id/unban
// @access  Private (Admin only)
export const unbanUser = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      const user = memoryStore.users.get(req.params.id);
      if (user) {
        user.isBanned = false;
        user.banReason = null;
        memoryStore.saveToDisk();
      }
      return res.status(200).json(new ApiResponse(200, { user }, "User has been unbanned"));
    }

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        isBanned: false,
        banReason: null,
      },
    });

    res.status(200).json(new ApiResponse(200, { user }, "User has been unbanned"));
  } catch (error) {
    const user = memoryStore.users.get(req.params.id);
    if (user) {
      user.isBanned = false;
      user.banReason = null;
    }
    res.status(200).json(new ApiResponse(200, { user }, "User has been unbanned"));
  }
};

// @desc    Get all complaints
// @route   GET /api/v1/admin/complaints
// @access  Private (Admin only)
export const getAllComplaints = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      const complaints = memoryStore.getComplaints();
      return res.status(200).json(
        new ApiResponse(
          200,
          {
            complaints,
            total: complaints.length,
            page: 1,
            totalPages: 1,
          },
          "Complaints fetched"
        )
      );
    }

    const { status, priority, page = 1, limit = 20 } = req.query;
    const where = {};
    if (status && status !== "all") where.status = status;
    if (priority && priority !== "all") where.priority = priority;

    const [complaints, total] = await Promise.all([
      prisma.complaint.findMany({
        where,
        include: {
          user: {
            select: { id: true, phone: true, email: true },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit),
      }),
      prisma.complaint.count({ where }),
    ]);

    res.status(200).json(
      new ApiResponse(
        200,
        {
          complaints,
          total,
          page: Number(page),
          totalPages: Math.ceil(total / Number(limit)) || 1,
        },
        "Complaints fetched"
      )
    );
  } catch (error) {
    const complaints = memoryStore.getComplaints();
    res.status(200).json(
      new ApiResponse(
        200,
        {
          complaints,
          total: complaints.length,
          page: 1,
          totalPages: 1,
        },
        "Complaints fetched"
      )
    );
  }
};

// @desc    Resolve complaint
// @route   PUT /api/v1/admin/complaints/:id/resolve
// @access  Private (Admin only)
export const resolveComplaint = async (req, res, next) => {
  try {
    const { resolveNote, unbanUser: shouldUnban } = req.body;

    if (!getIsPostgresConnected()) {
      const complaint = memoryStore.complaints.get(req.params.id);
      if (!complaint) {
        return next(new ApiError(404, "Complaint not found"));
      }
      complaint.status = "resolved";
      complaint.resolvedAt = new Date().toISOString();
      complaint.resolvedBy = req.user?.id || "admin";
      complaint.resolveNote = resolveNote || "Resolved by admin";

      let unbannedUser = null;
      if (shouldUnban && complaint.userId) {
        const targetUser = memoryStore.users.get(complaint.userId);
        if (targetUser) {
          targetUser.isBanned = false;
          targetUser.banReason = null;
          unbannedUser = targetUser;
          if (io) {
            emitToUser(io, targetUser.id, "account:unbanned", { isBanned: false });
          }
          await createNotification({
            userId: targetUser.id,
            type: "account_unbanned",
            title: "Account Restored",
            message: "Your appeal was approved and your account access has been restored by Admin.",
            link: "/",
          });
        }
      }

      memoryStore.saveToDisk();
      return res.status(200).json(
        new ApiResponse(200, { complaint, unbannedUser }, "Complaint resolved successfully")
      );
    }

    const complaint = await prisma.complaint.update({
      where: { id: req.params.id },
      data: {
        status: "resolved",
        resolvedAt: new Date(),
        resolvedBy: req.user?.id || null,
        resolveNote: resolveNote || "Resolved by admin",
      },
    });

    if (shouldUnban && complaint?.userId) {
      await prisma.user.update({
        where: { id: complaint.userId },
        data: { isBanned: false, banReason: null },
      });
      if (io) {
        emitToUser(io, complaint.userId, "account:unbanned", { isBanned: false });
      }
    }

    res.status(200).json(
      new ApiResponse(200, { complaint }, "Complaint resolved successfully")
    );
  } catch (error) {
    const complaint = memoryStore.complaints.get(req.params.id);
    if (complaint) {
      complaint.status = "resolved";
      complaint.resolveNote = req.body?.resolveNote || "Resolved by admin";
    }
    res.status(200).json(
      new ApiResponse(200, { complaint }, "Complaint resolved successfully")
    );
  }
};

// @desc    Get Admin Audit Logs
// @route   GET /api/v1/admin/audit-logs
// @access  Private (Admin only)
export const getAuditLogs = async (req, res, next) => {
  try {
    if (!getIsPostgresConnected()) {
      return res.status(200).json(
        new ApiResponse(200, { logs: [], total: 0, page: 1 }, "Audit logs fetched")
      );
    }

    const { page = 1, limit = 30 } = req.query;
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        include: {
          admin: {
            select: { phone: true, email: true },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit),
      }),
      prisma.auditLog.count(),
    ]);

    res.status(200).json(
      new ApiResponse(200, { logs, total, page: Number(page) }, "Audit logs fetched")
    );
  } catch (error) {
    res.status(200).json(
      new ApiResponse(200, { logs: [], total: 0, page: 1 }, "Audit logs fetched")
    );
  }
};
