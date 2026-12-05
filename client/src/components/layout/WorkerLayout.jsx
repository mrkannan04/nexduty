import { useState, useEffect, useCallback, useRef } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router";
import { motion } from "framer-motion";
import {
  Home, Briefcase, Wallet, Award, User,
  Bell, MessageSquare, Settings, LogOut, Volume2, MapPin, Loader2,
} from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { logoutUser, selectCurrentUser } from "../../redux/slices/authSlice.js";
import { logout as logoutApi } from "../../api/auth.js";
import { getNotifications } from "../../api/notification.js";
import api from "../../api/axios.js";
import { useSocket } from "../../hooks/useSocket.js";
import InboundJobAlert from "../worker/InboundJobAlert.jsx";
import { unlockAudio, playAcceptChime } from "../../utils/soundAlert.js";
import { toast } from "sonner";

const NAV_ITEMS = [
  { icon: Home, label: "Home", path: "/worker/dashboard" },
  { icon: Briefcase, label: "Jobs", path: "/worker/jobs" },
  { icon: Wallet, label: "Earnings", path: "/worker/earnings" },
  { icon: Award, label: "Badges", path: "/worker/badges" },
  { icon: User, label: "Profile", path: "/worker/profile" },
];

const SIDEBAR_ITEMS = [
  ...NAV_ITEMS,
  { icon: MessageSquare, label: "Messages", path: "/worker/chat" },
  { icon: Settings, label: "Settings", path: "/worker/settings" },
];

