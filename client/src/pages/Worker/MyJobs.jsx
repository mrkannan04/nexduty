import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import { Briefcase, Clock, MapPin, Check, X, ShieldAlert, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import { useSocket } from "../../hooks/useSocket.js";

export default function MyJobs() {
  const navigate = useNavigate();
  const socket = useSocket();
  const [jobs, setJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState("all"); // "all" | "pending" | "active" | "completed"

  const fetchJobs = async () => {
    setIsLoading(true);
    try {
      const response = await api.get("/jobs");
      setJobs(response.data.data.jobs || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load jobs");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => fetchJobs();
    socket.on("job:new-request", refresh);
    socket.on("job:status-changed", refresh);
    return () => {
      socket.off("job:new-request", refresh);
      socket.off("job:status-changed", refresh);
    };
  }, [socket]);

  const handleAccept = async (jobId) => {
    try {
      await api.patch(`/jobs/${jobId}/accept`);
      toast.success("Job accepted! Opening tracker...");
      navigate(`/worker/jobs/active/${jobId}`);
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to accept job");
    }
  };

  const handleDecline = async (jobId) => {
    try {
      await api.patch(`/jobs/${jobId}/cancel`, { cancellationReason: "Declined by worker" });
      toast.success("Job declined");
      fetchJobs();
    } catch (error) {
      console.error(error);
      toast.error("Failed to decline job");
    }
  };

  const filteredJobs = jobs.filter((job) => {
    if (filter === "all") return true;
    if (filter === "pending") return job.status === "pending";
    if (filter === "active") return ["accepted", "started"].includes(job.status);
    if (filter === "completed") return ["completed", "cancelled", "rejected"].includes(job.status);
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-gray-900 font-sans">My Work Tickets</h1>
        <p className="text-gray-500 text-sm mt-1">Manage your active bookings and incoming requests.</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 bg-gray-100 p-1.5 rounded-2xl w-full max-w-md">
        {["all", "pending", "active", "completed"].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`flex-1 py-2 text-xs font-bold rounded-xl capitalize transition-all duration-200 ${
              filter === tab ? "bg-white text-orange-600 shadow-sm" : "text-gray-500 hover:text-gray-900"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center py-20">
          <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-500 font-medium">Loading your tickets...</p>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-gray-100">
          <div className="text-5xl mb-4">📋</div>
          <h3 className="text-xl font-bold text-gray-900 mb-1">No Jobs Found</h3>
          <p className="text-gray-500 max-w-xs mx-auto text-sm">
            There are no jobs in this category right now.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AnimatePresence mode="popLayout">
            {filteredJobs.map((job) => {
              const jId = job.id || job._id;
              return (
              <motion.div
                key={jId}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-black tracking-widest text-orange-500 uppercase">
                        {job.jobId}
                      </span>
                      <h3 className="font-bold text-gray-900 text-lg mt-0.5">{job.title}</h3>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                        job.status === "pending"
                          ? "bg-amber-50 text-amber-600"
                          : ["accepted", "started"].includes(job.status)
                          ? "bg-blue-50 text-blue-600"
                          : job.status === "completed"
                          ? "bg-green-50 text-green-600"
                          : "bg-red-50 text-red-600"
                      }`}
                    >
                      {job.status}
                    </span>
                  </div>

                  <p className="text-sm text-gray-500 line-clamp-2">{job.description}</p>

                  <div className="space-y-2 text-xs text-gray-500 pt-2">
                    <div className="flex items-center gap-2">
                      <MapPin size={14} className="text-gray-400" />
                      <span className="truncate">{job.location?.address || "Work Site"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock size={14} className="text-gray-400" />
                      <span>
                        {job.workDate ? new Date(job.workDate).toLocaleDateString() : "Today"} at {job.startTime} ({job.duration})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-gray-50 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Payout</span>
                    <span className="text-xl font-black text-gray-900">₹{job.budget}</span>
                  </div>

                  {job.status === "pending" ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleDecline(jId)}
                        className="p-2.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl transition-colors"
                      >
                        <X size={18} />
                      </button>
                      <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => handleAccept(jId)}>
                        <Check size={16} /> Accept
                      </Button>
                    </div>
                  ) : ["accepted", "started"].includes(job.status) ? (
                    <Button
                      size="sm"
                      className="bg-orange-500 hover:bg-orange-600"
                      onClick={() => navigate(`/worker/jobs/active/${jId}`)}
                    >
                      Open Tracker <ArrowRight size={16} />
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/worker/jobs/detail/${jId}`)}>
                      View Details
                    </Button>
                  )}
                </div>
              </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
