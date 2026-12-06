import { prisma, getIsPostgresConnected } from "../config/db.js";
import { memoryStore } from "../utils/memoryStore.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { io } from "../server.js";
import { emitToUser } from "../socket/socketHandlers.js";
import { createNotification } from "./notificationController.js";

const memConversations = new Map();
const memMessages = new Map();

const resolveMemUserSummary = (userId) => {
  const user = memoryStore.users.get(userId);
  const wp = memoryStore.workerProfiles.get(userId);
  const ep = memoryStore.employerProfiles.get(userId);
  const fullName =
    wp?.fullName?.trim() ||
    ep?.companyName?.trim() ||
    ep?.fullName?.trim() ||
    user?.fullName?.trim() ||
    "";
  const activeRole = user?.activeRole || user?.role || (wp?.fullName ? "ready2work" : "give2work");
  return {
    id: userId,
    _id: userId,
    userId,
    phone: user?.phone || "",
    activeRole,
    fullName,
    companyName: ep?.companyName || "",
    photoUrl: wp?.photoUrl || "",
    primarySkill: wp?.primarySkill?.name || "",
  };
};

// ─────────────────────────────────────────
// GET OR CREATE CONVERSATION
// POST /api/v1/chat/conversations
// ─────────────────────────────────────────
export const getOrCreateConversation = asyncHandler(async (req, res) => {
  const { participantId, jobId } = req.body;
  if (!participantId) throw new ApiError(400, "participantId is required");
  const myId = req.user.id;

  if (!getIsPostgresConnected()) {
    const existing = Array.from(memConversations.values()).find(
      (c) =>
        c.participantIds.includes(myId) && c.participantIds.includes(participantId)
    );
    if (existing) {
      existing.participants = existing.participantIds.map(resolveMemUserSummary);
      return res.status(200).json(new ApiResponse(200, { conversation: existing }, "Conversation ready"));
    }
    const id = `conv_${Date.now()}`;
    const conv = {
      id,
      _id: id,
      jobId: jobId || null,
      isActive: true,
      participantIds: [myId, participantId],
      participants: [resolveMemUserSummary(myId), resolveMemUserSummary(participantId)],
      lastMessage: "",
      lastMessageAt: new Date(),
    };
    memConversations.set(id, conv);
    memMessages.set(id, []);
    return res.status(200).json(new ApiResponse(200, { conversation: conv }, "Conversation ready"));
  }

  const existingParticipant = await prisma.conversationParticipant.findFirst({
    where: {
      userId: myId,
      conversation: {
        ...(jobId ? { jobId } : {}),
        participants: { some: { userId: participantId } },
      },
    },
    include: {
      conversation: {
        include: {
          participants: { include: { user: { select: { phone: true, activeRole: true } } } },
        },
      },
    },
  });

  let conversation;
  if (existingParticipant) {
    conversation = existingParticipant.conversation;
  } else {
    conversation = await prisma.conversation.create({
      data: {
        jobId: jobId || null,
        isActive: true,
        participants: { create: [{ userId: myId }, { userId: participantId }] },
      },
      include: {
        participants: { include: { user: { select: { phone: true, activeRole: true } } } },
      },
    });
  }

  res.status(200).json(
    new ApiResponse(200, { conversation: { ...conversation, _id: conversation.id } }, "Conversation ready")
  );
});

// ─────────────────────────────────────────
// GET ALL CONVERSATIONS FOR CURRENT USER
// GET /api/v1/chat/conversations
// ─────────────────────────────────────────
export const getConversations = asyncHandler(async (req, res) => {
  if (!getIsPostgresConnected()) {
    const convs = Array.from(memConversations.values())
      .filter((c) => c.participantIds.includes(req.user.id))
      .map((c) => {
        const msgs = memMessages.get(c.id) || [];
        const unreadCount = msgs.filter((m) => m.receiverId === req.user.id && !m.isRead).length;
        return {
          ...c,
          participants: c.participantIds.map(resolveMemUserSummary),
          unreadCount,
        };
      })
      .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
    return res.status(200).json(
      new ApiResponse(200, { conversations: convs }, "Conversations fetched")
    );
  }

  const participantRecords = await prisma.conversationParticipant.findMany({
    where: { userId: req.user.id },
    include: {
      conversation: {
        where: { isActive: true },
        include: {
          participants: { include: { user: { select: { phone: true, activeRole: true } } } },
        },
      },
    },
    orderBy: { conversation: { lastMessageAt: "desc" } },
  });

  const conversationsWithUnread = await Promise.all(
    participantRecords
      .filter((pr) => pr.conversation)
      .map(async (pr) => {
        const conv = pr.conversation;
        const unread = await prisma.message.count({
          where: {
            conversationId: conv.id,
            receiverId: req.user.id,
            isRead: false,
            isDeleted: false,
          },
        });
        return { ...conv, _id: conv.id, unreadCount: unread };
      })
  );

  res.status(200).json(
    new ApiResponse(200, { conversations: conversationsWithUnread }, "Conversations fetched")
  );
});

