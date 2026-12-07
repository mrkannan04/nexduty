import { motion } from "framer-motion";
import { useNavigate } from "react-router";
import {
  Wallet, Briefcase, Users, Star, Search,
  Plus, ChevronRight, Clock, MapPin, Shield
} from "lucide-react";
import Button from "../../components/common/Button.jsx";
import { useState, useEffect } from "react";
import { getJobs } from "../../api/job.js";
import { getEmployerProfile } from "../../api/profile.js";
import { getWallet } from "../../api/wallet.js";
import { useSelector } from "react-redux";
import { selectCurrentUser } from "../../redux/slices/authSlice.js";
import { resolveProfileImageUrl } from "../../utils/imageUrl.js";


export default function EmployerDashboard() {
  const navigate = useNavigate();
  const user = useSelector(selectCurrentUser);
  
  const [profile, setProfile] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [profileRes, walletRes, jobsRes] = await Promise.all([
          getEmployerProfile(),
          getWallet(),
          getJobs()
        ]);
        
        setProfile(profileRes.data.data.profile);
        setWallet(walletRes.data.data.wallet);
        setJobs(jobsRes.data.data.jobs);
      } catch (err) {
        console.error("Dashboard fetch error:", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchDashboardData();
  }, []);

  const activeJobs = jobs.filter((j) => ["pending", "accepted", "started"].includes(j.status));
  const completedJobs = jobs.filter((j) => j.status === "completed");
  const jobsPaidTotal = jobs
    .filter((j) => j.status === "completed" || j.paymentAcknowledged || j.paymentStatus === "paid")
    .reduce((sum, j) => sum + (Number(j.negotiatedPrice ?? j.budget) || 0), 0);

  const displayTotalSpent = Math.max(
    Number(wallet?.totalSpent || 0),
    Number(profile?.totalSpent || 0),
    jobsPaidTotal
  );
  const displayJobsDone = Math.max(Number(profile?.totalJobsCompleted || 0), completedJobs.length);

  const STATS = [
    { label: "Total Spent", value: `₹${displayTotalSpent}`, icon: Wallet, color: "text-blue-500", bg: "bg-blue-50", change: "Lifetime work spend" },
    { label: "Active Jobs", value: activeJobs.length, icon: Briefcase, color: "text-orange-500", bg: "bg-orange-50", change: `${profile?.totalJobsPosted || jobs.length} total posted` },
    { label: "Workers Hired", value: displayJobsDone, icon: Users, color: "text-green-500", bg: "bg-green-50", change: "Completed jobs" },
    { label: "Avg Rating Given", value: "4.8★", icon: Star, color: "text-yellow-500", bg: "bg-yellow-50", change: "Verified hires" },
  ];

  // Get unique workers from accepted/started/completed jobs
  const recentHires = jobs
    .filter((j) => ["accepted", "started", "completed"].includes(j.status) && (j.workerProfile || j.workerId))
    .slice(0, 4)
    .map((j) => {
      const wp = j.workerProfile || (typeof j.workerId === "object" ? j.workerId : null) || {};
      const skillText =
        wp.primarySkill?.name ||
        (typeof wp.primarySkill === "string" ? wp.primarySkill : null) ||
        j.requiredSkill ||
        "Skilled Worker";
      const workerName = wp.fullName || j.title || "Worker";
      return {
        jobId: j.id || j._id,
        id: wp.id || wp._id || j.id,
        name: workerName,
        skill: skillText,
        photoUrl: resolveProfileImageUrl(wp.photoUrl || wp.photo?.url),
        date: j.createdAt ? new Date(j.createdAt).toLocaleDateString("en-IN") : "Today",
        amount: `₹${j.negotiatedPrice || j.budget || 0}`,
        status: j.status.charAt(0).toUpperCase() + j.status.slice(1),
        statusColor: j.status === "completed" ? "text-green-600 bg-green-50" : "text-blue-600 bg-blue-50",
        initials: workerName.slice(0, 2).toUpperCase(),
        avatarColor: "from-blue-400 to-blue-500",
      };
    });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner (Mild, Crisp SaaS Light Card) */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-blue-50 via-indigo-50/60 to-white rounded-3xl p-6 sm:p-7 border border-blue-200/70 shadow-sm relative overflow-hidden"
      >
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-blue-600 bg-blue-100/80 px-2.5 py-0.5 rounded-full mb-2">
              Employer Hub
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-1">
              Welcome, {profile?.fullName?.split(" ")[0] || "Employer"}! 👔
            </h2>
            <p className="text-slate-600 text-sm">Find and hire verified workers in under 60 seconds.</p>
          </div>
          <Button
            onClick={() => navigate("/employer/search")}
            className="self-start sm:self-auto bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20"
          >
            <Search size={18} /> Find Workers
          </Button>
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
              className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100"
            >
              <div className={`w-10 h-10 rounded-2xl ${stat.bg} ${stat.color} flex items-center justify-center mb-4`}>
                <Icon size={20} />
              </div>
              <p className="text-xs font-medium text-gray-500 mb-1">{stat.label}</p>
              <h3 className="text-2xl font-black text-gray-900">{stat.value}</h3>
              <p className="text-xs text-gray-400 mt-1">{stat.change}</p>
            </motion.div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Recent Hires */}
        <div className="lg:col-span-2 bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold text-gray-900">Recent Hires</h3>
            <button
              type="button"
              onClick={() => navigate("/employer/team")}
              className="text-blue-500 text-sm font-semibold hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="space-y-4">
            {recentHires.length > 0 ? recentHires.map((hire, idx) => (
              <motion.div
                key={hire.jobId || idx}
                whileHover={{ scale: 1.01 }}
                onClick={() => hire.jobId && navigate(`/employer/jobs/track/${hire.jobId}`)}
                className="flex items-center gap-4 p-4 rounded-2xl border border-gray-100 hover:border-blue-200 hover:shadow-md hover:shadow-blue-500/5 transition-all duration-200 cursor-pointer"
              >
                <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${hire.avatarColor} flex items-center justify-center text-white font-bold text-sm shrink-0 overflow-hidden`}>
                  {hire.photoUrl ? (
                    <img src={hire.photoUrl} alt={hire.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    hire.initials
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900 text-sm">{hire.name}</span>
                    <Shield size={12} className="text-green-400 fill-green-400" />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                    <span>{hire.skill}</span>
                    <span>·</span>
                    <Clock size={10} />
                    <span>{hire.date}</span>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <div className="font-black text-gray-900 text-sm">{hire.amount}</div>
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${hire.statusColor}`}>
                    {hire.status}
                  </span>
                </div>
              </motion.div>
            )) : (
              <div className="text-center py-8 text-gray-500 text-sm">
                No recent hires found.
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="space-y-4">
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Quick Actions</h3>
            <div className="space-y-3">
              {[
                { icon: Search, label: "AI Worker Search", sublabel: "Find by skill & location", color: "bg-blue-500", path: "/employer/search" },
                { icon: Plus, label: "Post a Job", sublabel: "Create a work ticket", color: "bg-green-500", path: "/employer/jobs/new" },
                { icon: MapPin, label: "Map View", sublabel: "See workers near you", color: "bg-orange-500", path: "/employer/search?view=map" },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.label}
                    onClick={() => navigate(action.path)}
                    className="flex items-center gap-3 w-full p-3 rounded-2xl hover:bg-gray-50 transition-colors text-left"
                  >
                    <div className={`w-10 h-10 ${action.color} rounded-xl flex items-center justify-center shrink-0`}>
                      <Icon size={18} className="text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{action.label}</p>
                      <p className="text-xs text-gray-500">{action.sublabel}</p>
                    </div>
                    <ChevronRight size={16} className="text-gray-400 ml-auto shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wallet snippet */}
          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-3xl border border-blue-100 p-6">
            <h3 className="text-sm font-bold text-gray-500 mb-1 uppercase tracking-wider">Wallet Balance</h3>
            <div className="text-3xl font-black text-gray-900 mb-4">₹{wallet?.balance || 0}</div>
            <Button
              fullWidth
              size="sm"
              onClick={() => navigate("/employer/wallet")}
              className="bg-blue-600 hover:bg-blue-700 shadow-sm shadow-blue-500/30"
            >
              <Plus size={16} /> Add Money
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
