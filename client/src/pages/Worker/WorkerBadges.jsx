import { useState, useEffect } from "react";
import { Award, Zap, Trophy, Shield, Star, TrendingUp, HelpCircle, CheckCircle } from "lucide-react";
import { useSelector } from "react-redux";
import api from "../../api/axios.js";
import { toast } from "sonner";
import { motion } from "framer-motion";

const BADGES = [
  {
    id: "rising_star",
    name: "Rising Star",
    icon: Star,
    color: "text-blue-500",
    bg: "bg-blue-50",
    desc: "Complete your first job ticket on NexDuty",
    requirement: (p) => (p.totalJobsCompleted >= 1 ? "Complete" : "0 / 1 Completed"),
    progress: (p) => Math.min(100, Math.round((p.totalJobsCompleted / 1) * 100)),
    check: (p) => p.totalJobsCompleted >= 1,
  },
  {
    id: "lightning_fast",
    name: "Lightning Fast",
    icon: Zap,
    color: "text-amber-500",
    bg: "bg-amber-50",
    desc: "On-time arrival rate above 90%",
    requirement: (p) => `${p.onTimePercent || 0}% / 90% On-Time`,
    progress: (p) => Math.min(100, Math.round(((p.onTimePercent || 0) / 90) * 100)),
    check: (p) => (p.onTimePercent || 0) >= 90 && p.totalJobsCompleted >= 3,
  },
  {
    id: "pro_worker",
    name: "Pro Worker",
    icon: Shield,
    color: "text-green-500",
    bg: "bg-green-50",
    desc: "Complete 10 jobs & reach Level 3",
    requirement: (p) => `${p.totalJobsCompleted || 0} / 10 Jobs & Lvl ${p.level || 1} / 3`,
    progress: (p) => Math.min(100, Math.round((((p.totalJobsCompleted || 0) / 10) + ((p.level || 1) / 3)) * 50)),
    check: (p) => (p.totalJobsCompleted || 0) >= 10 && (p.level || 1) >= 3,
  },
  {
    id: "elite_member",
    name: "Elite Member",
    icon: Trophy,
    color: "text-purple-500",
    bg: "bg-purple-50",
    desc: "Keep a rating of 4.8★ or higher",
    requirement: (p) => `${(p.avgRating || 0).toFixed(1)} / 4.8★ Rating`,
    progress: (p) => Math.min(100, Math.round(((p.avgRating || 0) / 4.8) * 100)),
    check: (p) => (p.avgRating || 0) >= 4.8 && p.totalJobsCompleted >= 5,
  },
];

export default function WorkerBadges() {
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await api.get("/worker/profile");
        setProfile(response.data.data.profile);
      } catch (error) {
        console.error(error);
        toast.error("Failed to load profile achievements");
      } finally {
        setIsLoading(false);
      }
    };
    fetchProfile();
  }, []);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="text-center py-20 bg-white rounded-3xl border border-gray-100">
        <p className="text-gray-500">Failed to load statistics.</p>
      </div>
    );
  }

  const currentLevel = profile.level || 1;
  const currentXP = profile.xpPoints || 0;
  const nextLevelXP = currentLevel * 500;
  const progressPercent = Math.min(100, Math.round((currentXP / nextLevelXP) * 100));

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-8">
      <div>
        <h1 className="text-2xl font-black text-gray-900 font-sans">Achievements & Level</h1>
        <p className="text-gray-500 text-sm mt-1">Complete jobs to earn XP, level up, and unlock exclusive badges.</p>
      </div>

      {/* Progress & Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Level Card */}
        <div className="bg-gradient-to-br from-orange-500 to-amber-500 rounded-3xl p-6 text-white shadow-lg shadow-orange-500/20 relative overflow-hidden">
          <div className="absolute -right-4 -bottom-4 opacity-10">
            <TrendingUp size={160} />
          </div>
          <div className="relative z-10 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                <Award size={24} className="text-white" />
              </div>
              <div>
                <p className="text-orange-100 text-sm font-bold uppercase tracking-wider">Current Tier</p>
                <h2 className="text-3xl font-black">Level {currentLevel}</h2>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm font-bold text-orange-100 mb-2">
                <span>{currentXP} XP</span>
                <span>{nextLevelXP} XP to Lvl {currentLevel + 1}</span>
              </div>
              <div className="h-3 w-full bg-black/20 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 1, ease: "easeOut" }}
                  className="h-full bg-white rounded-full relative"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent to-white/50" />
                </motion.div>
              </div>
              <p className="text-xs text-orange-100 mt-2 text-right">Earn 100 XP per completed job</p>
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="bg-white rounded-3xl border border-gray-100 p-6 shadow-sm grid grid-cols-2 gap-4">
          <div className="p-4 bg-gray-50 rounded-2xl">
            <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block mb-1">Total Jobs</span>
            <span className="text-3xl font-black text-gray-900">{profile.totalJobsCompleted || 0}</span>
          </div>
          <div className="p-4 bg-gray-50 rounded-2xl">
            <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block mb-1">Avg Rating</span>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-black text-gray-900">{profile.avgRating?.toFixed(1) || "0.0"}</span>
              <Star size={16} className="fill-amber-400 text-amber-400" />
            </div>
          </div>
          <div className="p-4 bg-gray-50 rounded-2xl col-span-2 flex items-center gap-4">
            <div className="w-10 h-10 bg-green-100 text-green-600 rounded-xl flex items-center justify-center shrink-0">
              <Shield size={20} />
            </div>
            <div>
              <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block">Trust Score</span>
              <span className="text-xl font-bold text-gray-900">{profile.trustScore || 0}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Badges Grid */}
      <div>
        <h3 className="font-bold text-gray-900 text-lg mb-4">Badges & Achievements</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {BADGES.map((badge) => {
            const isUnlocked = badge.check(profile);
            const Icon = badge.icon;
            const progress = badge.progress(profile);

            return (
              <div
                key={badge.id}
                className={`p-5 rounded-3xl border transition-all ${
                  isUnlocked
                    ? "bg-white border-orange-100 shadow-sm hover:shadow-md"
                    : "bg-white border-gray-100 opacity-60"
                } flex items-start gap-4`}
              >
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${isUnlocked ? badge.bg : "bg-gray-100"}`}>
                  <Icon size={28} className={isUnlocked ? badge.color : "text-gray-400"} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-gray-900 text-sm">{badge.name}</h4>
                    {isUnlocked ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded-lg shrink-0">
                        <CheckCircle size={10} /> UNLOCKED
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-lg shrink-0">
                        LOCKED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">{badge.desc}</p>
                  
                  {/* Progress indicator */}
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-[10px] font-bold text-gray-400">
                      <span>Requirement: {badge.requirement(profile)}</span>
                      <span>{progress}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${isUnlocked ? "bg-orange-500" : "bg-gray-300"}`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
