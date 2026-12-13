import { useState, useEffect, Suspense } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router";
import {
  LayoutDashboard, Search, Briefcase, Wallet, Users,
  Bell, MessageSquare, Settings, LogOut, Building2, User, Plus, Menu, X,
} from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { logoutUser, selectCurrentUser } from "../../redux/slices/authSlice.js";
import { logout as logoutApi } from "../../api/auth.js";
import { getNotifications } from "../../api/notification.js";
import { useSocket } from "../../hooks/useSocket.js";
import { playAcceptChime, unlockAudio } from "../../utils/soundAlert.js";
import { toast } from "sonner";
import ProfileAvatar from "../common/ProfileAvatar.jsx";

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/employer/dashboard" },
  { icon: Search, label: "Find Workers", path: "/employer/search" },
  { icon: Briefcase, label: "Work Tickets", path: "/employer/work-tickets" },
  { icon: Wallet, label: "Wallet", path: "/employer/wallet" },
  { icon: Users, label: "Hired Workers", path: "/employer/team" },
];

const SIDEBAR_ITEMS = [
  ...NAV_ITEMS,
  { icon: MessageSquare, label: "Messages", path: "/employer/chat" },
  { icon: User, label: "My Profile", path: "/employer/profile" },
  { icon: Settings, label: "Settings", path: "/employer/settings" },
];

