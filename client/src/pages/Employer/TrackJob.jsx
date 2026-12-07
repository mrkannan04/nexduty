import "leaflet/dist/leaflet.css";
import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router";
import {
  MapPin,
  Shield,
  Navigation,
  Play,
  Pause,
  Zap,
  MessageSquare,
  KeyRound,
  Star,
  Radio,
  CheckCircle2,
  XCircle,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import { useSocket } from "../../hooks/useSocket.js";
import Button from "../../components/common/Button.jsx";
import PaymentSettlementCard from "../../components/common/PaymentSettlementCard.jsx";
import { playAcceptChime, playSuccessChime } from "../../utils/soundAlert.js";
import { resolveProfileImageUrl } from "../../utils/imageUrl.js";

// Lazy-import Leaflet
let L;
if (typeof window !== "undefined") {
  L = await import("leaflet").then((m) => m.default || m);
}

// Haversine helper in km
function calcDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function TrackJob() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);
  const [etaMinutes, setEtaMinutes] = useState(0);
  const [distanceKm, setDistanceKm] = useState("0.0");
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [hasLiveSignal, setHasLiveSignal] = useState(false);

  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const workerMarkerRef = useRef(null);
  const destMarkerRef = useRef(null);
  const routeLineRef = useRef(null);
  const simIntervalRef = useRef(null);
  const prevStatusRef = useRef(null);
  const socket = useSocket();

  const getDestCoords = (j) => {
    let lat = 19.076;
    let lng = 72.8777;
    if (Array.isArray(j?.location?.coordinates) && j.location.coordinates.length >= 2) {
      const cLng = Number(j.location.coordinates[0]);
      const cLat = Number(j.location.coordinates[1]);
      if (cLat !== 0 && cLng !== 0) {
        lat = cLat;
        lng = cLng;
      }
    } else if (j?.location?.lat && j?.location?.lng) {
      lat = Number(j.location.lat);
      lng = Number(j.location.lng);
    }
    return [lat, lng];
  };

  const getWorkerCoords = (j, fallbackLat, fallbackLng) => {
    const wp = j?.workerProfile;
    if (wp?.locationLat && wp?.locationLng) {
      return [Number(wp.locationLat), Number(wp.locationLng)];
    }
    if (Array.isArray(wp?.location?.coordinates) && wp.location.coordinates.length >= 2) {
      const [lng, lat] = wp.location.coordinates;
      if (lat && lng) return [Number(lat), Number(lng)];
    }
    return [fallbackLat, fallbackLng];
  };

  const syncMarkerPositions = (wLat, wLng, destLat, destLng, fit = false) => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (workerMarkerRef.current) {
      workerMarkerRef.current.setLatLng([wLat, wLng]);
    }
    if (destMarkerRef.current) {
      destMarkerRef.current.setLatLng([destLat, destLng]);
    }
    if (routeLineRef.current) {
      routeLineRef.current.setLatLngs([
        [wLat, wLng],
        [destLat, destLng],
      ]);
    }

    const dist = calcDistanceKm(wLat, wLng, destLat, destLng);
    setDistanceKm(dist.toFixed(1));
    setEtaMinutes(dist < 0.15 ? 0 : Math.max(1, Math.round(dist * 3.2)));

    if (fit && (Math.abs(wLat - destLat) > 0.0005 || Math.abs(wLng - destLng) > 0.0005)) {
      map.fitBounds(
        [
          [wLat, wLng],
          [destLat, destLng],
        ],
        { padding: [60, 60], maxZoom: 15 }
      );
    }
  };

  const fetchJob = async () => {
    try {
      const response = await api.get(`/jobs/${id}`);
      const fetched = response.data.data.job;
      if (fetched) {
        if (prevStatusRef.current && prevStatusRef.current !== fetched.status) {
          if (fetched.status === "accepted") playAcceptChime();
          if (fetched.status === "completed") playSuccessChime();
        }
        prevStatusRef.current = fetched.status;
        setJob(fetched);

        const [destLat, destLng] = getDestCoords(fetched);
        const [wLat, wLng] = getWorkerCoords(fetched, destLat, destLng);
        if (fetched.workerProfile?.locationLat || fetched.workerProfile?.location?.coordinates) {
          syncMarkerPositions(wLat, wLng, destLat, destLng, false);
        }
      }
    } catch (error) {
      console.error("Failed to load job:", error);
      toast.error("Work ticket not found");
      setJob(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchJob();
    // Backup poll every 4s while active
    const poll = setInterval(() => {
      if (!["completed", "cancelled", "rejected"].includes(prevStatusRef.current)) {
        fetchJob();
      }
    }, 4000);
    return () => clearInterval(poll);
  }, [id]);

  // Leaflet Map Initialization
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current || !job || !L) return;

    const [lat, lng] = getDestCoords(job);
    const [workerStartLat, workerStartLng] = getWorkerCoords(job, lat, lng);

    const map = L.map(mapRef.current, {
      center: [(lat + workerStartLat) / 2, (lng + workerStartLng) / 2],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
    }).addTo(map);

    const destIcon = L.divIcon({
      html: `
        <div style="background: #2563eb; color: white; width: 36px; height: 36px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; border: 3px solid white; box-shadow: 0 4px 12px rgba(37,99,235,0.4);">
          <span style="transform: rotate(45deg); font-size: 14px;">📍</span>
        </div>
      `,
      className: "",
      iconSize: [36, 36],
      iconAnchor: [18, 36],
    });

    destMarkerRef.current = L.marker([lat, lng], { icon: destIcon })
      .addTo(map)
      .bindPopup(`<b>Work Location</b><br/>${job.location?.address || "Job Site"}`)
      .openPopup();

    const workerIcon = L.divIcon({
      html: `
        <div style="background: #f97316; color: white; width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 3px solid white; box-shadow: 0 4px 14px rgba(249,115,22,0.5);">
          <span style="font-size: 16px;">👷</span>
        </div>
      `,
      className: "",
      iconSize: [38, 38],
      iconAnchor: [19, 19],
    });

    workerMarkerRef.current = L.marker([workerStartLat, workerStartLng], { icon: workerIcon })
      .addTo(map)
      .bindPopup(`<b>${job.workerProfile?.fullName || "Assigned Worker"}</b><br/>Live GPS`);

    routeLineRef.current = L.polyline(
      [
        [workerStartLat, workerStartLng],
        [lat, lng],
      ],
      { color: "#3b82f6", weight: 4, dashArray: "6, 8", opacity: 0.75 }
    ).addTo(map);

    mapInstanceRef.current = map;

    const initDist = calcDistanceKm(workerStartLat, workerStartLng, lat, lng);
    setDistanceKm(initDist.toFixed(1));
    setEtaMinutes(initDist < 0.15 ? 0 : Math.max(1, Math.round(initDist * 3.2)));

    if (Math.abs(workerStartLat - lat) > 0.0005 || Math.abs(workerStartLng - lng) > 0.0005) {
      map.fitBounds(
        [
          [workerStartLat, workerStartLng],
          [lat, lng],
        ],
        { padding: [60, 60], maxZoom: 15 }
      );
    }

    return () => {
      if (simIntervalRef.current) clearInterval(simIntervalRef.current);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [job?.id]);

  // Real-Time Socket.IO Tracking Setup (Status + Live Worker GPS)
  useEffect(() => {
    if (!socket || !job) return;

    const currentId = job.id || job._id || id;
    const workerUserId = job.workerUserId || job.workerProfile?.userId || job.workerId?.userId;

    const handleLocationChanged = ({ workerId, lat, lng, jobId }) => {
      if (
        (jobId && jobId === currentId) ||
        (workerUserId && workerId === workerUserId)
      ) {
        setHasLiveSignal(true);
        const [destLat, destLng] = getDestCoords(job);
        syncMarkerPositions(Number(lat), Number(lng), destLat, destLng, false);
      }
    };

    const handleStatusChanged = ({ jobId, job: updatedJob, status, message }) => {
      if (jobId === currentId || jobId === job._id || jobId === job.id) {
        prevStatusRef.current = status;
        setJob((prev) => ({
          ...prev,
          ...(updatedJob || {}),
          status,
        }));
        if (status === "accepted") playAcceptChime();
        if (status === "completed") playSuccessChime();
        toast.success(message || `Status updated: ${status}`);
      }
    };

    socket.on("worker:location-changed", handleLocationChanged);
    socket.on("job:status-changed", handleStatusChanged);

    return () => {
      socket.off("worker:location-changed", handleLocationChanged);
      socket.off("job:status-changed", handleStatusChanged);
    };
  }, [socket, job, id]);

  // Local Demo GPS Simulation (in case user wants to test movement directly here)
  const toggleSimulation = () => {
    if (isSimulating) {
      clearInterval(simIntervalRef.current);
      setIsSimulating(false);
      toast.info("Live GPS simulation paused");
      return;
    }

    if (!mapInstanceRef.current || !workerMarkerRef.current || !job) return;
    const [targetLat, targetLng] = getDestCoords(job);

    setIsSimulating(true);
    toast.success("Simulating Worker GPS telemetry...", { icon: "📡" });

    simIntervalRef.current = setInterval(() => {
      const currentPos = workerMarkerRef.current.getLatLng();
      const dLat = (targetLat - currentPos.lat) * 0.18;
      const dLng = (targetLng - currentPos.lng) * 0.18;

      const newLat = currentPos.lat + dLat;
      const newLng = currentPos.lng + dLng;

      workerMarkerRef.current.setLatLng([newLat, newLng]);
      if (routeLineRef.current) {
        routeLineRef.current.setLatLngs([
          [newLat, newLng],
          [targetLat, targetLng],
        ]);
      }
      mapInstanceRef.current.panTo([newLat, newLng]);

      const dist = calcDistanceKm(newLat, newLng, targetLat, targetLng);
      setDistanceKm(dist.toFixed(1));
      setEtaMinutes(dist < 0.15 ? 0 : Math.max(1, Math.round(dist * 3.2)));

      if (dist < 0.15) {
        clearInterval(simIntervalRef.current);
        setIsSimulating(false);
        setEtaMinutes(0);
        setDistanceKm("0.0");
        toast.success("Worker has arrived at work destination!", { icon: "🎉" });
      }
    }, 1500);
  };

  const handleCancelJob = async () => {
    try {
      await api.patch(`/jobs/${job.id || job._id}/cancel`, {
        cancellationReason: "Cancelled by employer",
      });
      setJob((prev) => ({ ...prev, status: "cancelled" }));
      toast.info("Work ticket cancelled.");
    } catch {
      toast.error("Failed to cancel job");
    }
  };

  const handleDeleteJob = async () => {
    if (!window.confirm(`Delete posted job "${job.title || "Work Ticket"}" permanently?`)) return;
    try {
      await api.delete(`/jobs/${job.id || job._id}`);
      toast.success("Posted job deleted");
      navigate("/employer/work-tickets");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete job");
    }
  };

  const handleSubmitRating = async () => {
    if (!job || ratingSubmitted) return;
    try {
      await api.post("/reviews", {
        jobId: job.id || job._id,
        workerId: job.workerProfile?.id || job.workerProfile?._id || job.workerId,
        rating,
        comment: reviewComment.trim() || `Rated ${rating} stars`,
      });
      setRatingSubmitted(true);
      toast.success(`Rated ${rating} stars! Thank you for your feedback.`);
    } catch (err) {
      if (String(err?.response?.data?.message || "").toLowerCase().includes("already reviewed")) {
        setRatingSubmitted(true);
      }
      toast.error(err?.response?.data?.message || "Failed to submit rating");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA]">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center bg-white rounded-3xl border border-slate-200 p-8 gap-4">
        <XCircle size={44} className="text-rose-500" />
        <h2 className="text-xl font-bold text-slate-900">Work Ticket Not Found</h2>
        <p className="text-sm text-slate-500">This booking does not exist or may have been removed.</p>
        <Button onClick={() => navigate("/employer/work-tickets")}>Back to Work Tickets</Button>
      </div>
    );
  }

  const worker = job.workerProfile || job.workerId || {};

  return (
    <div className="space-y-6">
      {/* Pending Dispatch Radar Banner */}
      {job.status === "pending" && (
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 rounded-3xl p-5 text-white shadow-xl shadow-orange-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Radio size={26} className="animate-ping" />
            </div>
            <div>
              <h2 className="text-lg font-black">
                {job.isBroadcast
                  ? `Broadcasting to ${job.matchedWorkerCount || "Nearby"} ${job.requiredSkill || ""} Worker(s)...`
                  : `Pinging ${worker.fullName || "Worker"}'s Screen...`}
              </h2>
              <p className="text-xs text-amber-100 mt-0.5">
                Order alert & ringtone dispatched! Waiting for a matching worker to accept.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCancelJob}
            className="bg-white/20 hover:bg-white/30 text-white border-white/30 shrink-0"
          >
            <XCircle size={15} /> Cancel Request
          </Button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 bg-blue-50 text-blue-600 rounded-full text-xs font-black tracking-wider">
              {job.jobId || "TICKET"}
            </span>
            <span
              className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full uppercase ${
                job.status === "completed"
                  ? "bg-green-50 text-green-600"
                  : job.status === "rejected" || job.status === "cancelled"
                  ? "bg-red-50 text-red-600"
                  : "bg-blue-50 text-blue-600"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
              {job.status === "pending" ? "WAITING ACCEPTANCE" : job.status.toUpperCase()}
            </span>
          </div>
          <h1 className="text-2xl font-black text-gray-900 mt-1">{job.title}</h1>
          <p className="text-gray-500 text-sm mt-0.5">Real-time dual-side GPS telemetry & status sync</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              navigate("/employer/chat", {
                state: {
                  participantId: job.workerUserId || job.workerProfile?.userId,
                  jobId: job.id || job._id,
                },
              })
            }
          >
            <MessageSquare size={15} /> Chat Worker
          </Button>
          {["pending", "accepted"].includes(job.status) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCancelJob}
              className="border-amber-200 text-amber-700 hover:bg-amber-50"
            >
              <XCircle size={15} /> Cancel
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={handleDeleteJob}
            className="border-rose-200 text-rose-600 hover:bg-rose-50"
          >
            <Trash2 size={15} /> Delete Job
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: Live map with HUD */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm h-[480px] relative">
          <div ref={mapRef} className="w-full h-full z-0" />

          {/* Telemetry Floating HUD */}
          <div className="absolute top-4 left-4 z-[1000] bg-white/95 backdrop-blur-md border border-gray-100 rounded-2xl p-4 shadow-xl flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-600">
              <Navigation size={22} className={etaMinutes > 0 ? "animate-bounce" : ""} />
            </div>
            <div>
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                <span>Worker Live ETA</span>
                {hasLiveSignal && (
                  <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[9px]">LIVE GPS</span>
                )}
              </div>
              <div className="text-lg font-black text-gray-900">
                {etaMinutes > 0 ? `${etaMinutes} mins` : "At Work Site"}
                <span className="text-xs font-medium text-gray-500 ml-1.5">({distanceKm} km)</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const [destLat, destLng] = getDestCoords(job);
              const wPos = workerMarkerRef.current?.getLatLng();
              const wLat = wPos?.lat ?? getWorkerCoords(job, destLat, destLng)[0];
              const wLng = wPos?.lng ?? getWorkerCoords(job, destLat, destLng)[1];
              syncMarkerPositions(wLat, wLng, destLat, destLng, true);
            }}
            className="absolute bottom-4 right-4 z-[1000] bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 px-3 py-1.5 rounded-xl shadow text-xs font-bold flex items-center gap-1.5"
          >
            <MapPin size={13} className="text-blue-600" /> Fit Both Locations
          </button>
        </div>

        {/* Right column: Status timeline & Handshake PIN */}
        <div className="bg-white rounded-3xl border border-gray-100 p-6 shadow-sm space-y-5">
          {/* Handshake Start PIN (Rapido/Uber style) */}
          {job.startOtp && ["pending", "accepted"].includes(job.status) && (
            <div className="p-4 rounded-2xl bg-blue-50/80 text-slate-900 border border-blue-200 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-blue-700 flex items-center gap-1">
                  <KeyRound size={12} /> Start Work Handshake PIN
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Share this PIN when worker arrives
                </p>
              </div>
              <div className="text-2xl font-black font-mono tracking-widest text-blue-700 bg-white border border-blue-200 px-3 py-1.5 rounded-xl shadow-xs">
                {job.startOtp}
              </div>
            </div>
          )}

          <div>
            <h3 className="font-bold text-gray-900 text-xs uppercase tracking-wider mb-2.5">
              Assigned Worker
            </h3>
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-100">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black text-lg overflow-hidden shrink-0">
                {resolveProfileImageUrl(worker.photoUrl || worker.photo?.url) ? (
                  <img
                    src={resolveProfileImageUrl(worker.photoUrl || worker.photo?.url)}
                    alt={worker.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  worker.fullName?.slice(0, 2) || "WK"
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="font-bold text-gray-900 truncate">{worker.fullName || "Worker"}</h4>
                  <Shield size={14} className="text-blue-500 shrink-0" />
                </div>
                <p className="text-xs text-gray-500">
                  {worker.primarySkill?.name || "Specialist"} • ★ {worker.avgRating || 4.9}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3.5">
            <h3 className="font-bold text-gray-900 text-xs uppercase tracking-wider">
              Live Progress
            </h3>

            <div className="space-y-4 relative pl-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-100">
              {/* Step 1: Accepted */}
              <div className="relative">
                <div
                  className={`absolute -left-6 top-1 w-4.5 h-4.5 rounded-full border-2 bg-white flex items-center justify-center ${
                    ["accepted", "started", "completed"].includes(job.status)
                      ? "border-green-500"
                      : "border-amber-400"
                  }`}
                >
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      ["accepted", "started", "completed"].includes(job.status)
                        ? "bg-green-500"
                        : "bg-amber-400 animate-ping"
                    }`}
                  />
                </div>
                <p className="text-sm font-bold text-gray-900">
                  {job.status === "pending" ? "Awaiting Worker Acceptance" : "Work Ticket Accepted"}
                </p>
                <p className="text-xs text-gray-500">
                  {job.status === "pending" ? "Ringing worker screen..." : "Worker is on the way."}
                </p>
              </div>

              {/* Step 2: Started */}
              <div className="relative">
                <div
                  className={`absolute -left-6 top-1 w-4.5 h-4.5 rounded-full border-2 bg-white flex items-center justify-center ${
                    ["started", "completed"].includes(job.status)
                      ? "border-green-500"
                      : job.status === "accepted"
                      ? "border-orange-500"
                      : "border-gray-200"
                  }`}
                >
                  {["started", "completed"].includes(job.status) ? (
                    <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
                  ) : job.status === "accepted" ? (
                    <div className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-ping" />
                  ) : null}
                </div>
                <p className="text-sm font-bold text-gray-900">Arrived & Work Started</p>
                <p className="text-xs text-gray-500">Check-in & Start PIN verified.</p>
              </div>

              {/* Step 3: Completed */}
              <div className="relative">
                <div
                  className={`absolute -left-6 top-1 w-4.5 h-4.5 rounded-full border-2 bg-white flex items-center justify-center ${
                    job.status === "completed" ? "border-green-500" : "border-gray-200"
                  }`}
                >
                  {job.status === "completed" && <div className="w-2.5 h-2.5 rounded-full bg-green-500" />}
                </div>
                <p className="text-sm font-bold text-gray-900">
                  {job.paymentAcknowledged ? "Completed & Payment Settled" : "Completed · Payment Pending"}
                </p>
                <p className="text-xs text-gray-500">
                  {job.paymentAcknowledged
                    ? `Paid via ${(job.paymentMethod || "upi").toUpperCase()} · 95% net to worker.`
                    : "Choose By Cash or By UPI & acknowledge below."}
                </p>
              </div>
            </div>
          </div>

          {/* Payment Settlement (By Cash / By UPI) & Rating Widget */}
          {job.status === "completed" && (
            <div className="space-y-4">
              <PaymentSettlementCard
                job={job}
                onAcknowledged={(updated) => setJob((prev) => ({ ...prev, ...updated }))}
              />

              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                  <CheckCircle2 size={16} /> Rate Worker Experience
                </div>
                {!ratingSubmitted ? (
                  <>
                    <p className="text-xs text-emerald-700">Rate {worker.fullName || "worker"}:</p>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRating(n)}
                          className="p-1"
                        >
                          <Star
                            size={20}
                            className={n <= rating ? "text-amber-400 fill-amber-400" : "text-gray-300"}
                          />
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Write quick feedback (optional)..."
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs text-gray-800 outline-none focus:border-emerald-400"
                    />
                    <Button size="sm" fullWidth onClick={handleSubmitRating} className="bg-emerald-600 hover:bg-emerald-700">
                      Submit Rating
                    </Button>
                  </>
                ) : (
                  <p className="text-xs text-emerald-600 font-semibold">★ Rated {rating}/5. Thank you!</p>
                )}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-gray-100">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">Budget Escrow:</span>
              <span className="font-black text-gray-900">₹{job.negotiatedPrice || job.budget || 2500}</span>
            </div>
            {job.isEmergency && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-red-600 bg-red-50 p-2 rounded-xl">
                <Zap size={14} />
                <span>1.3x Emergency Priority Rate Applied</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
