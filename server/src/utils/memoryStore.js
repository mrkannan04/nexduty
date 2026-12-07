import fs from "fs";
import os from "os";
import path from "path";
import { workerMatchesSkillOrCategory } from "./skillMatcher.js";

const STORE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "nexduty-data")
  : path.resolve(process.cwd(), ".data");
const STORE_FILE = path.join(STORE_DIR, "store.json");

/**
 * Clean Local Persistent Store (used when PostgreSQL is offline).
 * Contains ZERO fake/dummy workers, jobs, wallets, or stats.
 * All records are created dynamically by real user actions and persisted to disk.
 */
class MemoryStore {
  constructor() {
    this.users = new Map();
    this.usersByPhone = new Map();
    this.workerProfiles = new Map();
    this.employerProfiles = new Map();
    this.wallets = new Map();
    this.transactions = new Map();
    this.otps = new Map();
    this.jobs = new Map();
    this.notifications = new Map();
    this.complaints = new Map();
    this.reviews = [];

    this.loadFromDisk();
    this.ensureAdminRoot();
  }

  ensureAdminRoot() {
    if (!this.usersByPhone.has("+919999999999")) {
      const admin = {
        id: "admin_root_001",
        _id: "admin_root_001",
        phone: "+919999999999",
        email: "admin@nexduty.com",
        roles: ["admin", "ready2work", "give2work"],
        role: "admin",
        activeRole: "admin",
        isPhoneVerified: true,
        isProfileComplete: true,
        isActive: true,
        isBanned: false,
        onboardingStepWorker: 3,
        onboardingStepEmployer: 2,
        createdAt: new Date().toISOString(),
      };
      this.users.set(admin.id, admin);
      this.usersByPhone.set(admin.phone, admin);
      this.saveToDisk();
    }
  }

  loadFromDisk() {
    try {
      if (!fs.existsSync(STORE_FILE)) return;
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));

