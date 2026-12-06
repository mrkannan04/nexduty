import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

// ─────────────────────────────────────────
// GET NOTIFICATIONS (paginated)
// GET /api/v1/notifications?page=1&limit=20
// ─────────────────────────────────────────
export const getNotifications = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;

  if (!getIsPostgresConnected()) {
    const notifications = memoryStore.getNotifications(req.user.id);
    return res.status(200).json(
      new ApiResponse(200, {
        notifications,
        unreadCount: notifications.filter((n) => !n.isRead).length,
        pagination: { page: 1, limit: 20, total: notifications.length, pages: 1 },
      }, "Notifications fetched")
    );
  }

  try {
    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where: { userId: req.user.id } }),
      prisma.notification.count({ where: { userId: req.user.id, isRead: false } }),
    ]);

    res.status(200).json(
      new ApiResponse(200, {
        notifications,
        unreadCount,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      }, "Notifications fetched")
    );
  } catch (err) {
    const notifications = memoryStore.getNotifications(req.user.id);
    res.status(200).json(
      new ApiResponse(200, {
        notifications,
        unreadCount: 1,
        pagination: { page: 1, limit: 20, total: notifications.length, pages: 1 },
      }, "Notifications fetched")
    );
  }
});

// ─────────────────────────────────────────
// MARK SINGLE NOTIFICATION AS READ
// PATCH /api/v1/notifications/:id/read
// ─────────────────────────────────────────
export const markRead = asyncHandler(async (req, res) => {
  if (!getIsPostgresConnected()) {
    const list = memoryStore.getNotifications(req.user.id);
    const target = list.find((n) => n.id === req.params.id || n._id === req.params.id);
    if (!target) throw new ApiError(404, "Notification not found");
    target.isRead = true;
    memoryStore.saveToDisk();
    return res.status(200).json(new ApiResponse(200, { notification: target }, "Marked as read"));
  }

  const notification = await prisma.notification.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!notification) throw new ApiError(404, "Notification not found");

  const updated = await prisma.notification.update({
    where: { id: notification.id },
    data: { isRead: true },
  });

  res.status(200).json(new ApiResponse(200, { notification: updated }, "Marked as read"));
});

// ─────────────────────────────────────────
// MARK ALL NOTIFICATIONS AS READ
// PATCH /api/v1/notifications/read-all
// ─────────────────────────────────────────
export const markAllRead = asyncHandler(async (req, res) => {
  if (getIsPostgresConnected()) {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
  } else {
    const list = memoryStore.getNotifications(req.user.id);
    list.forEach((n) => { n.isRead = true; });
    memoryStore.saveToDisk();
  }
  res.status(200).json(new ApiResponse(200, {}, "All notifications marked as read"));
});

// ─────────────────────────────────────────
// DELETE NOTIFICATION
// DELETE /api/v1/notifications/:id
// ─────────────────────────────────────────
export const deleteNotification = asyncHandler(async (req, res) => {
  if (getIsPostgresConnected()) {
    await prisma.notification.deleteMany({
      where: { id: req.params.id, userId: req.user.id },
    });
  } else {
    const list = memoryStore.getNotifications(req.user.id);
    const filtered = list.filter((n) => n.id !== req.params.id && n._id !== req.params.id);
    memoryStore.notifications.set(req.user.id, filtered);
    memoryStore.saveToDisk();
  }
  res.status(200).json(new ApiResponse(200, {}, "Notification deleted"));
});

// ─────────────────────────────────────────
// DELETE ALL NOTIFICATIONS
// DELETE /api/v1/notifications
// ─────────────────────────────────────────
export const deleteAllNotifications = asyncHandler(async (req, res) => {
  if (getIsPostgresConnected()) {
    await prisma.notification.deleteMany({
      where: { userId: req.user.id },
    });
  } else {
    memoryStore.notifications.set(req.user.id, []);
    memoryStore.saveToDisk();
  }
  res.status(200).json(new ApiResponse(200, {}, "All notifications cleared"));
});

// Helper for other controllers
export const createNotification = async ({ userId, title, body, message, type, data, io }) => {
  const resolvedBody = body || message || title || "";
  let created = null;
  if (getIsPostgresConnected()) {
    try {
      created = await prisma.notification.create({
        data: {
          userId,
          title,
          body: resolvedBody,
          type: type || "system",
          data: data ? JSON.stringify(data) : null,
        },
      });
    } catch (e) {}
  }

  if (!created) {
    created = memoryStore.addNotification(userId, {
      title,
      body: resolvedBody,
      type: type || "system",
      data,
    });
  }

  if (io && userId) {
    io.to(`user:${userId}`).emit("notification:new", { notification: created });
  }
  return created;
};
