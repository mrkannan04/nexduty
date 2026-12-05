import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import { Briefcase, Plus, Clock, MapPin, Search, ArrowRight, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import { useSocket } from "../../hooks/useSocket.js";

export default function WorkTickets() {
  const navigate = useNavigate();
  const socket = useSocket();
  const [jobs, setJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [deletingId, setDeletingId] = useState(null);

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
    socket.on("job:status-changed", refresh);
    return () => socket.off("job:status-changed", refresh);
  }, [socket]);

  const handleDeleteJob = async (jobId, title) => {
    if (!window.confirm(`Delete posted job "${title || "Work Ticket"}"?`)) return;
    setDeletingId(jobId);
    try {
      await api.delete(`/jobs/${jobId}`);
      setJobs((prev) => prev.filter((j) => (j.id || j._id) !== jobId));
      toast.success("Posted job deleted");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete job");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredJobs = jobs.filter((job) => {
    if (filter === "all") return true;
    if (filter === "active") return ["pending", "accepted", "started"].includes(job.status);
    if (filter === "completed") return ["completed", "cancelled", "rejected"].includes(job.status);
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 font-sans">Work Tickets</h1>
          <p className="text-gray-500 text-sm mt-1">Track active bookings, create tickets, and manage payments.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => navigate("/employer/jobs/new")} className="bg-orange-500 hover:bg-orange-600 shadow-lg shadow-orange-500/20">
            <Plus size={18} /> Post a Job
          </Button>
          <Button variant="secondary" onClick={() => navigate("/employer/search")}>
            <Search size={16} /> Find Workers
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 bg-gray-100 p-1.5 rounded-2xl w-full max-w-xs">
        {["all", "active", "completed"].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`flex-1 py-2 text-xs font-bold rounded-xl capitalize transition-all duration-200 ${filter === tab ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-900"
              }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center py-20">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-500 font-medium">Loading work tickets...</p>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-gray-100">
          <div className="text-5xl mb-4">🎫</div>
          <h3 className="text-xl font-bold text-gray-900 mb-1">No Tickets Found</h3>
          <p className="text-gray-500 max-w-xs mx-auto text-sm mb-6">
            You haven't booked any workers yet. Find a worker nearby to get started.
          </p>
          <Button onClick={() => navigate("/employer/search")} size="sm" className="bg-blue-600 hover:bg-blue-700">
            Search Workers
          </Button>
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
                        <span className="text-[10px] font-black tracking-widest text-blue-500 uppercase">
                          {job.jobId}
                        </span>
                        <h3 className="font-bold text-gray-900 text-lg mt-0.5">{job.title}</h3>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${job.status === "pending"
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
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Total Budget</span>
                      <span className="text-xl font-black text-gray-900">₹{job.budget}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {["pending", "accepted", "started"].includes(job.status) ? (
                        <Button
                          size="sm"
                          className="bg-blue-600 hover:bg-blue-700"
                          onClick={() => navigate(`/employer/jobs/track/${jId}`)}
                        >
                          {job.status === "pending" ? "Live Radar" : "Track Live"} <ArrowRight size={16} />
                        </Button>
                      ) : (
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/employer/jobs/detail/${jId}`)}>
                          View Details
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteJob(jId, job.title)}
                        disabled={deletingId === jId}
                        title="Delete posted job"
                        className="p-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70 transition-colors disabled:opacity-50"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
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
