import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  CheckCircle,
  Clock,
  Phone,
  Check,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";

function ResolveModal({ complaint, onConfirm, onClose }) {
  const [resolveNote, setResolveNote] = useState("");
  const [unbanUser, setUnbanUser] = useState(Boolean(complaint?.isAppeal));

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
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <CheckCircle size={20} />
          </div>
          <div>
            <h3 className="font-black text-base text-slate-900">
              {complaint?.isAppeal ? "Review Ban Appeal" : "Resolve Complaint"}
            </h3>
            <p className="text-xs text-slate-500 truncate max-w-xs">
              {complaint?.subject || complaint?.reason}
            </p>
          </div>
        </div>

        {complaint?.isAppeal && complaint?.banReason && (
          <div className="mb-3 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            <span className="font-bold block">Original Ban Reason:</span>
            {complaint.banReason}
          </div>
        )}

        <p className="text-xs text-slate-500 mb-3">
          Add a resolution note or action taken for platform audit records.
        </p>

        <textarea
          value={resolveNote}
          onChange={(e) => setResolveNote(e.target.value)}
          placeholder="e.g. Verified appeal details, account restored / resolved per company policy..."
          rows={3}
          className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 resize-none mb-4"
        />

        {complaint?.userId && (
          <label className="flex items-center gap-2.5 mb-4 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={unbanUser}
              onChange={(e) => setUnbanUser(e.target.checked)}
              className="w-4 h-4 accent-emerald-600 rounded"
            />
            <span className="text-xs font-bold text-emerald-900">
              Unban user account upon resolving
            </span>
          </label>
        )}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(resolveNote, unbanUser)}
            className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-colors shadow-sm"
          >
            {unbanUser ? "Resolve & Unban User" : "Mark as Resolved"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function AdminComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [resolveModalItem, setResolveModalItem] = useState(null);

  const fetchComplaints = async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/admin/complaints");
      const list = res.data?.data?.complaints || res.data?.complaints || [];
      setComplaints(list);
    } catch (err) {
      toast.error("Failed to load complaints");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, []);

  const handleResolve = async (id, resolveNote, unbanUser = false) => {
    try {
      await api.put(`/admin/complaints/${id}/resolve`, { resolveNote, unbanUser });
      setComplaints((prev) =>
        prev.map((c) =>
          (c.id || c._id) === id
            ? { ...c, status: "resolved", resolveNote }
            : c
        )
      );
      toast.success(unbanUser ? "Appeal resolved & user unbanned!" : "Complaint resolved successfully");
      setResolveModalItem(null);
    } catch (err) {
      toast.error("Failed to resolve complaint");
    }
  };

  const filteredData = complaints.filter((c) => {
    const title = (c.subject || c.reason || "").toLowerCase();
    const desc = (c.description || c.details || "").toLowerCase();
    const phone = (c.userPhone || c.filedByUser?.phone || c.user?.phone || "").toLowerCase();
    const q = search.toLowerCase();

    const matchesSearch = title.includes(q) || desc.includes(q) || phone.includes(q);

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "open" && c.status !== "resolved") ||
      (statusFilter === "resolved" && c.status === "resolved");

    return matchesSearch && matchesStatus;
  });

  const openCount = complaints.filter((c) => c.status !== "resolved").length;

  return (
    <div className="space-y-6">
      <AnimatePresence>
        {resolveModalItem && (
          <ResolveModal
            complaint={resolveModalItem}
            onConfirm={(note, unbanUser) =>
              handleResolve(resolveModalItem.id || resolveModalItem._id, note, unbanUser)
            }
            onClose={() => setResolveModalItem(null)}
          />
        )}
      </AnimatePresence>

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Complaints & Disputes
            </h1>
            {openCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                {openCount} Open
              </span>
            )}
          </div>
          <p className="text-slate-500 text-sm mt-1">
            Track user grievances, dispute escalations, and resolution status.
          </p>
        </div>

        <button
          onClick={fetchComplaints}
          className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-700 transition-colors"
        >
          <RefreshCw size={14} className={isLoading ? "animate-spin text-blue-600" : ""} />
          <span>Refresh List</span>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-2xl w-fit">
          {[
            { id: "all", label: "All Grievances" },
            { id: "open", label: `Active (${openCount})` },
            { id: "resolved", label: "Resolved" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                statusFilter === tab.id
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search complaint, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Complaints List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-slate-500 text-xs font-semibold">Loading complaint records...</p>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="text-center py-20 bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm">
            <CheckCircle size={36} className="mx-auto text-emerald-500 mb-3" />
            <h3 className="text-lg font-black text-slate-900 mb-1">No Complaints Found</h3>
            <p className="text-slate-500 text-xs">
              No matching complaints under current status or search filter.
            </p>
          </div>
        ) : (
          filteredData.map((complaint, i) => {
            const complaintId = complaint.id || complaint._id;
            const isResolved = complaint.status === "resolved";

            return (
              <motion.div
                key={complaintId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className={`bg-white border rounded-2xl p-5 shadow-sm flex flex-col md:flex-row gap-4 items-start md:items-center justify-between transition-all ${
                  isResolved ? "border-slate-200/60 opacity-85" : "border-slate-200 hover:border-blue-200"
                }`}
              >
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                        isResolved
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-rose-50 text-rose-700 border border-rose-200"
                      }`}
                    >
                      {isResolved ? "Resolved" : "Open Dispute"}
                    </span>
                    {complaint.isAppeal && (
                      <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                        Ban Appeal
                      </span>
                    )}

                    <span className="text-xs text-slate-500 flex items-center gap-1 font-mono">
                      <Clock size={11} />
                      {new Date(complaint.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-base leading-snug">
                    {complaint.subject || complaint.reason}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                    {complaint.description || complaint.details}
                  </p>

                  <div className="pt-1 flex items-center gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1 font-mono text-slate-600">
                      <Phone size={12} className="text-blue-600" />
                      {complaint.userPhone || complaint.filedByUser?.phone || complaint.user?.phone || "Registered User"}
                    </span>
                    {complaint.resolveNote && (
                      <span className="text-emerald-700 text-xs italic font-medium">
                        Resolution: {complaint.resolveNote}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 self-end md:self-center">
                  {!isResolved ? (
                    <button
                      onClick={() => setResolveModalItem(complaint)}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 transition-all"
                    >
                      <Check size={14} />
                      <span>Resolve</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-bold px-3 py-1.5 bg-emerald-50 rounded-xl border border-emerald-200">
                      <CheckCircle size={14} />
                      <span>Completed</span>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
}
