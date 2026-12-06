import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  X,
  FileText,
  User,
  Clock,
  Sparkles,
  MapPin,
  Briefcase,
  AlertTriangle,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import { resolveProfileImageUrl } from "../../utils/imageUrl.js";

function RejectModal({ worker, onConfirm, onClose }) {
  const [remarks, setRemarks] = useState("");

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-3xl p-6 w-full max-w-md shadow-2xl text-slate-900"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h3 className="font-black text-base text-slate-900">Reject Verification</h3>
            <p className="text-xs text-slate-500">{worker?.fullName || worker?.user?.phone}</p>
          </div>
        </div>

        <p className="text-xs text-slate-500 mb-3">
          Specify why the KYC or profile documents were rejected. This note will be sent to the worker.
        </p>

        <textarea
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="e.g. Aadhaar photo unclear, skill certificate missing, details mismatch..."
          rows={3}
          className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none focus:bg-white focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15 resize-none mb-4"
        />

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => remarks.trim() && onConfirm(remarks)}
            disabled={!remarks.trim()}
            className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors shadow-sm"
          >
            Confirm Rejection
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function AdminVerifications() {
  const [workers, setWorkers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [rejectModalWorker, setRejectModalWorker] = useState(null);
  const [filterQuery, setFilterQuery] = useState("");
  const [showAllWorkers, setShowAllWorkers] = useState(true);

  const fetchWorkers = async () => {
    setIsLoading(true);
    try {
      const response = await api.get(`/admin/workers/pending${showAllWorkers ? "?includeAll=true" : ""}`);
      const list = response.data?.data?.workers || response.data?.workers || [];
      setWorkers(list);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load verification queue");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkers();
  }, [showAllWorkers]);

  const handleVerify = async (workerId, status, remarks = "") => {
    try {
      await api.patch(`/admin/workers/${workerId}/verify`, { status, remarks });
      toast.success(`Worker marked as ${status}`);
      setWorkers((prev) => prev.filter((w) => (w.id || w._id) !== workerId));
      setRejectModalWorker(null);
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Verification action failed");
    }
  };

  const filteredWorkers = workers.filter((w) => {
    const q = filterQuery.toLowerCase();
    const name = (w.fullName || "").toLowerCase();
    const phone = (w.user?.phone || "").toLowerCase();
    const skill = (w.primarySkill?.name || w.customCategory || "").toLowerCase();
    return name.includes(q) || phone.includes(q) || skill.includes(q);
  });

  return (
    <div className="space-y-6">
      <AnimatePresence>
        {rejectModalWorker && (
          <RejectModal
            worker={rejectModalWorker}
            onConfirm={(remarks) =>
              handleVerify(rejectModalWorker.id || rejectModalWorker._id, "rejected", remarks)
            }
            onClose={() => setRejectModalWorker(null)}
          />
        )}
      </AnimatePresence>

      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Verification Queue
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
              {workers.length} Pending
            </span>
          </div>
          <p className="text-slate-500 text-sm mt-1">
            Review worker identities, skill credentials, and activate platform privileges.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setShowAllWorkers(true)}
              className={`px-3 py-1.5 rounded-lg transition-colors ${showAllWorkers ? "bg-white text-blue-700 shadow-xs" : "text-slate-600"}`}
            >
              All Workers
            </button>
            <button
              type="button"
              onClick={() => setShowAllWorkers(false)}
              className={`px-3 py-1.5 rounded-lg transition-colors ${!showAllWorkers ? "bg-white text-blue-700 shadow-xs" : "text-slate-600"}`}
            >
              Pending Only
            </button>
          </div>
          <div className="relative flex-1 sm:w-64">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Search worker or skill..."
              className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-blue-500"
            />
          </div>

          <button
            onClick={fetchWorkers}
            className="p-2.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-slate-600 transition-colors"
            title="Refresh"
          >
            <RefreshCw size={16} className={isLoading ? "animate-spin text-blue-600" : ""} />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 text-xs font-semibold">Loading verification requests...</p>
        </div>
      ) : filteredWorkers.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-20 bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm"
        >
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-4 text-emerald-600">
            <Sparkles size={24} />
          </div>
          <h3 className="text-lg font-black text-slate-900 mb-1">Queue is Completely Clear</h3>
          <p className="text-slate-500 text-xs max-w-sm mx-auto">
            All submitted profiles have been verified. New worker applications will automatically appear here.
          </p>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredWorkers.map((worker, i) => {
            const workerId = worker.id || worker._id;
            return (
              <motion.div
                key={workerId}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm flex flex-col justify-between hover:border-blue-200 transition-all duration-200"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                        {resolveProfileImageUrl(worker.photoUrl || worker.selfieUrl) ? (
                          <img
                            src={resolveProfileImageUrl(worker.photoUrl || worker.selfieUrl)}
                            alt="Worker"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User size={22} className="text-slate-400" />
                        )}
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 text-base">
                          {worker.fullName || "Unnamed Worker"}
                        </h4>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {worker.user?.phone || worker.phone || "No phone"}
                        </p>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                      Pending
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 space-y-2.5 mb-5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium flex items-center gap-1.5">
                        <Briefcase size={14} className="text-blue-600" /> Primary Skill:
                      </span>
                      <span className="font-bold text-slate-800">
                        {worker.primarySkill?.name || worker.customCategory || "General Labor"}
                      </span>
                    </div>

                    {worker.locationCity && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-medium flex items-center gap-1.5">
                          <MapPin size={14} className="text-orange-500" /> Location:
                        </span>
                        <span className="font-bold text-slate-800">
                          {worker.locationCity}, {worker.locationState || "India"}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium flex items-center gap-1.5">
                        <Clock size={14} className="text-indigo-500" /> Experience:
                      </span>
                      <span className="font-bold text-slate-800">
                        {worker.experienceYears ? `${worker.experienceYears} Years` : "Entry Level"}
                      </span>
                    </div>

                    {worker.resumeUrl && (
                      <div className="pt-1 border-t border-slate-200">
                        <a
                          href={worker.resumeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-blue-600 hover:underline font-bold"
                        >
                          <FileText size={13} /> View Uploaded Credentials
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => setRejectModalWorker(worker)}
                    className="flex-1 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <X size={15} /> Reject
                  </button>
                  <button
                    onClick={() => handleVerify(workerId, "verified")}
                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all"
                  >
                    <Check size={15} /> Approve & Verify
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