export default function EmployerLayout() {
  const location = useLocation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(selectCurrentUser);
  const socket = useSocket();

  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    getNotifications({ limit: 1 })
      .then((res) => setUnreadNotifs(res.data.data.unreadCount || 0))
      .catch(() => {});
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith("/employer/chat")) {
      setUnreadMessages(0);
    }
    if (location.pathname.startsWith("/employer/notifications")) {
      setUnreadNotifs(0);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!socket) return;

    const handleStatusChanged = ({ status, message }) => {
      if (status === "accepted") playAcceptChime();
      toast.info(message || `Ticket status updated: ${status}`, { icon: "📡" });
    };

    const handleNewNotification = ({ notification } = {}) => {
      setUnreadNotifs((prev) => prev + 1);
      if (notification?.type === "message" && !location.pathname.startsWith("/employer/chat")) {
        playAcceptChime();
      }
    };

    const handleNewChatMessage = ({ conversationId, message, senderName }) => {
      if (!location.pathname.startsWith("/employer/chat")) {
        setUnreadMessages((prev) => prev + 1);
        const sender = senderName || message?.sender?.fullName || "Worker";
        const preview = message?.content || "Sent a message";
        toast.info(`💬 ${sender}: ${preview.slice(0, 60)}`, {
          action: {
            label: "Reply",
            onClick: () =>
              navigate("/employer/chat", {
                state: { conversationId, participantId: message?.senderId },
              }),
          },
        });
      }
    };

    socket.on("job:status-changed", handleStatusChanged);
    socket.on("notification:new", handleNewNotification);
    socket.on("chat:new-message", handleNewChatMessage);

    return () => {
      socket.off("job:status-changed", handleStatusChanged);
      socket.off("notification:new", handleNewNotification);
      socket.off("chat:new-message", handleNewChatMessage);
    };
  }, [socket, location.pathname, navigate]);

  const handleLogout = async () => {
    try { await logoutApi(); } catch {}
    dispatch(logoutUser());
    navigate("/");
  };

  const initials = user?.fullName ? user.fullName[0].toUpperCase() : user?.phone?.slice(-4) || "EM";

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex">
      {/* ── Desktop Sidebar ────────────────────────── */}
      <aside className="hidden md:flex flex-col w-64 fixed h-full bg-white border-r border-gray-100 z-10">
        {/* Logo */}
        <div className="p-6 flex items-center gap-2 mb-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
            <Building2 size={16} className="text-white" />
          </div>
          <span className="text-xl font-black text-gray-900">
            Nex<span className="text-blue-500">Duty</span>
          </span>
          <span className="ml-auto text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-600">EMPLOYER</span>
        </div>

        {/* Quick Post Job CTA */}
        <div className="px-4 mb-3">
          <Link
            to="/employer/jobs/new"
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-sm font-bold shadow-md shadow-orange-500/20 transition-all"
          >
            <Plus size={18} strokeWidth={2.5} />
            <span>Post a Job</span>
          </Link>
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
                    ? "bg-blue-50 text-blue-600 font-semibold"
                    : "text-gray-500 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <Icon size={20} className={isActive ? "text-blue-500" : "text-gray-400"} />
                <span className="flex-1">{item.label}</span>
                {item.path === "/employer/chat" && unreadMessages > 0 && (
                  <span className="w-5 h-5 rounded-full bg-blue-500 text-white text-[10px] font-bold flex items-center justify-center">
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

      {/* ── Main Content ────────────────────────────── */}
      <main className="flex-1 min-w-0 md:ml-64 pb-24 md:pb-0">
        {/* Header */}
        <header className="h-16 bg-white border-b border-gray-100 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-2.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="w-9 h-9 rounded-xl bg-gray-50 hover:bg-blue-50 text-gray-700 hover:text-blue-600 flex items-center justify-center border border-gray-200/70 transition-colors"
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>
            <h1 className="text-lg font-black text-gray-900">NexDuty</h1>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {/* Quick + Post Job Pill */}
            <Link
              to="/employer/jobs/new"
              className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-sm shadow-orange-500/20 transition-colors"
              title="Create & broadcast a new job to nearby workers"
            >
              <Plus size={15} strokeWidth={2.5} />
              <span className="hidden sm:inline">Post Job</span>
            </Link>

            {/* Notifications */}
            <Link
              to="/employer/notifications"
              className="relative w-10 h-10 rounded-2xl bg-gray-50 hover:bg-blue-50 flex items-center justify-center text-gray-500 hover:text-blue-500 transition-colors"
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
              to="/employer/chat"
              className="hidden sm:flex relative w-10 h-10 rounded-2xl bg-gray-50 hover:bg-blue-50 items-center justify-center text-gray-500 hover:text-blue-500 transition-colors"
            >
              <MessageSquare size={18} />
              {unreadMessages > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-blue-600 rounded-full text-white text-[9px] font-bold flex items-center justify-center border-2 border-white">
                  {unreadMessages > 9 ? "9+" : unreadMessages}
                </span>
              )}
            </Link>

            {/* Avatar */}
            <Link to="/employer/profile">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-400 to-indigo-600 overflow-hidden flex items-center justify-center text-white font-bold text-sm border-2 border-blue-200">
                <ProfileAvatar
                  src={user?.photoUrl}
                  alt={user?.fullName || "Employer"}
                  fallbackText={initials}
                  className="w-full h-full object-cover"
                  fallbackClassName="w-full h-full flex items-center justify-center text-white font-bold text-sm"
                />
              </div>
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <div className="p-4 sm:p-6 lg:p-8">
          <Suspense
            fallback={
              <div className="flex items-center justify-center min-h-[45vh]">
                <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </div>
      </main>

      {/* Floating Quick + Post Job Button */}
      {!["/employer/jobs/new", "/employer/hire", "/employer/chat", "/employer/worker/"].some((p) =>
        location.pathname.startsWith(p)
      ) && (
        <Link
          to="/employer/jobs/new"
          title="Post a New Job"
          className="fixed bottom-20 md:bottom-7 right-4 md:right-7 z-30 h-12 px-4 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-xl shadow-orange-500/30 flex items-center gap-2 font-bold text-sm transition-transform active:scale-95 touch-manipulation"
        >
          <Plus size={20} strokeWidth={2.5} />
          <span className="hidden sm:inline">Post Job</span>
        </Link>
      )}

      {/* ── Mobile Slide-Over Menu Drawer (Settings, Logout, Profile, Team) ── */}
      <div
        aria-hidden={!mobileMenuOpen}
        className={`fixed inset-0 z-50 md:hidden transition-opacity duration-200 ${
          mobileMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="absolute inset-0 bg-slate-900/40"
        />
        <aside
          className={`relative w-72 max-w-[85vw] h-full bg-white flex flex-col shadow-2xl border-r border-gray-100 transition-transform duration-200 ease-out ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="p-5 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
                <Building2 size={16} className="text-white" />
              </div>
              <div>
                <span className="text-base font-black text-gray-900 block leading-tight">NexDuty</span>
                <span className="text-[10px] font-bold uppercase text-blue-600">Employer Menu</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-4 border-b border-gray-100">
            <Link
              to="/employer/jobs/new"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-sm font-bold shadow-md shadow-orange-500/20"
            >
              <Plus size={18} strokeWidth={2.5} />
              <span>Post a Job</span>
            </Link>
          </div>

          <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
            {[
              ...SIDEBAR_ITEMS,
              { icon: Bell, label: "Notifications", path: "/employer/notifications" },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname.startsWith(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-2xl transition-colors text-sm ${
                    isActive
                      ? "bg-blue-50 text-blue-600 font-bold"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900 font-medium"
                  }`}
                >
                  <Icon size={19} className={isActive ? "text-blue-500" : "text-gray-400"} />
                  <span className="flex-1">{item.label}</span>
                  {item.path === "/employer/chat" && unreadMessages > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                      {unreadMessages > 9 ? "9+" : unreadMessages}
                    </span>
                  )}
                  {item.path === "/employer/notifications" && unreadNotifs > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">
                      {unreadNotifs > 9 ? "9+" : unreadNotifs}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="p-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                handleLogout();
              }}
              className="flex items-center justify-center gap-2.5 px-4 py-3 w-full rounded-2xl bg-red-50 text-red-600 hover:bg-red-100 transition-colors font-bold text-sm"
            >
              <LogOut size={18} />
              Logout
            </button>
          </div>
        </aside>
      </div>

      {/* ── Mobile Bottom Nav ──────────────────────── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200/80 flex items-stretch justify-around h-16 z-40 shadow-[0_-4px_20px_rgba(0,0,0,0.04)]">
        {[
          { icon: LayoutDashboard, label: "Home", path: "/employer/dashboard" },
          { icon: Search, label: "Search", path: "/employer/search" },
          { icon: Briefcase, label: "Tickets", path: "/employer/work-tickets" },
          { icon: Settings, label: "Settings", path: "/employer/settings" },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname.startsWith(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`relative flex-1 h-full flex flex-col items-center justify-center gap-0.5 touch-manipulation select-none active:bg-blue-50/70 transition-colors ${
                isActive ? "text-blue-600" : "text-gray-500"
              }`}
            >
              {isActive && (
                <span className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-8 h-1 bg-blue-500 rounded-b-full" />
              )}
              <Icon size={20} className="pointer-events-none" />
              <span className={`pointer-events-none text-[10px] ${isActive ? "font-bold" : "font-medium"}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="relative flex-1 h-full flex flex-col items-center justify-center gap-0.5 text-gray-500 active:bg-blue-50/70 touch-manipulation select-none"
        >
          <div className="relative pointer-events-none">
            <Menu size={20} />
            {(unreadNotifs > 0 || unreadMessages > 0) && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />
            )}
          </div>
          <span className="pointer-events-none text-[10px] font-medium">Menu</span>
        </button>
      </nav>
    </div>
  );
}