      (raw.users || []).forEach((u) => {
        this.users.set(u.id, u);
        if (u.phone) this.usersByPhone.set(u.phone, u);
      });
      (raw.workerProfiles || []).forEach((wp) => {
        this.workerProfiles.set(wp.userId, wp);
        this.workerProfiles.set(wp.id, wp);
      });
      (raw.employerProfiles || []).forEach((ep) => {
        this.employerProfiles.set(ep.userId, ep);
        this.employerProfiles.set(ep.id, ep);
      });
      (raw.wallets || []).forEach((w) => this.wallets.set(w.userId, w));
      Object.entries(raw.transactions || {}).forEach(([k, v]) =>
        this.transactions.set(k, v)
      );
      (raw.jobs || []).forEach((j) => this.jobs.set(j.id, j));
      Object.entries(raw.notifications || {}).forEach(([k, v]) =>
        this.notifications.set(k, v)
      );
      (raw.complaints || []).forEach((c) => this.complaints.set(c.id, c));
      this.reviews = Array.isArray(raw.reviews) ? raw.reviews : [];
    } catch (err) {
      console.warn("⚠️ Local store load warning:", err.message);
    }
  }

  saveToDisk() {
    try {
      if (!fs.existsSync(STORE_DIR)) {
        fs.mkdirSync(STORE_DIR, { recursive: true });
      }
      const uniqueWorkers = [];
      const seenW = new Set();
      for (const wp of this.workerProfiles.values()) {
        if (!seenW.has(wp.id)) {
          seenW.add(wp.id);
          uniqueWorkers.push(wp);
        }
      }
      const uniqueEmployers = [];
      const seenE = new Set();
      for (const ep of this.employerProfiles.values()) {
        if (!seenE.has(ep.id)) {
          seenE.add(ep.id);
          uniqueEmployers.push(ep);
        }
      }

      const payload = {
        users: Array.from(this.users.values()),
        workerProfiles: uniqueWorkers,
        employerProfiles: uniqueEmployers,
        wallets: Array.from(this.wallets.values()),
        transactions: Object.fromEntries(this.transactions.entries()),
        jobs: Array.from(this.jobs.values()),
        notifications: Object.fromEntries(this.notifications.entries()),
        complaints: Array.from(this.complaints.values()),
        reviews: this.reviews,
      };
      fs.writeFileSync(STORE_FILE, JSON.stringify(payload, null, 2), "utf8");
    } catch (err) {
      console.warn("⚠️ Local store save warning:", err.message);
    }
  }

  // ─────────────────────────────────────────
  // USER RESOLUTION
  // ─────────────────────────────────────────
  getOrCreateUser(phone, defaultRole = "ready2work") {
    let user = this.usersByPhone.get(phone);
    if (!user) {
      const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      user = {
        id,
        _id: id,
        phone,
        roles: [defaultRole],
        role: defaultRole,
        activeRole: defaultRole,
        isPhoneVerified: false,
        isProfileComplete: false,
        isActive: true,
        isBanned: false,
        onboardingStepWorker: 0,
        onboardingStepEmployer: 0,
        createdAt: new Date().toISOString(),
      };
      this.users.set(id, user);
      this.usersByPhone.set(phone, user);

      const wp = {
        id: `wp_${id}`,
        _id: `wp_${id}`,
        userId: id,
        fullName: "",
        primarySkill: null,
        secondarySkills: [],
        verificationStatus: "pending",
        isAvailable: true,
        hourlyRate: 0,
        dailyRate: 0,
        experienceYears: 0,
        totalJobsCompleted: 0,
        avgRating: 0,
        trustScore: 80,
        isProfileComplete: false,
        user: { phone },
        createdAt: new Date().toISOString(),
      };
      this.workerProfiles.set(id, wp);
      this.workerProfiles.set(wp.id, wp);

      const ep = {
        id: `ep_${id}`,
        _id: `ep_${id}`,
        userId: id,
        fullName: "",
        companyName: "",
        businessType: "",
        verificationStatus: "verified",
        isProfileComplete: false,
        totalJobsPosted: 0,
        totalJobsCompleted: 0,
        totalSpent: 0,
        savedWorkers: [],
        user: { phone },
        createdAt: new Date().toISOString(),
      };
      this.employerProfiles.set(id, ep);
      this.employerProfiles.set(ep.id, ep);

      this.saveToDisk();
    }
    return user;
  }

  updateUser(userId, updates = {}) {
    const user = this.users.get(userId);
    if (!user) return null;
    const prevPhone = user.phone;
    Object.assign(user, updates);
    if (updates.phone && updates.phone !== prevPhone) {
      if (prevPhone) this.usersByPhone.delete(prevPhone);
      this.usersByPhone.set(updates.phone, user);
    }
    this.users.set(userId, user);
    this.saveToDisk();
    return user;
  }

  updateWorkerProfile(userId, updates = {}) {
    let wp = this.workerProfiles.get(userId);
    const user = this.users.get(userId);
    if (!wp) {
      wp = {
        id: `wp_${userId}`,
        _id: `wp_${userId}`,
        userId,
        verificationStatus: "pending",
        isAvailable: true,
        hourlyRate: 0,
        dailyRate: 0,
        experienceYears: 0,
        totalJobsCompleted: 0,
        avgRating: 0,
        trustScore: 85,
        user: { phone: user?.phone || "" },
        createdAt: new Date().toISOString(),
      };
    }

    const rawPrimary = updates.primarySkill;
    const skillName =
      typeof rawPrimary === "string"
        ? rawPrimary
        : rawPrimary?.name || (!wp.primarySkill ? updates.customCategory : null);
    if (skillName && typeof skillName === "string") {
      wp.primarySkill = {
        id: `sk_${skillName.toLowerCase().replace(/\s+/g, "-")}`,
        name: skillName,
        category: "Services",
      };
    }

    const cleanUpdates = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined && key !== "primarySkill") {
        cleanUpdates[key] = value;
      }
    }

    Object.assign(wp, {
      ...cleanUpdates,
      lastSeenAt: Date.now(),
      verificationStatus: wp.verificationStatus || "pending",
      isProfileComplete: Boolean(cleanUpdates.fullName || wp.fullName),
    });

    if (wp.locationLat && wp.locationLng) {
      wp.location = {
        type: "Point",
        coordinates: [Number(wp.locationLng), Number(wp.locationLat)],
        address: wp.locationAddress || wp.streetAddress || "",
        city: wp.locationCity || wp.city || "",
        state: wp.locationState || wp.state || "",
      };
    }

    this.workerProfiles.set(userId, wp);
    this.workerProfiles.set(wp.id, wp);
    if (user) {
      if (wp.fullName) {
        user.isProfileComplete = true;
        user.onboardingStepWorker = 3;
        user.fullName = wp.fullName;
      }
    }
    this.saveToDisk();
    return wp;
  }

  updateEmployerProfile(userId, updates = {}) {
    let ep = this.employerProfiles.get(userId);
    const user = this.users.get(userId);
    if (!ep) {
      ep = {
        id: `ep_${userId}`,
        _id: `ep_${userId}`,
        userId,
        verificationStatus: "verified",
        savedWorkers: [],
        user: { phone: user?.phone || "" },
        createdAt: new Date().toISOString(),
      };
    }

    const flatAddr = updates.address && typeof updates.address === "object"
      ? {
          street: updates.address.street ?? ep.street ?? "",
          city: updates.address.city ?? ep.city ?? "",
          state: updates.address.state ?? ep.state ?? "",
          pincode: updates.address.pincode ?? ep.pincode ?? "",
        }
      : {};

    Object.assign(ep, {
      ...updates,
      ...flatAddr,
      fullName: updates.fullName || updates.contactPerson || ep.fullName || "",
      companyName: updates.companyName ?? ep.companyName ?? "",
      businessType: updates.businessType || updates.companyType || updates.industry || ep.businessType || "",
      totalJobsPosted: ep.totalJobsPosted || 0,
      totalJobsCompleted: ep.totalJobsCompleted || 0,
      totalSpent: ep.totalSpent || 0,
      verificationStatus: "verified",
      isProfileComplete: true,
    });

    this.employerProfiles.set(userId, ep);
    this.employerProfiles.set(ep.id, ep);
    if (user) {
      user.isProfileComplete = true;
      user.onboardingStepEmployer = 2;
      if (ep.fullName) user.fullName = ep.fullName;
    }
    this.saveToDisk();
    return ep;
  }

  // ─────────────────────────────────────────
  // SEARCH WORKERS (only real registered workers with completed profiles)
  // ─────────────────────────────────────────
  searchWorkers(filters = {}) {
    const {
      skill,
      category,
      lat,
      lng,
      maxDistance = 25,
      minRating = 0,
      minRate,
      maxRate,
      sortBy = "rating",
      page = 1,
      limit = 20,
    } = filters;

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

    const hasSearchCoords =
      lat !== undefined && lng !== undefined && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) &&
      (Number(lat) !== 0 || Number(lng) !== 0);
    const sLat = hasSearchCoords ? Number(lat) : null;
    const sLng = hasSearchCoords ? Number(lng) : null;
    const rawMaxDist = Number(maxDistance) || 25;
    const maxDistKm = rawMaxDist > 500 ? rawMaxDist / 1000 : rawMaxDist;

    const onlineWindowMs = 5 * 60 * 1000;
    const now = Date.now();
    const seen = new Set();
    let list = Array.from(this.workerProfiles.values()).filter((w) => {
      if (seen.has(w.id)) return false;
      seen.add(w.id);

      const owner = this.users.get(w.userId);
      if (!owner || owner.isBanned || owner.isActive === false) return false;
      // Only surface users who actually registered/logged in as a worker
      if (Array.isArray(owner.roles) && owner.roles.length > 0 && !owner.roles.includes("ready2work")) {
        return false;
      }

      // Must be logged in (active token, not logged out) AND marked available & recently online
      const hasSession =
        owner.isLoggedIn !== false &&
        Array.isArray(owner.refreshTokens) &&
        owner.refreshTokens.length > 0;
      const lastSeen =
        w.lastSeenAt ||
        owner.lastSeenAt ||
        (owner.lastLogin ? new Date(owner.lastLogin).getTime() : 0);
      const isOnlineNow = hasSession && now - lastSeen <= onlineWindowMs;

      const hasName = Boolean(w.fullName && w.fullName.trim());
      const hasLiveLocation = Boolean(w.locationLat && w.locationLng);
      return (
        w.verificationStatus !== "rejected" &&
        w.isAvailable === true &&
        isOnlineNow &&
        (hasName || hasLiveLocation)
      );
    });

    if (skill) {
      list = list.filter((w) => workerMatchesSkillOrCategory(w, skill));
    }

    if (category) {
      list = list.filter((w) => workerMatchesSkillOrCategory(w, category));
    }

    if (minRating) {
      list = list.filter((w) => (w.avgRating || 0) >= Number(minRating));
    }
    if (minRate) {
      list = list.filter((w) => (w.dailyRate || 0) >= Number(minRate));
    }
    if (maxRate) {
      list = list.filter((w) => (w.dailyRate || 0) <= Number(maxRate));
    }

    // Attach normalized geo coordinates and distanceFromUser (in meters)
    list = list.map((w) => {
      const wLat = w.locationLat ?? w.location?.coordinates?.[1];
      const wLng = w.locationLng ?? w.location?.coordinates?.[0];
      const hasWorkerCoords = Number.isFinite(Number(wLat)) && Number.isFinite(Number(wLng)) && (Number(wLat) !== 0 || Number(wLng) !== 0);
      const distKm =
        hasSearchCoords && hasWorkerCoords
          ? haversineKm(sLat, sLng, Number(wLat), Number(wLng))
          : null;

      const displayPhone = w.user?.phone || this.users.get(w.userId)?.phone || "";
      const fallbackName =
        (w.fullName && w.fullName.trim()) ||
        (displayPhone ? `Worker (${displayPhone.slice(-4)})` : "Available Worker");

      return {
        ...w,
        fullName: fallbackName,
        primarySkill: w.primarySkill || (w.customCategory ? { name: w.customCategory, category: "Services" } : { name: "Skilled Worker", category: "General" }),
        ...(distKm !== null ? { distanceFromUser: Math.round(distKm * 1000) } : {}),
        location: hasWorkerCoords
          ? {
              type: "Point",
              coordinates: [Number(wLng), Number(wLat)],
              address: w.locationAddress || w.streetAddress || "",
              city: w.locationCity || w.city || "",
              state: w.locationState || w.state || "",
            }
          : w.location || null,
      };
    });

    // When location search is active, filter workers that have coordinates outside maxDistKm
    // (keep unlocated workers only if explicitly searching broadly or fallback)
    if (hasSearchCoords && maxDistKm > 0) {
      list = list.filter((w) => w.distanceFromUser === undefined || w.distanceFromUser <= maxDistKm * 1000);
    }

    if (sortBy === "distance" && hasSearchCoords) {
      list.sort((a, b) => {
        const diff = (a.distanceFromUser ?? 1e9) - (b.distanceFromUser ?? 1e9);
        if (Math.abs(diff) > 100) return diff;
        return (b.verificationStatus === "verified" ? 1 : 0) - (a.verificationStatus === "verified" ? 1 : 0);
      });
    } else if (sortBy === "rating") {
      list.sort((a, b) => (b.avgRating || 0) - (a.avgRating || 0));
    } else if (sortBy === "rate") {
      list.sort((a, b) => (a.dailyRate || 0) - (b.dailyRate || 0));
    } else {
      list.sort(
        (a, b) =>
          (b.verificationStatus === "verified" ? 1 : 0) - (a.verificationStatus === "verified" ? 1 : 0) ||
          (b.trustScore || 0) - (a.trustScore || 0)
      );
    }

    const total = list.length;
    const pageNum = Number(page) || 1;
    const limitNum = Number(limit) || 20;
    const skip = (pageNum - 1) * limitNum;

    return {
      workers: list.slice(skip, skip + limitNum),
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  // ─────────────────────────────────────────
  // WALLET (starts at ₹0 with zero fake transactions)
  // ─────────────────────────────────────────
  getWallet(userId, role = "ready2work") {
    let wallet = this.wallets.get(userId);
    if (!wallet) {
      wallet = {
        id: `wal_${userId}`,
        userId,
        balance: 0,
        totalEarned: 0,
        totalSpent: 0,
        userType: role === "ready2work" ? "worker" : "employer",
        currency: "INR",
        createdAt: new Date().toISOString(),
      };
      this.wallets.set(userId, wallet);
      this.transactions.set(wallet.id, []);
      this.saveToDisk();
    }
    const transactions = this.transactions.get(wallet.id) || [];
    return { wallet, transactions };
  }

  addTransaction(wallet, txData) {
    const tx = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      _id: `tx_${Date.now()}`,
      walletId: wallet.id,
      status: "success",
      createdAt: new Date().toISOString(),
      ...txData,
    };
    const existing = this.transactions.get(wallet.id) || [];
    this.transactions.set(wallet.id, [tx, ...existing]);
    this.saveToDisk();
    return tx;
  }

  // ─────────────────────────────────────────
  // JOBS
  // ─────────────────────────────────────────
  getJobs(userId, role = "ready2work") {
    const all = Array.from(this.jobs.values()).map((j) => ({ ...j, _id: j.id }));
    if (role === "ready2work") {
      const userWorkerProfile = this.workerProfiles.get(userId);
      return all
        .filter((j) => {
          if (
            j.workerUserId === userId ||
            (userWorkerProfile && j.workerId === userWorkerProfile.id) ||
            j.workerId === userId
          ) {
            return true;
          }
          if (j.status === "pending" && j.isBroadcast) {
            if (Array.isArray(j.broadcastWorkerIds) && j.broadcastWorkerIds.includes(userId)) {
              return true;
            }
            if (userWorkerProfile && userWorkerProfile.isAvailable !== false) {
              return workerMatchesSkillOrCategory(userWorkerProfile, j.requiredSkill);
            }
            if (!Array.isArray(j.broadcastWorkerIds) || j.broadcastWorkerIds.length === 0) {
              return true;
            }
          }
          return false;
        })
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
    const userEmpProfile = this.employerProfiles.get(userId);
    return all
      .filter(
        (j) =>
          j.employerUserId === userId ||
          (userEmpProfile && j.employerId === userEmpProfile.id) ||
          j.employerId === userId
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  createJob(jobData) {
    const id = `job_${Date.now()}`;
    const code = `ND-${Math.floor(100000 + Math.random() * 900000)}`;
    const startOtp = String(Math.floor(1000 + Math.random() * 9000));
    const newJob = {
      id,
      _id: id,
      jobId: code,
      startOtp,
      ...jobData,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    this.jobs.set(id, newJob);
    if (jobData.employerUserId) {
      const ep = this.employerProfiles.get(jobData.employerUserId);
      if (ep) {
        ep.totalJobsPosted = (ep.totalJobsPosted || 0) + 1;
      }
    }
    this.saveToDisk();
    return newJob;
  }

  getJobById(id) {
    const found =
      this.jobs.get(id) ||
      Array.from(this.jobs.values()).find((j) => j.jobId === id || j._id === id);
    if (found && !found._id) found._id = found.id;
    return found || null;
  }

  // ─────────────────────────────────────────
  // NOTIFICATIONS
  // ─────────────────────────────────────────
  addNotification(userId, notif) {
    const existing = this.notifications.get(userId) || [];
    const item = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId,
      isRead: false,
      createdAt: new Date().toISOString(),
      ...notif,
    };
    this.notifications.set(userId, [item, ...existing].slice(0, 50));
    this.saveToDisk();
    return item;
  }

  getNotifications(userId) {
    return this.notifications.get(userId) || [];
  }

  // ─────────────────────────────────────────
  // REAL COMPUTED ADMIN STATS
  // ─────────────────────────────────────────
  getAdminStats() {
    const uniqueWorkers = new Set();
    let pendingVerifications = 0;
    for (const wp of this.workerProfiles.values()) {
      if (!uniqueWorkers.has(wp.id) && wp.isProfileComplete) {
        uniqueWorkers.add(wp.id);
        if (wp.verificationStatus === "pending") pendingVerifications++;
      }
    }

    const uniqueEmployers = new Set();
    for (const ep of this.employerProfiles.values()) {
      if (!uniqueEmployers.has(ep.id) && ep.isProfileComplete) {
        uniqueEmployers.add(ep.id);
      }
    }

    const allJobs = Array.from(this.jobs.values());
    const completedJobs = allJobs.filter((j) => j.status === "completed").length;
    const openComplaints = Array.from(this.complaints.values()).filter(
      (c) => c.status !== "resolved"
    ).length;

    let totalVolume = 0;
    for (const j of allJobs) {
      if (j.status === "completed") {
        totalVolume += Number(j.negotiatedPrice || j.budget || 0);
      }
    }

    return {
      totalWorkers: uniqueWorkers.size,
      totalEmployers: uniqueEmployers.size,
      totalJobs: allJobs.length,
      totalUsers: Array.from(this.users.values()).filter((u) => u.isActive).length,
      pendingVerifications,
      openComplaints,
      totalVolume,
      completedJobs,
    };
  }

  getPendingWorkers() {
    const seen = new Set();
    return Array.from(this.workerProfiles.values()).filter((w) => {
      if (seen.has(w.id)) return false;
      seen.add(w.id);
      return w.verificationStatus === "pending";
    });
  }

  getAdminUsers() {
    return Array.from(this.users.values()).map((u) => ({
      ...u,
      workerProfile: this.workerProfiles.get(u.id),
      employerProfile: this.employerProfiles.get(u.id),
    }));
  }

  getComplaints() {
    return Array.from(this.complaints.values());
  }
}

export const memoryStore = new MemoryStore();
