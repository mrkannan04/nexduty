import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, Check, CheckCheck, Trash2, Briefcase, Wallet, Shield, MessageSquare, Zap } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router";
import { useSelector } from "react-redux";
import { selectActiveRole } from "../../redux/slices/authSlice.js";
import { useSocket } from "../../hooks/useSocket.js";
import * as notifApi from "../../api/notification.js";
import { acceptJob } from "../../api/job.js";
import Button from "../../components/common/Button.jsx";

const TYPE_CONFIG = {
  job: { icon: Briefcase, color: "text-blue-500", bg: "bg-blue-50" },
  payment: { icon: Wallet, color: "text-green-500", bg: "bg-green-50" },
  verification: { icon: Shield, color: "text-orange-500", bg: "bg-orange-50" },
  message: { icon: MessageSquare, color: "text-purple-500", bg: "bg-purple-50" },
  system: { icon: Zap, color: "text-gray-500", bg: "bg-gray-50" },
};

export default function NotificationsPage() {
  const navigate = useNavigate();
  const activeRole = useSelector(selectActiveRole);
  const socket = useSocket();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const fetchNotifications = async (pg = 1) => {
    try {
      const res = await notifApi.getNotifications({ page: pg, limit: 20 });
      const { notifications: data, unreadCount: uc, pagination } = res.data.data;
      if (pg === 1) {
        setNotifications(data);
      } else {
        setNotifications((prev) => [...prev, ...data]);
      }
      setUnreadCount(uc);
      setHasMore(pagination.page < pagination.pages);
      setPage(pg);
    } catch (err) {
      toast.error("Failed to load notifications");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchNotifications(1); }, []);

  useEffect(() => {
    if (!socket) return;
    const onNew = ({ notification }) => {
      if (!notification) return;
      setNotifications((prev) => [notification, ...prev]);
      if (!notification.isRead) setUnreadCount((c) => c + 1);
    };
    socket.on("notification:new", onNew);
    return () => socket.off("notification:new", onNew);
  }, [socket]);

  const handleMarkRead = async (id) => {
    try {
      await notifApi.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch { toast.error("Failed to mark as read"); }
  };

  const handleMarkAllRead = async () => {
    try {
      await notifApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      toast.success("All notifications marked as read");
    } catch { toast.error("Failed to mark all as read"); }
  };

  const handleDelete = async (id) => {
    try {
      await notifApi.deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      toast.success("Notification deleted");
    } catch { toast.error("Failed to delete notification"); }
  };

  const handleDeleteAll = async () => {
    try {
      await notifApi.deleteAllNotifications();
      setNotifications([]);
      setUnreadCount(0);
      toast.success("All notifications cleared");
    } catch { toast.error("Failed to clear notifications"); }
  };

  const handleAcceptJob = async (notification) => {
    try {
      await acceptJob(notification.data?.jobId);
      await notifApi.markRead(notification._id);
      setNotifications((prev) =>
        prev.map((item) => (item._id === notification._id ? { ...item, isRead: true } : item))
      );
      setUnreadCount((count) => Math.max(0, count - 1));
      toast.success("Job accepted successfully!");
      navigate("/worker/jobs");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to accept job");
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <Bell size={22} className="text-orange-500" />
            Notifications
            {unreadCount > 0 && (
              <span className="ml-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-500 text-white">
                {unreadCount}
              </span>
            )}
          </h1>
          <p className="text-gray-500 text-sm mt-1">Stay updated with your activity</p>
        </div>
        {notifications.length > 0 && (
          <div className="flex gap-2">
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded-xl transition-colors"
              >
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
            <button
              onClick={handleDeleteAll}
              className="flex items-center gap-1.5 text-xs font-semibold text-red-500 hover:bg-red-50 px-3 py-1.5 rounded-xl transition-colors"
            >
              <Trash2 size={14} /> Clear all
            </button>
          </div>
        )}
      </div>

      {/* List */}
      {notifications.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-20 bg-white rounded-3xl border border-gray-100"
        >
          <div className="text-6xl mb-4">🔔</div>
          <h3 className="text-xl font-bold text-gray-900 mb-2">All caught up!</h3>
          <p className="text-gray-500">No notifications yet. We'll let you know when something happens.</p>
        </motion.div>
      ) : (
        <div className="bg-white rounded-3xl border border-gray-100 overflow-hidden">
          <AnimatePresence>
            {notifications.map((n, idx) => {
              const cfg = TYPE_CONFIG[n.type] || TYPE_CONFIG.system;
              const Icon = cfg.icon;
              return (
                <motion.div
                  key={n._id}
                  layout
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ delay: idx * 0.03 }}
                  className={`flex items-start gap-4 p-4 border-b border-gray-50 last:border-0 transition-colors hover:bg-gray-50/50 ${!n.isRead ? "bg-orange-50/30" : ""}`}
                >
                  {/* Icon */}
                  <div className={`w-10 h-10 rounded-2xl ${cfg.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                    <Icon size={18} className={cfg.color} />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-sm font-semibold ${!n.isRead ? "text-gray-900" : "text-gray-600"}`}>
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <div className="w-2 h-2 rounded-full bg-orange-500 shrink-0 mt-1.5" />
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{n.body}</p>
                    <p className="text-[10px] text-gray-400 mt-1.5">
                      {new Date(n.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    {n.type === "job" && n.data?.jobId && (
                      <button
                        onClick={() => handleAcceptJob(n)}
                        className="px-2.5 py-1.5 rounded-xl bg-green-600 text-white text-xs font-semibold hover:bg-green-700 transition-colors"
                      >
                        Accept
                      </button>
                    )}
                    {n.type === "message" && (
                      <button
                        onClick={() => {
                          if (!n.isRead) handleMarkRead(n._id);
                          const base = activeRole === "give2work" ? "/employer" : "/worker";
                          navigate(`${base}/chat`, {
                            state: {
                              conversationId: n.data?.conversationId,
                              participantId: n.data?.senderId,
                            },
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700 transition-colors"
                      >
                        Reply
                      </button>
                    )}
                    {!n.isRead && (
                      <button
                        onClick={() => handleMarkRead(n._id)}
                        className="p-1.5 rounded-xl hover:bg-blue-50 text-blue-500 transition-colors"
                        title="Mark as read"
                      >
                        <Check size={14} />
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(n._id)}
                      className="p-1.5 rounded-xl hover:bg-red-50 text-red-400 transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Load more */}
          {hasMore && (
            <div className="p-4 text-center">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => fetchNotifications(page + 1)}
                className="text-gray-500"
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