// ─────────────────────────────────────────
// GET MESSAGES IN A CONVERSATION (paginated)
// GET /api/v1/chat/conversations/:conversationId/messages
// ─────────────────────────────────────────
export const getMessages = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 30;
  const skip = (page - 1) * limit;

  if (!getIsPostgresConnected()) {
    const conv = memConversations.get(conversationId);
    if (!conv || !conv.participantIds?.includes(req.user.id)) {
      throw new ApiError(403, "You are not part of this conversation");
    }
    const msgs = memMessages.get(conversationId) || [];
    msgs.forEach((m) => {
      if (m.receiverId === req.user.id && !m.isRead) {
        m.isRead = true;
        m.readAt = new Date();
      }
    });
    return res.status(200).json(
      new ApiResponse(200, {
        messages: msgs,
        pagination: { page: 1, limit, total: msgs.length, pages: 1 },
      }, "Messages fetched")
    );
  }

  const participant = await prisma.conversationParticipant.findFirst({
    where: { conversationId, userId: req.user.id },
  });
  if (!participant) throw new ApiError(403, "You are not part of this conversation");

  const [messages, total] = await Promise.all([
    prisma.message.findMany({
      where: { conversationId, isDeleted: false },
      include: { sender: { select: { phone: true } } },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.message.count({ where: { conversationId, isDeleted: false } }),
  ]);

  await prisma.message.updateMany({
    where: { conversationId, receiverId: req.user.id, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });

  res.status(200).json(
    new ApiResponse(200, {
      messages: messages.reverse(),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    }, "Messages fetched")
  );
});

// ─────────────────────────────────────────
// SEND A MESSAGE
// POST /api/v1/chat/conversations/:conversationId/messages
// ─────────────────────────────────────────
export const sendMessage = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const { content, type = "text", fileUrl } = req.body;

  if (!content && !fileUrl) throw new ApiError(400, "Message content or file is required");

  if (!getIsPostgresConnected()) {
    const conv = memConversations.get(conversationId);
    if (!conv || !conv.participantIds?.includes(req.user.id)) {
      throw new ApiError(403, "You are not part of this conversation");
    }
    const recipientId = conv?.participantIds?.find((id) => id !== req.user.id);
    const senderInfo = resolveMemUserSummary(req.user.id);
    const senderLabel =
      senderInfo.fullName ||
      senderInfo.companyName ||
      (senderInfo.activeRole === "ready2work" ? "Worker" : "Employer");

    const msg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      _id: `msg_${Date.now()}`,
      conversationId,
      senderId: req.user.id,
      receiverId: recipientId,
      type,
      content,
      fileUrl,
      isRead: false,
      sender: { id: req.user.id, phone: req.user.phone, fullName: senderLabel, activeRole: senderInfo.activeRole },
      createdAt: new Date(),
    };
    const list = memMessages.get(conversationId) || [];
    list.push(msg);
    memMessages.set(conversationId, list);
    if (conv) {
      conv.lastMessage = content || `[${type}]`;
      conv.lastMessageAt = new Date();
    }
    if (recipientId) {
      emitToUser(io, recipientId, "chat:new-message", {
        conversationId,
        message: msg,
        senderName: senderLabel,
        senderRole: senderInfo.activeRole,
      });
      await createNotification({
        userId: recipientId,
        title: `💬 New message from ${senderLabel}`,
        body: content ? (content.length > 90 ? `${content.slice(0, 87)}...` : content) : "Sent an attachment",
        type: "message",
        data: { conversationId, senderId: req.user.id, jobId: conv?.jobId || null },
        io,
      });
    }
    return res.status(201).json(new ApiResponse(201, { message: msg }, "Message sent"));
  }

  const participant = await prisma.conversationParticipant.findFirst({
    where: { conversationId, userId: req.user.id },
  });
  if (!participant) throw new ApiError(403, "You are not part of this conversation");

  const otherParticipant = await prisma.conversationParticipant.findFirst({
    where: { conversationId, userId: { not: req.user.id } },
  });
  const recipientId = otherParticipant?.userId;

  const message = await prisma.message.create({
    data: {
      conversationId,
      senderId: req.user.id,
      receiverId: recipientId,
      type,
      content,
      fileUrl,
    },
    include: { sender: { select: { phone: true } } },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { lastMessage: content || `[${type}]`, lastMessageAt: new Date() },
  });

  if (recipientId) {
    const senderLabel = req.user.fullName || (req.user.role === "ready2work" ? "Worker" : "Employer");
    emitToUser(io, recipientId, "chat:new-message", {
      conversationId,
      message,
      senderName: senderLabel,
      senderRole: req.user.role,
    });
    await createNotification({
      userId: recipientId,
      title: `💬 New message from ${senderLabel}`,
      body: content ? (content.length > 90 ? `${content.slice(0, 87)}...` : content) : "Sent an attachment",
      type: "message",
      data: { conversationId, senderId: req.user.id },
      io,
    }).catch(() => {});
  }

  res.status(201).json(new ApiResponse(201, { message }, "Message sent"));
});

