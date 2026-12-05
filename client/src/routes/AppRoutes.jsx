import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router";
import { Loader2 } from "lucide-react";
import Navbar from "../components/layout/Navbar.jsx";
import Footer from "../components/layout/Footer.jsx";
import { ProtectedRoute, RoleRoute, GuestRoute } from "./ProtectedRoute.jsx";

import WorkerLayout from "../components/layout/WorkerLayout.jsx";
import EmployerLayout from "../components/layout/EmployerLayout.jsx";
import AdminLayout from "../components/layout/AdminLayout.jsx";

// ── Auth ──────────────────────────────────────────────────
const Landing = lazy(() => import("../pages/Landing/Landing.jsx"));
const PhoneLogin = lazy(() => import("../pages/Auth/PhoneLogin.jsx"));
const OTPVerify = lazy(() => import("../pages/Auth/OTPVerify.jsx"));
const RoleSelect = lazy(() => import("../pages/Auth/RoleSelect.jsx"));

// ── Worker ────────────────────────────────────────────────
const WorkerOnboarding = lazy(() => import("../pages/Worker/Onboarding/OnboardingLayout.jsx"));
const WorkerDashboard = lazy(() => import("../pages/Worker/Dashboard.jsx"));
const WorkerProfile = lazy(() => import("../pages/Worker/WorkerProfile.jsx"));
const MyJobs = lazy(() => import("../pages/Worker/MyJobs.jsx"));
const ActiveJob = lazy(() => import("../pages/Worker/ActiveJob.jsx"));
const Earnings = lazy(() => import("../pages/Worker/Earnings.jsx"));
const WorkerBadges = lazy(() => import("../pages/Worker/WorkerBadges.jsx"));

// ── Employer ──────────────────────────────────────────────
const EmployerOnboarding = lazy(() => import("../pages/Employer/Onboarding/Onboarding.jsx"));
const EmployerDashboard = lazy(() => import("../pages/Employer/Dashboard.jsx"));
const EmployerProfile = lazy(() => import("../pages/Employer/Profile.jsx"));
const SearchWorkers = lazy(() => import("../pages/Employer/Search/SearchWorkers.jsx"));
const WorkTickets = lazy(() => import("../pages/Employer/WorkTickets.jsx"));
const TrackJob = lazy(() => import("../pages/Employer/TrackJob.jsx"));
const HiredTeam = lazy(() => import("../pages/Employer/HiredTeam.jsx"));
const HireFlow = lazy(() => import("../pages/Employer/HireFlow.jsx"));

// ── Shared ────────────────────────────────────────────────
const JobDetail = lazy(() => import("../pages/Shared/JobDetail.jsx"));
const WalletPage = lazy(() => import("../pages/Shared/WalletPage.jsx"));
const Notifications = lazy(() => import("../pages/Shared/Notifications.jsx"));
const Settings = lazy(() => import("../pages/Shared/Settings.jsx"));
const PublicWorkerProfile = lazy(() => import("../pages/Shared/PublicWorkerProfile.jsx"));
const BannedAccount = lazy(() => import("../pages/Shared/BannedAccount.jsx"));

// ── Chat ──────────────────────────────────────────────────
const ChatPage = lazy(() => import("../pages/Chat/ChatPage.jsx"));

// ── Admin ─────────────────────────────────────────────────
const AdminLogin = lazy(() => import("../pages/Admin/AdminLogin.jsx"));
const AdminDashboard = lazy(() => import("../pages/Admin/AdminDashboard.jsx"));
const AdminVerifications = lazy(() => import("../pages/Admin/AdminVerifications.jsx"));
const AdminInsights = lazy(() => import("../pages/Admin/AdminInsights.jsx"));
const AdminUsers = lazy(() => import("../pages/Admin/AdminUsers.jsx"));
const AdminComplaints = lazy(() => import("../pages/Admin/AdminComplaints.jsx"));

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-white">
    <Loader2 size={32} className="animate-spin text-orange-500" />
  </div>
);

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* ── Landing ──────────────────────────────── */}
        <Route
          path="/"
          element={
            <>
              <Navbar />
              <Landing />
              <Footer />
            </>
          }
        />

        {/* ── Auth ─────────────────────────────────── */}
        <Route path="/auth/login" element={<GuestRoute><PhoneLogin /></GuestRoute>} />
        <Route path="/auth/otp" element={<GuestRoute><OTPVerify /></GuestRoute>} />
        <Route path="/auth/role-select" element={<ProtectedRoute><RoleSelect /></ProtectedRoute>} />
        <Route
          path="/account-suspended"
          element={
            <ProtectedRoute allowBanned>
              <BannedAccount />
            </ProtectedRoute>
          }
        />

        {/* ── Public Worker Profile (no auth needed) ── */}
        <Route
          path="/workers/:workerId"
          element={
            <>
              <Navbar />
              <div className="max-w-3xl mx-auto px-4 py-8">
                <PublicWorkerProfile />
              </div>
            </>
          }
        />

        {/* ── Worker Onboarding (no layout) ─────────── */}
        <Route
          path="/worker/onboarding"
          element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={["ready2work"]}>
                <WorkerOnboarding />
              </RoleRoute>
            </ProtectedRoute>
          }
        />

        {/* ── Worker Routes (with WorkerLayout) ─────── */}
        <Route
          path="/worker/*"
          element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={["ready2work"]}>
                <WorkerLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<WorkerDashboard />} />
          <Route path="profile" element={<WorkerProfile />} />
          <Route path="jobs" element={<MyJobs />} />
          <Route path="jobs/active/:id" element={<ActiveJob />} />
          <Route path="active-job/:id" element={<ActiveJob />} />
          <Route path="jobs/detail/:id" element={<JobDetail />} />
          <Route path="earnings" element={<Earnings />} />
          <Route path="wallet" element={<WalletPage />} />
          <Route path="badges" element={<WorkerBadges />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* ── Employer Onboarding (no layout) ────────── */}
        <Route
          path="/employer/onboarding"
          element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={["give2work"]}>
                <EmployerOnboarding />
              </RoleRoute>
            </ProtectedRoute>
          }
        />

        {/* ── Employer Routes (with EmployerLayout) ─── */}
        <Route
          path="/employer/*"
          element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={["give2work"]}>
                <EmployerLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<EmployerDashboard />} />
          <Route path="profile" element={<EmployerProfile />} />
          <Route path="search" element={<SearchWorkers />} />
          <Route path="hire" element={<HireFlow />} />
          <Route path="jobs/new" element={<HireFlow />} />
          <Route path="work-tickets" element={<WorkTickets />} />
          <Route path="jobs/track/:id" element={<TrackJob />} />
          <Route path="track/:id" element={<TrackJob />} />
          <Route path="jobs/detail/:id" element={<JobDetail />} />
          <Route path="wallet" element={<WalletPage />} />
          <Route path="team" element={<HiredTeam />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="settings" element={<Settings />} />
          <Route path="worker/:workerId" element={<PublicWorkerProfile />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* ── Admin Login ─────────── */}
        <Route path="/admin/login" element={<GuestRoute><AdminLogin /></GuestRoute>} />

        {/* ── Admin Routes (with AdminLayout) ─────────── */}
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={["admin"]}>
                <AdminLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="verifications" element={<AdminVerifications />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="complaints" element={<AdminComplaints />} />
          <Route path="insights" element={<AdminInsights />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
