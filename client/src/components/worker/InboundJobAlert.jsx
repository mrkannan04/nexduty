import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Briefcase,
  MapPin,
  Clock,
  X,
  Check,
  Volume2,
  VolumeX,
  Building2,
  Navigation,
} from "lucide-react";
import Button from "../common/Button.jsx";
import { useSocket } from "../../hooks/useSocket.js";
import { acceptJob, rejectJob, getJobs } from "../../api/job.js";
import { toast } from "sonner";
import { useNavigate } from "react-router";
import { useSelector } from "react-redux";
import { selectActiveRole } from "../../redux/slices/authSlice.js";
import {
  startRingingLoop,
  stopRingingLoop,
  playAcceptChime,
  unlockAudio,
} from "../../utils/soundAlert.js";

const ORDER_TIMEOUT_SEC = 30;

export default function InboundJobAlert() {
  const socket = useSocket();
  const navigate = useNavigate();
  const activeRole = useSelector(selectActiveRole);
  const [incomingJob, setIncomingJob] = useState(null);
  const [isAccepting, setIsAccepting] = useState(false);
  const [timeLeft, setTimeLeft] = useState(ORDER_TIMEOUT_SEC);
  const [isMuted, setIsMuted] = useState(false);

  const dismissedIdsRef = useRef(new Set());
  const activeJobIdRef = useRef(null);
  const isMutedRef = useRef(isMuted);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const triggerOrderPopup = useCallback((job, message) => {
    const jId = job?.id || job?._id;
    if (!jId || dismissedIdsRef.current.has(jId) || activeJobIdRef.current === jId) {
      return;
    }

    activeJobIdRef.current = jId;
    setIncomingJob(job);
    setTimeLeft(ORDER_TIMEOUT_SEC);
    if (!isMutedRef.current) {
      startRingingLoop();
    }
    toast.info(message || `New Work Order: ${job.title}`, {
      icon: "🔔",
      duration: 5000,
    });
  }, []);

  // Unlock Web Audio on first user interaction so browser autoplay allows ringtone
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      stopRingingLoop();
    };
  }, []);

  // Real-time Socket listener
  useEffect(() => {
    if (!socket) return;

    const handleNewRequest = ({ job, message }) => {
      triggerOrderPopup(job, message);
    };

    const handleStatusChanged = ({ jobId, status }) => {
      if (activeJobIdRef.current === jobId && status !== "pending") {
        stopRingingLoop();
        activeJobIdRef.current = null;
        setIncomingJob(null);
      }
    };

    socket.on("job:new-request", handleNewRequest);
    socket.on("job:status-changed", handleStatusChanged);

    return () => {
      socket.off("job:new-request", handleNewRequest);
      socket.off("job:status-changed", handleStatusChanged);
    };
  }, [socket, triggerOrderPopup]);

  // Polling backup every 6s (essential on Vercel serverless where WebSockets don't persist)
  useEffect(() => {
    if (activeRole && activeRole !== "ready2work") return;
    let isChecking = false;

    const checkPendingJobs = async () => {
      if (isChecking || (typeof document !== "undefined" && document.visibilityState === "hidden")) {
        return;
      }
      isChecking = true;
      try {
        const res = await getJobs();
        const jobs = res.data?.data?.jobs || [];
        const latestPending = jobs.find(
          (j) =>
            j.status === "pending" &&
            !dismissedIdsRef.current.has(j.id || j._id)
        );
        if (latestPending && !activeJobIdRef.current) {
          triggerOrderPopup(latestPending, `Incoming Booking: ${latestPending.title}`);
        }
      } catch {} finally {
        isChecking = false;
      }
    };

    const initialTimer = setTimeout(checkPendingJobs, 1500);
    const poll = setInterval(checkPendingJobs, 6000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(poll);
    };
  }, [activeRole, triggerOrderPopup]);

  // 30-second countdown timer like Rapido/Zomato
  useEffect(() => {
    if (!incomingJob) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          stopRingingLoop();
          const jId = incomingJob.id || incomingJob._id;
          if (jId) dismissedIdsRef.current.add(jId);
          activeJobIdRef.current = null;
          setIncomingJob(null);
          toast.warning("Incoming job order timed out (still visible in My Jobs).");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [incomingJob]);

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (next) {
      stopRingingLoop();
    } else if (incomingJob) {
      startRingingLoop();
    }
  };

  const handleAccept = async () => {
    if (!incomingJob) return;
    const jId = incomingJob.id || incomingJob._id || incomingJob.jobId;
    setIsAccepting(true);
    stopRingingLoop();

    try {
      await acceptJob(jId);
      playAcceptChime();
      dismissedIdsRef.current.add(jId);
      activeJobIdRef.current = null;
      setIncomingJob(null);
      toast.success("Booking Accepted! Navigating to Live Job Tracker...");
      navigate(`/worker/jobs/active/${jId}`);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to accept job");
    } finally {
      setIsAccepting(false);
    }
  };

  const handleReject = async () => {
    if (!incomingJob) return;
    const jId = incomingJob.id || incomingJob._id;
    stopRingingLoop();
    dismissedIdsRef.current.add(jId);
    activeJobIdRef.current = null;
    setIncomingJob(null);
    try {
      await rejectJob(jId, { rejectionReason: "Declined by worker" });
    } catch {}
    toast.info("Order declined.");
  };

  const progressPct = (timeLeft / ORDER_TIMEOUT_SEC) * 100;

  return (
    <AnimatePresence>
      {incomingJob && (
        <motion.div
          initial={{ opacity: 0, y: 80, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.92, y: 40 }}
          transition={{ type: "spring", stiffness: 280, damping: 24 }}
          className="fixed bottom-4 right-4 left-4 sm:left-auto sm:bottom-6 sm:right-6 z-[9999] sm:w-full sm:max-w-md"
        >
          <div className="relative bg-white text-slate-900 rounded-3xl shadow-2xl shadow-orange-500/15 border-2 border-orange-400 overflow-hidden">
            {/* Top Header */}
            <div
              className={`p-4 flex justify-between items-start text-white ${
                incomingJob.isEmergency
                  ? "bg-gradient-to-r from-rose-500 to-orange-500"
                  : "bg-gradient-to-r from-orange-500 to-amber-500"
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 bg-white/25 px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase backdrop-blur-sm">
                    <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                    {incomingJob.isEmergency ? "⚡ EMERGENCY HIRE" : "NEW WORK ORDER"}
                  </span>
                  <span className="text-xs font-black bg-white/25 px-2 py-0.5 rounded-full font-mono">
                    {timeLeft}s
                  </span>
                </div>
                <h3 className="font-black text-lg mt-2 leading-tight">
                  {incomingJob.title || "Urgent Job Request"}
                </h3>
                <p className="text-xs text-orange-50 mt-0.5 flex items-center gap-1">
                  <Building2 size={12} />
                  {incomingJob.employerProfile?.companyName ||
                    incomingJob.employerProfile?.fullName ||
                    "Verified Employer"}
                </p>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={toggleMute}
                  title={isMuted ? "Unmute Alert" : "Mute Alert"}
                  className="p-1.5 bg-white/20 hover:bg-white/30 rounded-xl transition-colors"
                >
                  {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} className="animate-bounce" />}
                </button>
                <button
                  onClick={handleReject}
                  className="p-1.5 bg-white/20 hover:bg-white/30 rounded-xl transition-colors"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            {/* Countdown Progress Bar */}
            <div className="w-full h-1.5 bg-orange-100">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500 transition-all duration-1000 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              {/* Payout Hero */}
              <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200/70 flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                    Estimated Net Payout
                  </span>
                  <span className="text-2xl font-black text-emerald-700">
                    ₹{incomingJob.budget || incomingJob.negotiatedPrice || 0}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Ticket ID
                  </span>
                  <span className="text-xs font-mono font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200/60">
                    {incomingJob.jobId || "ND-LIVE"}
                  </span>
                </div>
              </div>

              {/* Meta Details */}
              <div className="space-y-2 text-xs text-slate-600">
                <div className="flex items-start gap-2.5">
                  <MapPin size={15} className="text-orange-500 shrink-0 mt-0.5" />
                  <span className="line-clamp-2 font-medium text-slate-700">
                    {incomingJob.location?.address || "Work location specified by employer"}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Clock size={15} className="text-blue-500 shrink-0" />
                  <span>
                    {incomingJob.workDate || "Today"} at {incomingJob.startTime || "ASAP"}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Briefcase size={15} className="text-indigo-500 shrink-0" />
                  <span>
                    {incomingJob.workType || "Task"} · Duration: {incomingJob.duration || "TBD"}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <button
                  onClick={handleReject}
                  className="col-span-1 py-3 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
                >
                  Decline
                </button>
                <Button
                  onClick={handleAccept}
                  isLoading={isAccepting}
                  className="col-span-2 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md shadow-emerald-500/20 border-none flex items-center justify-center gap-2"
                >
                  <Check size={18} />
                  <span>ACCEPT & TRACK</span>
                  <Navigation size={15} />
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
