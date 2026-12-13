import { motion } from "framer-motion";
import { useNavigate } from "react-router";
import { Wallet, Briefcase, Star, Clock, Award, Zap, BadgeCheck } from "lucide-react";
import Button from "../../components/common/Button.jsx";
import NoWorkCartoonAnimation from "../../components/worker/NoWorkCartoonAnimation.jsx";
import { useState, useEffect } from "react";
import api from "../../api/axios.js";
import { getWorkerProfile } from "../../api/profile.js";
import { getWallet } from "../../api/wallet.js";
import { getJobs } from "../../api/job.js";
import { useSocket } from "../../hooks/useSocket.js";
import { useSelector } from "react-redux";
import { selectCurrentUser } from "../../redux/slices/authSlice.js";
import { toast } from "sonner";

export default function WorkerDashboard() {
  const navigate = useNavigate();
  const user = useSelector(selectCurrentUser);
  const socket = useSocket();
  const [profile, setProfile] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [profRes, wallRes, jobRes] = await Promise.all([
          getWorkerProfile(),
          getWallet(),
          getJobs()
        ]);
        const prof = profRes.data.data.profile;
        setProfile(prof);
        setIsAvailable(prof?.isAvailable ?? true);
        setWallet(wallRes.data.data.wallet);
        setJobs(jobRes.data.data.jobs);

        const profId = prof?._id || prof?.id;
        if (profId) {
          const revRes = await api.get(`/reviews/worker/${profId}`).catch(() => null);
          setReviews(revRes?.data?.data?.reviews || []);
        }
      } catch (error) {
        console.error("Dashboard fetch error", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleReviewReceived = ({ rating, avgRating, review, message }) => {
      if (message) toast.success(message, { icon: "⭐" });
      if (avgRating !== undefined) {
        setProfile((prev) => (prev ? { ...prev, avgRating } : prev));
      } else if (rating) {
        setProfile((prev) => (prev ? { ...prev, avgRating: Number(rating) } : prev));
      }
      if (review) {
        setReviews((prev) => [review, ...prev.filter((r) => (r.id || r._id) !== (review.id || review._id))]);
      }
    };
    socket.on("review:received", handleReviewReceived);
    return () => socket.off("review:received", handleReviewReceived);
  }, [socket]);

  const handleToggleAvailability = async () => {
    const newState = !isAvailable;
    setIsAvailable(newState);
    try {
      const res = await api.patch("/worker/availability");
      const persistedState = res?.data?.data?.isAvailable;
      if (typeof persistedState === "boolean") {
        setIsAvailable(persistedState);
      }
      if (socket && profile) {
        socket.emit("worker:availability-toggle", {
          workerId: profile._id || profile.id,
          isAvailable: persistedState ?? newState,
        });
      }
      toast.success(`You are now ${(persistedState ?? newState) ? "Visible" : "Hidden"} to employers`);
    } catch {
      setIsAvailable(!newState);
      toast.error("Failed to update availability");
    }
  };

  const activeJobs = jobs.filter(j => ["pending", "accepted", "started"].includes(j.status));

  const STATS = [
    { label: "Total Earnings", value: `₹${wallet?.totalEarned || 0}`, icon: Wallet, color: "text-green-500", bg: "bg-green-50" },
    { label: "Jobs Completed", value: `${profile?.totalJobsCompleted || 0}`, icon: Briefcase, color: "text-blue-500", bg: "bg-blue-50" },
    { label: "Rating", value: `${(profile?.avgRating || 0).toFixed(1)}`, icon: Star, color: "text-yellow-500", bg: "bg-yellow-50" },
    { label: "XP Points", value: `${profile?.xpPoints || 0}`, icon: Award, color: "text-purple-500", bg: "bg-purple-50" },
  ];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner (Mild, Airy Rapido/Swiggy Card) */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-orange-50 via-amber-50/70 to-white rounded-3xl p-6 sm:p-7 border border-orange-200/70 shadow-sm relative overflow-hidden"
      >
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center flex-wrap gap-2 mb-2">
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-orange-600 bg-orange-100/80 px-2.5 py-0.5 rounded-full">
                Worker Partner
              </span>
              {(profile?.verificationStatus === "verified" || profile?.badges?.includes("Verified Worker")) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <BadgeCheck size={13} className="text-emerald-600" />
                  Verified Worker
                </span>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-1">
              Welcome back, {profile?.fullName?.split(" ")[0] || "Worker"}! 👋
            </h2>
            <p className="text-slate-600 text-sm">
              {isAvailable ? "You are currently visible to nearby employers." : "You are currently hidden from searches."}
            </p>
          </div>
          <button
            onClick={handleToggleAvailability}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl border transition-colors self-start sm:self-auto shadow-xs ${
              isAvailable
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-slate-100 border-slate-200 text-slate-600"
            }`}
          >
            <span className="relative flex h-2.5 w-2.5">
              {isAvailable && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isAvailable ? "bg-emerald-500" : "bg-slate-400"}`}></span>
            </span>
            <span className="font-bold text-xs tracking-wide">{isAvailable ? "ONLINE · AVAILABLE" : "OFFLINE"}</span>
          </button>
        </div>
      </motion.div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {STATS.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between"
            >
              <div className={`w-10 h-10 rounded-2xl ${stat.bg} ${stat.color} flex items-center justify-center mb-4`}>
                <Icon size={20} />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">{stat.label}</p>
                <h3 className="text-2xl font-black text-gray-900 mt-1">{stat.value}</h3>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left Column (Jobs) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-gray-900">Active Jobs</h3>
              <button className="text-orange-500 text-sm font-semibold hover:underline">View All</button>
            </div>
            
            {activeJobs.length > 0 ? (
              <div className="space-y-4">
                {activeJobs.map(job => (
                  <div key={job._id} className="p-4 rounded-2xl border border-gray-100 hover:border-orange-200 hover:shadow-lg hover:shadow-orange-500/5 transition-all duration-200 group">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h4 className="font-bold text-gray-900 group-hover:text-orange-600 transition-colors">{job.title}</h4>
                        <p className="text-sm text-gray-500 mt-1">{job.location?.address || "Location hidden"}</p>
                      </div>
                      <span className="px-3 py-1 bg-blue-50 text-blue-600 text-xs font-bold rounded-full uppercase tracking-wider">
                        {job.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-gray-50">
                      <div className="flex items-center gap-2 text-sm text-gray-600 font-medium">
                        <Clock size={16} className="text-orange-500" /> {new Date(job.createdAt).toLocaleDateString()}
                      </div>
                      <div className="font-black text-gray-900">₹{job.negotiatedPrice || job.budget}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6">
                <NoWorkCartoonAnimation />
                <p className="text-gray-700 dark:text-slate-200 font-bold text-sm">
                  No work nearby right now
                </p>
                <p className="text-gray-500 dark:text-slate-400 text-xs mt-1 max-w-xs mx-auto">
                  Keep your status Online while exploring — or tap Find Work to check available gigs.
                </p>
                <Button
                  className="mt-4"
                  size="sm"
                  onClick={() => navigate("/worker/jobs")}
                >
                  Find Work
                </Button>
              </div>
            )}
          </div>

          {/* Employer Ratings & Reviews */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">Employer Ratings &amp; Reviews</h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-600 text-xs font-black">
                <Star size={13} className="fill-amber-400 text-amber-400" />
                {(profile?.avgRating || 0).toFixed(1)} ({reviews.length})
              </span>
            </div>
            {reviews.length === 0 ? (
              <p className="text-sm text-gray-500 py-4 text-center">
                No employer ratings yet. Complete jobs to earn ratings!
              </p>
            ) : (
              <div className="space-y-3">
                {reviews.slice(0, 4).map((rev, idx) => {
                  const empName =
                    rev.reviewer?.employerProfile?.companyName ||
                    rev.reviewer?.employerProfile?.fullName ||
                    rev.reviewer?.fullName ||
                    "Employer";
                  return (
                    <div key={rev.id || rev._id || idx} className="p-3.5 rounded-2xl bg-gray-50 border border-gray-100 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-900">{empName}</span>
                        <span className="text-xs font-black text-amber-500 flex items-center gap-1">
                          <Star size={12} className="fill-amber-400 text-amber-400" /> {rev.rating}/5
                        </span>
                      </div>
                      {rev.comment && <p className="text-xs text-gray-600 leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column (Gamification & Wallet) */}
        <div className="space-y-6">
          {/* Level Progress */}
          <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-3xl p-6 border border-indigo-100">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center text-indigo-500">
                <Award size={24} />
              </div>
              <div>
                <h4 className="font-bold text-gray-900">Level {profile?.level || 1} {profile?.primarySkill?.name || "Artisan"}</h4>
                <p className="text-xs text-indigo-600 font-medium">{(profile?.level || 1) * 500 - (profile?.xpPoints || 0)} XP to Next Level</p>
              </div>
            </div>
            <div className="h-2 w-full bg-indigo-100 rounded-full overflow-hidden">
              <div 
                className="h-full bg-indigo-500 rounded-full transition-all duration-500" 
                style={{ width: `${Math.min(((profile?.xpPoints || 0) / ((profile?.level || 1) * 500)) * 100, 100)}%` }}
              ></div>
            </div>
          </div>

          {/* Wallet Snippet */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-sm font-bold text-gray-500 mb-1 uppercase tracking-wider">Wallet Balance</h3>
            <div className="text-3xl font-black text-gray-900 mb-4">₹{wallet?.balance?.toFixed(2) || "0.00"}</div>
            <Button fullWidth variant="secondary" className="border-orange-200 text-orange-600 hover:bg-orange-50">
              Withdraw Funds
            </Button>
          </div>

          {/* Streak */}
          <div className="bg-orange-50 rounded-3xl border border-orange-100 p-5 flex items-center justify-between">
            <div>
              <h4 className="font-bold text-gray-900 text-sm">5 Day Streak! 🔥</h4>
              <p className="text-xs text-gray-600 mt-0.5">Complete 1 more job to earn 50 XP</p>
            </div>
            <div className="w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center text-orange-600">
              <Zap size={20} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