// ─────────────────────────────────────────
// NEXDUTY AI ASSISTANT (Context-aware for Worker & Employer)
// POST /api/v1/chat/ai
// ─────────────────────────────────────────
export const askNexAi = asyncHandler(async (req, res) => {
  const { message = "", prompt = "", role } = req.body || {};
  const text = String(message || prompt).trim().toLowerCase();
  const activeRole = role || req.user.activeRole || req.user.role || "ready2work";
  const isWorker = activeRole === "ready2work";

  // Pull live context for accurate responses (Postgres when connected, memoryStore fallback)
  let wallet = { balance: 0, totalEarned: 0 };
  let myJobs = [];
  if (getIsPostgresConnected()) {
    try {
      const dbWallet = await prisma.wallet.findUnique({ where: { userId: req.user.id } });
      if (dbWallet) wallet = dbWallet;
      if (isWorker) {
        const wp = await prisma.workerProfile.findUnique({ where: { userId: req.user.id } });
        if (wp) {
          myJobs = await prisma.job.findMany({
            where: { workerId: wp.id },
            include: { employer: true, worker: true },
            orderBy: { createdAt: "desc" },
            take: 25,
          });
        }
      } else {
        const ep = await prisma.employerProfile.findUnique({ where: { userId: req.user.id } });
        if (ep) {
          myJobs = await prisma.job.findMany({
            where: { employerId: ep.id },
            include: { employer: true, worker: true },
            orderBy: { createdAt: "desc" },
            take: 25,
          });
        }
      }
    } catch {
      wallet = memoryStore.getWallet(req.user.id, activeRole).wallet;
      myJobs = memoryStore.getJobs(req.user.id, activeRole);
    }
  } else {
    wallet = memoryStore.getWallet(req.user.id, activeRole).wallet;
    myJobs = memoryStore.getJobs(req.user.id, activeRole);
  }
  const activeJobs = myJobs.filter((j) => ["pending", "accepted", "started"].includes(j.status));
  const completedCount = myJobs.filter((j) => j.status === "completed").length;

  let reply = "";
  let suggestions = [];

  if (!text || /\b(hi|hello|hey|help|start)\b/.test(text)) {
    reply = isWorker
      ? `Hi! I'm NexAI for Workers. You currently have ₹${wallet?.balance || 0} in your wallet, ${activeJobs.length} active job(s), and ${completedCount} completed job(s). Ask me about payouts, live GPS tracking, PIN check-in, or drafting a quick message to your employer.`
      : `Hi! I'm NexAI for Employers. You have ${activeJobs.length} active booking(s), ${completedCount} completed job(s), and ₹${wallet?.balance || 0} in escrow wallet. Ask me about finding nearby workers, tracking live GPS, Start PINs, or messaging your worker.`;
  } else if (/\b(wallet|balance|earning|withdraw|payout|pay|money|upi)\b/.test(text)) {
    reply = isWorker
      ? `Your current Wallet Balance is ₹${wallet?.balance || 0} (Total Earned: ₹${wallet?.totalEarned || 0}). When you tap "Complete Work & Claim Payout" on an active job, 95% of the agreed rate is credited automatically. Open My Earnings → Withdraw to transfer via UPI anytime.`
      : `Your current Employer Wallet balance is ₹${wallet?.balance || 0}. When booking a worker, the agreed budget is held safely and 95% is released to the worker upon completion (5% platform fee). You can top up anytime from Wallet.`;
    suggestions = isWorker
      ? ["Show my active jobs", "Draft arrival message to employer"]
      : ["How to track my hired worker?", "How does Start PIN work?"];
  } else if (/\b(gps|location|map|track|tracking|where|nearby|distance)\b/.test(text)) {
    if (activeJobs.length > 0) {
      const latest = activeJobs[0];
      reply = isWorker
        ? `Live GPS automatically broadcasts to the employer (${latest.employerProfile?.fullName || "Employer"}) while your active job (${latest.jobId}, status: ${latest.status}) is open on Active Job & Live Route. Keep browser location permission allowed and tap "Directions" for Google Maps turn-by-turn routing.`
        : `Open Work Tickets → "Track Live" on ${latest.jobId} (${latest.workerProfile?.fullName || "Worker"}, status: ${latest.status}) to watch both your work-site pin and the worker's real-time GPS route + ETA. Tap "Fit Both Locations" if zoomed in.`;
    } else {
      reply = isWorker
        ? "Your live GPS syncs automatically on login (check the green GPS pill in the top header) so nearby employers can discover you on Find Workers & Map View."
        : "Go to Find Workers to auto-detect your GPS and view verified workers sorted by distance in List or Map View.";
    }
  } else if (/\b(pin|otp|start|complete|finish|job|ticket|status)\b/.test(text)) {
    if (activeJobs.length > 0) {
      const latest = activeJobs[0];
      reply = isWorker
        ? `Active Ticket ${latest.jobId} ("${latest.title}") is currently ${latest.status.toUpperCase()}. Steps: 1) Accept booking -> 2) Arrive & tap "Start Work" (ask employer for PIN if needed) -> 3) Tap "Complete Work & Claim Payout".`
        : `Active Ticket ${latest.jobId} ("${latest.title}") is currently ${latest.status.toUpperCase()}. Your 4-digit Start Work Handshake PIN is ${latest.startOtp || "visible on Track Live"}. Share it when the worker arrives!`;
    } else {
      reply = isWorker
        ? "You have no active pending/started jobs right now. Keep the dashboard open to receive instant Rapido/Zomato-style booking alerts with sound!"
        : "You have no active work tickets right now. Head to Find Workers to book an available worker near you.";
    }
  } else if (/\b(draft|message|write|reply|send|chat|text)\b/.test(text)) {
    reply = isWorker
      ? `Here are ready messages you can send to your employer:\n• "Hi, I have accepted your booking and I am on my way to your location now."\n• "I have arrived at your work site. Please share the 4-digit Start PIN."\n• "Work is completed cleanly. Please review and rate!"`
      : `Here are ready messages you can send to your worker:\n• "Hi! We booked you via NexDuty — please accept and share ETA."\n• "Landmark update: please call when you reach the main gate. Start PIN is ready."\n• "Thank you for the quick work!"`;
  } else if (/\b(profile|skill|photo|age|rate|kyc)\b/.test(text)) {
    reply = isWorker
      ? "Open Profile → Edit Profile to update your Name, Age, Photo Link, Primary & Secondary Skills, Nature of Work, and Hourly/Daily rates. Complete profiles rank higher in employer searches!"
      : "Open My Profile to update your business name, contact person, and address so workers can recognize and trust your bookings.";
  } else {
    reply = isWorker
      ? `I checked your worker account: Balance ₹${wallet?.balance || 0} · Active Jobs: ${activeJobs.length} · Completed: ${completedCount}. Try asking about "my wallet balance", "live GPS", "active job PIN", or "draft reply to employer".`
      : `I checked your employer account: Active Tickets: ${activeJobs.length} · Completed: ${completedCount} · Wallet ₹${wallet?.balance || 0}. Try asking about "track worker GPS", "Start PIN", "find plumber nearby", or "draft message to worker".`;
  }

  if (suggestions.length === 0) {
    suggestions = isWorker
      ? ["What is my wallet balance?", "How to check-in & complete work?", "Draft arrival update"]
      : ["Show my active ticket status", "How to track worker on map?", "Draft message to worker"];
  }

  return res.status(200).json(
    new ApiResponse(200, { reply, suggestions, activeRole }, "NexAI response generated")
  );
});

// ─────────────────────────────────────────
// DELETE A MESSAGE
// DELETE /api/v1/chat/messages/:messageId
// ─────────────────────────────────────────
export const deleteMessage = asyncHandler(async (req, res) => {
  if (!getIsPostgresConnected()) {
    return res.status(200).json(new ApiResponse(200, {}, "Message deleted"));
  }

  const message = await prisma.message.findFirst({
    where: { id: req.params.messageId, senderId: req.user.id },
  });
  if (!message) throw new ApiError(404, "Message not found or unauthorized");

  await prisma.message.update({
    where: { id: message.id },
    data: { isDeleted: true, content: "This message was deleted" },
  });

  res.status(200).json(new ApiResponse(200, {}, "Message deleted"));
});