export default function WorkerLayout() {
  const location = useLocation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(selectCurrentUser);
  const socket = useSocket();

  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [locStatus, setLocStatus] = useState({ syncing: false, label: "Detecting GPS..." });
  const socketRef = useRef(socket);
  const didInitialLocSyncRef = useRef(false);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  const syncWorkerLocation = useCallback(async (silent = true) => {
    if (!navigator.geolocation) {
      setLocStatus({ syncing: false, label: "GPS unavailable" });
      return;
    }
    setLocStatus((prev) => ({ ...prev, syncing: true }));
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        let city = "";
        let state = "";
        let address = "";
        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
          );
          const geo = await geoRes.json();
          const addr = geo.address || {};
          city = addr.city || addr.town || addr.village || addr.suburb || "";
          state = addr.state || "";
          address = geo.display_name || "";
        } catch {}

        try {
          await api.put("/worker/location", { lat, lng, city, state, address });
          if (socketRef.current) {
            socketRef.current.emit("worker:location-update", { lat, lng, city, state });
          }
          setLocStatus({
            syncing: false,
            label: city ? `${city} (Live GPS)` : `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
          });
          if (!silent) toast.success(`Live location updated${city ? ` (${city})` : ""}`);
        } catch {
          setLocStatus({ syncing: false, label: "GPS sync retry" });
        }
      },
      () => {
        setLocStatus({ syncing: false, label: "Enable GPS" });
        if (!silent) toast.error("Please allow browser location access so employers nearby can find you.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  // Auto-detect worker location once on login / layout mount
  useEffect(() => {
    if (didInitialLocSyncRef.current) return;
    didInitialLocSyncRef.current = true;
    syncWorkerLocation(true);
  }, [syncWorkerLocation]);

  // Fetch unread notification count on mount
  useEffect(() => {
    getNotifications({ limit: 1 })
      .then((res) => setUnreadNotifs(res.data.data.unreadCount || 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith("/worker/chat")) {
      setUnreadMessages(0);
    }
    if (location.pathname.startsWith("/worker/notifications")) {
      setUnreadNotifs(0);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!socket) return;

    const handleNewNotification = ({ notification }) => {
      if (!notification?.isRead) {
        setUnreadNotifs((prev) => prev + 1);
      }
      if (notification?.type === "message" && !location.pathname.startsWith("/worker/chat")) {
        playAcceptChime();
      }
    };

    const handleNewChatMessage = ({ conversationId, message, senderName }) => {
      if (!location.pathname.startsWith("/worker/chat")) {
        setUnreadMessages((prev) => prev + 1);
        const sender = senderName || message?.sender?.fullName || "Employer";
        const preview = message?.content || "Sent a message";
        toast.info(`💬 ${sender}: ${preview.slice(0, 60)}`, {
          action: {
            label: "Reply",
            onClick: () =>
              navigate("/worker/chat", {
                state: { conversationId, participantId: message?.senderId },
              }),
          },
        });
      }
    };

    socket.on("notification:new", handleNewNotification);
    socket.on("chat:new-message", handleNewChatMessage);
    return () => {
      socket.off("notification:new", handleNewNotification);
      socket.off("chat:new-message", handleNewChatMessage);
    };
  }, [socket, location.pathname, navigate]);

  const handleLogout = async () => {
    try {
      await logoutApi();
    } catch {}
    dispatch(logoutUser());
    navigate("/");
  };

  const initials = user?.fullName ? user.fullName[0].toUpperCase() : user?.phone?.slice(-4) || "WK";

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex">
      {/* ── Desktop Sidebar ──────────────────────────── */}
      <aside className="hidden md:flex flex-col w-64 fixed h-full bg-white border-r border-gray-100 z-10">
        {/* Logo */}
        <div className="p-6 flex items-center gap-2 mb-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-500/30">
            <span className="text-white font-bold text-sm">N</span>
          </div>
          <span className="text-xl font-black text-gray-900">NexDuty</span>
          <span className="ml-auto text-[9px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-600">WORKER</span>
        </div>

        <nav className="flex-1 px-4 space-y-1 overflow-y-auto">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-200 ${
                  isActive
                    ? "bg-orange-50 text-orange-600 font-semibold"
                    : "text-gray-500 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <Icon size={20} className={isActive ? "text-orange-500" : "text-gray-400"} />
                <span className="flex-1">{item.label}</span>
                {/* Unread badge on Messages */}
                {item.path === "/worker/chat" && unreadMessages > 0 && (
                  <span className="w-5 h-5 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadMessages > 9 ? "9+" : unreadMessages}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-100">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-3 w-full rounded-2xl text-red-500 hover:bg-red-50 transition-all duration-200 font-medium"
          >
            <LogOut size={20} />
            Logout
          </button>
        </div>
      </aside>

      {/* ── Main Content ─────────────────────────────── */}
      <main className="flex-1 md:ml-64 pb-20 md:pb-0">
        {/* Header */}
        <header className="h-16 bg-white border-b border-gray-100 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-10 shadow-sm">
          <h1 className="text-lg font-bold text-gray-900 md:hidden">NexDuty</h1>

          <div className="ml-auto flex items-center gap-2">
            {/* Live Auto-Detected Location Pill */}
            <button
              type="button"
              onClick={() => syncWorkerLocation(false)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition-colors border border-emerald-200/80"
              title="Auto-detected live GPS location for nearby employer discovery. Click to refresh."
            >
              {locStatus.syncing ? (
                <Loader2 size={13} className="animate-spin text-emerald-600" />
              ) : (
                <MapPin size={13} className="text-emerald-600" />
              )}
              <span className="max-w-[140px] truncate">{locStatus.label}</span>
            </button>

            {/* Sound Test & Autoplay Unlock Pill */}
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playAcceptChime();
                toast.success("Order alert ringtone sound enabled!");
              }}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-orange-50 hover:bg-orange-100 text-orange-600 text-xs font-bold transition-colors border border-orange-200/70"
              title="Enable & test incoming order alert sound"
            >
              <Volume2 size={14} />
              <span>Order Sound Ready</span>
            </button>

            {/* Notifications bell */}
            <Link
              to="/worker/notifications"
              className="relative w-10 h-10 rounded-2xl bg-gray-50 hover:bg-orange-50 flex items-center justify-center text-gray-500 hover:text-orange-500 transition-colors"
            >
              <Bell size={18} />
              {unreadNotifs > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 rounded-full text-white text-[9px] font-bold flex items-center justify-center border-2 border-white">
                  {unreadNotifs > 9 ? "9+" : unreadNotifs}
                </span>
              )}
            </Link>

            {/* Messages */}
            <Link
              to="/worker/chat"
              className="relative w-10 h-10 rounded-2xl bg-gray-50 hover:bg-orange-50 flex items-center justify-center text-gray-500 hover:text-orange-500 transition-colors"
            >
              <MessageSquare size={18} />
              {unreadMessages > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-orange-500 rounded-full text-white text-[9px] font-bold flex items-center justify-center border-2 border-white">
                  {unreadMessages > 9 ? "9+" : unreadMessages}
                </span>
              )}
            </Link>

            {/* Avatar */}
            <Link to="/worker/profile">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white font-bold text-sm border-2 border-orange-200">
                {initials}
              </div>
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <div className="p-4 sm:p-6 lg:p-8">
          {!user?.isProfileComplete && (
            <div className="mb-5 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-amber-900">Complete your worker profile to stand out</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  Add your Name, Age, Photo Link, Primary & Secondary Skills, Nature of Work, and Rates.
                </p>
              </div>
              <Link
                to="/worker/onboarding"
                className="shrink-0 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors text-center"
              >
                Complete Registration →
              </Link>
            </div>
          )}
          <Outlet />
        </div>
      </main>

      {/* Global Inbound Job Alert */}
      <InboundJobAlert />

      {/* ── Mobile Bottom Nav ────────────────────────── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 flex items-center justify-around h-16 z-50">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname.startsWith(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex flex-col items-center gap-0.5 p-2 min-w-[56px] ${
                isActive ? "text-orange-600" : "text-gray-400"
              }`}
            >
              <div className="relative">
                <Icon size={20} />
                {isActive && (
                  <motion.div
                    layoutId="worker-bottom-nav-indicator"
                    className="absolute -top-3 left-1/2 -translate-x-1/2 w-8 h-1 bg-orange-500 rounded-full"
                  />
                )}
              </div>
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
        {/* Notification dot on Profile */}
        <Link
          to="/worker/notifications"
          className="flex flex-col items-center gap-0.5 p-2 min-w-[56px] text-gray-400 hover:text-orange-500"
        >
          <div className="relative">
            <Bell size={20} />
            {unreadNotifs > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-white text-[8px] font-bold flex items-center justify-center">
                {unreadNotifs > 9 ? "9+" : unreadNotifs}
              </span>
            )}
          </div>
          <span className="text-[10px] font-medium">Alerts</span>
        </Link>
      </nav>
    </div>
  );
}
