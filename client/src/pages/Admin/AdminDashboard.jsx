import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { motion } from "framer-motion";
import {
  Users, Briefcase, Wallet, TrendingUp, Shield, AlertTriangle,
  CheckCircle, Clock, ArrowUpRight, Activity, Zap
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";

function AnimatedNumber({ value, prefix = "", suffix = "" }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef(null);

  useEffect(() => {
    const numVal = typeof value === "number" ? value : parseFloat(String(value).replace(/[^0-9.]/g, "")) || 0;
    let start = 0;
    const duration = 1200;
    const step = (timestamp) => {
      if (!ref.current) return;
      if (!start) start = timestamp;
      const progress = Math.min((timestamp - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(numVal * eased));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [value]);

  return <span ref={ref}>{prefix}{display.toLocaleString()}{suffix}</span>;
}

const StatCard = ({ label, value, icon: Icon, color, bgColor, change, delay = 0 }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay, duration: 0.5 }}
    className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm hover:shadow-md transition-all duration-300 group"
  >
    <div className="flex items-start justify-between mb-4">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${bgColor}`}>
        <Icon size={20} className={color} />
      </div>
      {change !== undefined && (
        <div className="flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg">
          <ArrowUpRight size={12} />
          {change}%
        </div>
      )}
    </div>
    <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">{label}</p>
    <h3 className="text-2xl font-black text-slate-900">
      <AnimatedNumber
        value={typeof value === "string" && value.startsWith("₹") ? parseFloat(value.slice(1)) : value}
        prefix={typeof value === "string" && value.startsWith("₹") ? "₹" : ""}
      />
    </h3>
  </motion.div>
);

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await api.get("/admin/stats");
        setStats(response.data.data);
      } catch (error) {
        console.error(error);
        toast.error("Failed to load platform stats");
        // Fallback demo data
        setStats({
          totalWorkers: 0, totalEmployers: 0, totalJobs: 0,
          totalVolume: 0, pendingVerifications: 0, openComplaints: 0,
          completedJobs: 0, totalUsers: 0,
        });
      } finally {
        setIsLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-4">
          <div
            className="w-12 h-12 border-blue-500 border-t-transparent rounded-full animate-spin"
            style={{ borderWidth: 3, borderStyle: "solid" }}
          />
          <p className="text-slate-500 text-sm font-medium">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  const statCards = [
    { label: "Total Workers", value: stats?.totalWorkers || 0, icon: Users, color: "text-blue-600", bgColor: "bg-blue-50", delay: 0.1 },
    { label: "Total Employers", value: stats?.totalEmployers || 0, icon: Briefcase, color: "text-indigo-600", bgColor: "bg-indigo-50", delay: 0.15 },
    { label: "Active Users", value: stats?.totalUsers || 0, icon: Activity, color: "text-violet-600", bgColor: "bg-violet-50", delay: 0.2 },
    { label: "Platform Volume", value: `₹${stats?.totalVolume || 0}`, icon: Wallet, color: "text-emerald-600", bgColor: "bg-emerald-50", delay: 0.25 },
    { label: "Total Jobs", value: stats?.totalJobs || 0, icon: TrendingUp, color: "text-amber-600", bgColor: "bg-amber-50", delay: 0.3 },
    { label: "Completed Jobs", value: stats?.completedJobs || 0, icon: CheckCircle, color: "text-teal-600", bgColor: "bg-teal-50", delay: 0.35 },
    { label: "Pending Verifications", value: stats?.pendingVerifications || 0, icon: Clock, color: "text-orange-600", bgColor: "bg-orange-50", delay: 0.4 },
    { label: "Open Complaints", value: stats?.openComplaints || 0, icon: AlertTriangle, color: "text-rose-600", bgColor: "bg-rose-50", delay: 0.45 },
  ];

  const completionPct =
    stats?.totalJobs > 0 ? Math.round((stats.completedJobs / stats.totalJobs) * 100) : 0;

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-2xl font-black text-slate-900">Platform Overview</h1>
          <p className="text-slate-500 text-sm mt-1">Live statistics and performance metrics for NexDuty.</p>
        </div>
        <motion.div
          animate={{ opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl"
        >
          <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
          <span className="text-xs font-bold text-emerald-700">Live</span>
        </motion.div>
      </motion.div>

      {/* Database persistence warning on serverless deployments when DATABASE_URL is missing */}
      {stats && stats.dbConnected === false && !import.meta.env.DEV && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-3 text-amber-900">
          <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm space-y-1">
            <p className="font-black">Database Not Connected (Ephemeral In-Memory Fallback Active)</p>
            <p className="text-amber-800">
              In Vercel production, data resets across requests unless a PostgreSQL <code>DATABASE_URL</code> (such as Neon Postgres from Vercel Storage) is added in Vercel Environment Variables and redeployed.
            </p>
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card, idx) => (
          <StatCard key={idx} {...card} />
        ))}
      </div>

      {/* Alert Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm relative overflow-hidden"
        >
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-5">
              <div className="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center">
                <Zap size={16} className="text-blue-600" />
              </div>
              <h3 className="font-bold text-base text-slate-900">Platform Health</h3>
            </div>
            <div className="space-y-3">
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-slate-600">System Status</span>
                  <span className="text-xs text-emerald-600 font-bold">Online</span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "100%" }}
                    transition={{ delay: 0.4, duration: 0.8 }}
                    className="h-full bg-emerald-500 rounded-full"
                  />
                </div>
              </div>
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-slate-600">Job Completion Rate</span>
                  <span className="text-xs text-blue-600 font-bold">{completionPct}%</span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${completionPct}%` }}
                    transition={{ delay: 0.5, duration: 0.8 }}
                    className="h-full bg-blue-500 rounded-full"
                  />
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55 }}
          className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm"
        >
          <div className="flex items-center gap-2 mb-5">
            <div className="w-8 h-8 bg-rose-50 rounded-lg flex items-center justify-center">
              <Shield size={16} className="text-rose-500" />
            </div>
            <h3 className="font-bold text-base text-slate-900">Quick Actions</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Review Workers", to: "/admin/verifications", color: "bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-100", icon: "👤" },
              { label: "View Complaints", to: "/admin/complaints", color: "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-100", icon: "🚨" },
              { label: "Manage Users", to: "/admin/users", color: "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-100", icon: "⚙️" },
              { label: "AI Insights", to: "/admin/insights", color: "bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-100", icon: "📊" },
            ].map((action, i) => (
              <motion.button
                key={i}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate(action.to)}
                className={`p-3.5 rounded-xl text-xs font-bold flex flex-col items-center gap-1.5 transition-colors ${action.color}`}
              >
                <span className="text-xl">{action.icon}</span>
                {action.label}
              </motion.button>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
