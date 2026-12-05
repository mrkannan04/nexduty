import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Ban, CheckCircle, User, Phone, Calendar,
  ChevronLeft, ChevronRight, X, AlertTriangle
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";

function BanModal({ user, onConfirm, onClose }) {
  const [reason, setReason] = useState("");
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl"
      >
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 bg-rose-100 rounded-xl flex items-center justify-center">
            <Ban size={20} className="text-rose-600" />
          </div>
          <div>
            <h3 className="font-black text-slate-900">Ban User</h3>
            <p className="text-xs text-slate-500">{user?.phone}</p>
          </div>
        </div>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason for ban (required)..."
          rows={3}
          className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 resize-none"
        />
        <div className="flex gap-3 mt-4">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={() => reason.trim() && onConfirm(reason)}
            disabled={!reason.trim()}
            className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-xl text-sm font-bold text-white transition-colors"
          >
            Confirm Ban
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [bannedFilter, setBannedFilter] = useState("");
  const [banModal, setBanModal] = useState(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: 15 });
      if (search) params.append("search", search);
      if (roleFilter) params.append("role", roleFilter);
      if (bannedFilter) params.append("isBanned", bannedFilter);

      const res = await api.get(`/admin/users?${params}`);
      setUsers(res.data.data.users);
      setTotal(res.data.data.total);
      setTotalPages(res.data.data.totalPages || 1);
    } catch (err) {
      toast.error("Failed to load users");
    } finally {
      setIsLoading(false);
    }
  }, [page, search, roleFilter, bannedFilter]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleBan = async (userId, reason) => {
    try {
      await api.patch(`/admin/users/${userId}/ban`, { reason });
      toast.success("User banned");
      setBanModal(null);
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to ban user");
    }
  };

  const handleUnban = async (userId) => {
    try {
      await api.patch(`/admin/users/${userId}/unban`);
      toast.success("User unbanned");
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to unban user");
    }
  };

  const roleColors = {
    ready2work: "bg-blue-50 text-blue-700 border-blue-200",
    give2work: "bg-purple-50 text-purple-700 border-purple-200",
    admin: "bg-red-50 text-red-700 border-red-200",
  };

  return (
    <div className="space-y-5">
      <AnimatePresence>
        {banModal && (
          <BanModal
            user={banModal}
            onConfirm={(reason) => handleBan(banModal.id, reason)}
            onClose={() => setBanModal(null)}
          />
        )}
      </AnimatePresence>

      <div>
        <h1 className="text-2xl font-black text-slate-900">User Management</h1>
        <p className="text-slate-500 text-sm mt-1">
          {total.toLocaleString()} total users
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by phone or email..."
            className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
          className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500 bg-white"
        >
          <option value="">All Roles</option>
          <option value="ready2work">Workers</option>
          <option value="give2work">Employers</option>
          <option value="admin">Admin</option>
        </select>
        <select
          value={bannedFilter}
          onChange={(e) => { setBannedFilter(e.target.value); setPage(1); }}
          className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500 bg-white"
        >
          <option value="">All Status</option>
          <option value="false">Active</option>
          <option value="true">Banned</option>
        </select>
        {(search || roleFilter || bannedFilter) && (
          <button
            onClick={() => { setSearch(""); setRoleFilter(""); setBannedFilter(""); setPage(1); }}
            className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-sm font-medium text-slate-600 flex items-center gap-1.5 transition-colors"
          >
            <X size={14} /> Clear
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-16">
            <User size={40} className="mx-auto text-slate-300 mb-3" />
            <p className="text-slate-500 font-semibold">No users found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  {["User", "Roles", "Status", "Joined", "Actions"].map((h) => (
                    <th
                      key={h}
                      className="text-left text-xs font-black text-slate-500 uppercase tracking-wider px-4 py-3"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                <AnimatePresence>
                  {users.map((user, i) => (
                    <motion.tr
                      key={user.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.04 }}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0">
                            <span className="text-white text-xs font-bold">{user.phone?.slice(-2)}</span>
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {user.workerProfile?.fullName || user.employerProfile?.fullName || "—"}
                            </p>
                            <p className="text-xs text-slate-500 flex items-center gap-1">
                              <Phone size={10} /> {user.phone}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {user.roles?.length > 0 ? (
                            user.roles.map((r) => (
                              <span
                                key={r}
                                className={`px-2 py-0.5 text-xs font-bold rounded-lg border ${
                                  roleColors[r] || "bg-slate-50 text-slate-700 border-slate-200"
                                }`}
                              >
                                {r === "ready2work" ? "Worker" : r === "give2work" ? "Employer" : r}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">No role</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold ${
                            user.isBanned ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {user.isBanned ? (
                            <><AlertTriangle size={10} /> Banned</>
                          ) : (
                            <><CheckCircle size={10} /> Active</>
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="text-xs text-slate-500 flex items-center gap-1">
                          <Calendar size={10} />
                          {new Date(user.createdAt).toLocaleDateString("en-IN")}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {user.isBanned ? (
                          <button
                            onClick={() => handleUnban(user.id)}
                            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                          >
                            <CheckCircle size={12} /> Unban
                          </button>
                        ) : (
                          <button
                            onClick={() => setBanModal(user)}
                            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                          >
                            <Ban size={12} /> Ban
                          </button>
                        )}
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-2 border border-slate-200 rounded-xl disabled:opacity-40 hover:bg-slate-50 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="p-2 border border-slate-200 rounded-xl disabled:opacity-40 hover:bg-slate-50 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
