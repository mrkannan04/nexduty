import "leaflet/dist/leaflet.css";
import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router";
import {
  Clock,
  MapPin,
  Camera,
  Play,
  CheckCircle,
  AlertTriangle,
  Navigation,
  Radio,
  KeyRound,
  MessageSquare,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import PaymentSettlementCard from "../../components/common/PaymentSettlementCard.jsx";
import { useSocket } from "../../hooks/useSocket.js";
import { playAcceptChime, playSuccessChime } from "../../utils/soundAlert.js";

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

export default function ActiveJob() {
  const { id } = useParams();
  const navigate = useNavigate();
  const socket = useSocket();

  const [job, setJob] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [checkInPhoto, setCheckInPhoto] = useState("");
  const [checkOutPhoto, setCheckOutPhoto] = useState("");
  const [startOtp, setStartOtp] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStreamingGps, setIsStreamingGps] = useState(false);
  const [liveDistanceKm, setLiveDistanceKm] = useState(null);
  const [liveDistanceMeters, setLiveDistanceMeters] = useState(null);
  const [liveEtaMins, setLiveEtaMins] = useState(null);

  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const workerMarkerRef = useRef(null);
  const destMarkerRef = useRef(null);
  const routeLineRef = useRef(null);
  const workerCoordsRef = useRef(null);
  const gpsSimRef = useRef(null);
  const watchIdRef = useRef(null);
  const lastHttpSyncRef = useRef(0);
  const jobRef = useRef(null);
  const socketRef = useRef(socket);

  useEffect(() => {
    jobRef.current = job;
  }, [job]);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  useEffect(() => {
    const fetchJob = async () => {
      try {
        const response = await api.get(`/jobs/${id}`);
        setJob(response.data.data.job);
      } catch (error) {
        console.error(error);
        toast.error("Failed to load active job details");
      } finally {
        setIsLoading(false);
      }
    };
    fetchJob();
    const poll = setInterval(() => {
      const current = jobRef.current;
      if (!current || ["accepted", "started"].includes(current.status) || (current.status === "completed" && !current.paymentAcknowledged)) {
        fetchJob();
      }
    }, 5000);
    return () => clearInterval(poll);
  }, [id]);

  // Listen for cancellation / payment acknowledgement / status updates
  useEffect(() => {
    if (!socket || !id) return;
    const handleStatus = ({ jobId, job: updatedJob, status, message }) => {
      if (jobId === id || jobId === job?.id) {
        setJob((prev) => (prev ? { ...prev, ...(updatedJob || {}), ...(status ? { status } : {}) } : prev));
        if (status === "cancelled") {
          toast.error(message || "Job was cancelled by employer");
        }
      }
    };
    const handlePaymentAck = ({ jobId, job: updatedJob, message }) => {
      if (jobId === id || jobId === job?.id) {
        setJob((prev) => (prev ? { ...prev, ...(updatedJob || {}) } : prev));
        if (message) toast.success(message);
      }
    };
    socket.on("job:status-changed", handleStatus);
    socket.on("job:payment-acknowledged", handlePaymentAck);
    return () => {
      socket.off("job:status-changed", handleStatus);
      socket.off("job:payment-acknowledged", handlePaymentAck);
    };
  }, [socket, id, job?.id]);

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

  const getInitialWorkerCoords = (j, destLat, destLng) => {
    const wp = j?.workerProfile;
    if (wp?.locationLat && wp?.locationLng) {
      return [Number(wp.locationLat), Number(wp.locationLng)];
    }
    if (Array.isArray(wp?.location?.coordinates) && wp.location.coordinates.length >= 2) {
      const [lng, lat] = wp.location.coordinates;
      if (lat && lng) return [Number(lat), Number(lng)];
    }
    return [destLat, destLng];
  };

  const updateMapMarkers = (wLat, wLng, jObj = jobRef.current) => {
    workerCoordsRef.current = { lat: wLat, lng: wLng };
    const activeJob = jObj;
    if (!activeJob) return;
    const [destLat, destLng] = getDestCoords(activeJob);
    const dist = calcDistanceKm(wLat, wLng, destLat, destLng);
    setLiveDistanceKm(dist.toFixed(1));
    setLiveDistanceMeters(Math.round(dist * 1000));
    setLiveEtaMins(dist < 0.15 ? 0 : Math.max(1, Math.round(dist * 3.2)));

    if (!mapInstanceRef.current || !workerMarkerRef.current || !routeLineRef.current) return;
    workerMarkerRef.current.setLatLng([wLat, wLng]);
    routeLineRef.current.setLatLngs([
      [wLat, wLng],
      [destLat, destLng],
    ]);
  };

  // Initialize live navigation map
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current || !job || !L) return;

    const [destLat, destLng] = getDestCoords(job);
    const [startLat, startLng] = getInitialWorkerCoords(job, destLat, destLng);

    const map = L.map(mapRef.current, {
      center: [(destLat + startLat) / 2, (destLng + startLng) / 2],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
    }).addTo(map);

    const destIcon = L.divIcon({
      html: `<div style="background:#2563eb;color:white;width:36px;height:36px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;border:3px solid white;box-shadow:0 4px 12px rgba(37,99,235,0.45);"><span style="transform:rotate(45deg);font-size:14px;">📍</span></div>`,
      className: "",
      iconSize: [36, 36],
      iconAnchor: [18, 36],
    });

    destMarkerRef.current = L.marker([destLat, destLng], { icon: destIcon })
      .addTo(map)
      .bindPopup(`<b>Job Location</b><br/>${job.location?.address || "Work Site"}`)
      .openPopup();

    // 100-meter start-work geofence indicator
    L.circle([destLat, destLng], {
      radius: 100,
      color: "#16a34a",
      fillColor: "#22c55e",
      fillOpacity: 0.12,
      weight: 1.5,
      dashArray: "4, 4",
    }).addTo(map);

    const workerIcon = L.divIcon({
      html: `<div style="background:#f97316;color:white;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid white;box-shadow:0 4px 14px rgba(249,115,22,0.55);font-size:16px;">👷</div>`,
      className: "",
      iconSize: [38, 38],
      iconAnchor: [19, 19],
    });

    workerMarkerRef.current = L.marker([startLat, startLng], { icon: workerIcon })
      .addTo(map)
      .bindPopup("Your Live Location");

    routeLineRef.current = L.polyline(
      [
        [startLat, startLng],
        [destLat, destLng],
      ],
      { color: "#f97316", weight: 4, dashArray: "6, 8" }
    ).addTo(map);

    workerCoordsRef.current = { lat: startLat, lng: startLng };
    const dist = calcDistanceKm(startLat, startLng, destLat, destLng);
    setLiveDistanceKm(dist.toFixed(1));
    setLiveDistanceMeters(Math.round(dist * 1000));
    setLiveEtaMins(dist < 0.15 ? 0 : Math.max(1, Math.round(dist * 3.2)));

    if (Math.abs(startLat - destLat) > 0.0005 || Math.abs(startLng - destLng) > 0.0005) {
      map.fitBounds(
        [
          [startLat, startLng],
          [destLat, destLng],
        ],
        { padding: [50, 50], maxZoom: 15 }
      );
    }

    mapInstanceRef.current = map;

    return () => {
      if (gpsSimRef.current) clearInterval(gpsSimRef.current);
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [job?.id]);

  // Emit GPS location to Employer in real time (Socket.IO + periodic HTTP sync)
  const emitLocationToEmployer = (lat, lng) => {
    const activeJob = jobRef.current;
    if (!activeJob) return;

    const employerUserId = activeJob.employerUserId || activeJob.employerProfile?.userId;
    if (socketRef.current) {
      socketRef.current.emit("worker:location-update", {
        lat,
        lng,
        jobId: activeJob.id || activeJob._id || id,
        employerUserId,
      });
    }

    const now = Date.now();
    if (now - lastHttpSyncRef.current > 10000) {
      lastHttpSyncRef.current = now;
      api.put("/worker/location", { lat, lng }).catch(() => {});
    }

    updateMapMarkers(lat, lng, activeJob);
  };

  const stopGpsWatch = () => {
    if (gpsSimRef.current) clearInterval(gpsSimRef.current);
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsStreamingGps(false);
  };

  const startGpsWatch = (silent = true) => {
    if (!navigator.geolocation) {
      if (!silent) toast.error("Geolocation is not supported by your browser.");
      return;
    }
    if (watchIdRef.current !== null) return;

    setIsStreamingGps(true);
    if (!silent) toast.success("Live GPS streaming started!", { icon: "📡" });

    // Immediate single reading + continuous watch
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        emitLocationToEmployer(pos.coords.latitude, pos.coords.longitude);
        const [destLat, destLng] = getDestCoords(jobRef.current);
        if (mapInstanceRef.current && (Math.abs(pos.coords.latitude - destLat) > 0.0005 || Math.abs(pos.coords.longitude - destLng) > 0.0005)) {
          mapInstanceRef.current.fitBounds(
            [
              [pos.coords.latitude, pos.coords.longitude],
              [destLat, destLng],
            ],
            { padding: [50, 50], maxZoom: 15 }
          );
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        emitLocationToEmployer(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        if (!silent) toast.error(err.message || "Unable to read GPS location");
        setIsStreamingGps(false);
        watchIdRef.current = null;
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  // Automatically stream worker GPS as soon as job is accepted/started
  useEffect(() => {
    if (!job) return;
    if (["accepted", "started"].includes(job.status)) {
      startGpsWatch(true);
    } else if (["completed", "cancelled", "rejected"].includes(job.status)) {
      stopGpsWatch();
    }
  }, [job?.id, job?.status]);

  // Re-emit current position once Socket.IO finishes connecting
  useEffect(() => {
    if (!socket || !job || !["accepted", "started"].includes(job.status)) return;
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => emitLocationToEmployer(pos.coords.latitude, pos.coords.longitude),
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 8000 }
    );
  }, [socket, job?.id]);

  // Toggle Real Browser GPS Stream
  const toggleLiveGps = () => {
    if (isStreamingGps) {
      stopGpsWatch();
      toast.info("Live GPS broadcast paused");
      return;
    }
    startGpsWatch(false);
  };

  const handlePhotoUpload = (e, setter) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        setter(canvas.toDataURL("image/jpeg", 0.72));
        toast.success("Photo attached!");
      };
      img.onerror = () => setter(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleStartJob = async () => {
    setIsSubmitting(true);
    try {
      let currentCoords = workerCoordsRef.current;
      if (navigator.geolocation) {
        try {
          const pos = await new Promise((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 6000,
              maximumAge: 10000,
            })
          );
          currentCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          updateMapMarkers(currentCoords.lat, currentCoords.lng);
        } catch {}
      }

      const [destLat, destLng] = getDestCoords(jobRef.current);
      if (currentCoords && destLat && destLng) {
        const distM = Math.round(calcDistanceKm(currentCoords.lat, currentCoords.lng, destLat, destLng) * 1000);
        setLiveDistanceMeters(distM);
        if (distM > 100) {
          toast.error(`You are ${distM}m away. Move within 100m (50–100m range) of the work site to start work.`);
          setIsSubmitting(false);
          return;
        }
      }

      const response = await api.patch(`/jobs/${id}/start`, {
        checkInPhoto,
        ...(startOtp.trim() ? { startOtp: startOtp.trim() } : {}),
        ...(currentCoords ? { workerLat: currentCoords.lat, workerLng: currentCoords.lng } : {}),
      });
      setJob(response.data.data.job);
      playAcceptChime();
      toast.success("Work started! Employer has been notified live.");
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to start job");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteJob = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const response = await api.patch(`/jobs/${id}/complete`, {
        ...(checkOutPhoto ? { checkOutPhoto } : {}),
      });
      const updated = response.data?.data?.job;
      if (updated) {
        setJob(updated);
      } else {
        setJob((prev) => (prev ? { ...prev, status: "completed" } : prev));
      }
      stopGpsWatch();
      playSuccessChime();
      const payout = response.data?.data?.workerPayout;
      toast.success(
        payout
          ? `Job completed! ₹${payout} credited to your wallet.`
          : "Job completed! Funds released to your wallet."
      );
    } catch (error) {
      console.error("Complete job error:", error);
      toast.error(error.response?.data?.message || error.message || "Failed to complete job");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 gap-4">
        <AlertTriangle size={48} className="text-red-500" />
        <h2 className="text-xl font-bold">Job Not Found</h2>
        <Button onClick={() => navigate("/worker/dashboard")}>Go to Dashboard</Button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black tracking-widest text-orange-500 uppercase">
            {job.jobId} · {job.status.toUpperCase()}
          </span>
          <h1 className="text-2xl font-black text-gray-900">Active Job & Live Route</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Share live GPS with the employer, check in, and complete work for payout.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              navigate("/worker/chat", {
                state: {
                  participantId: job.employerUserId || job.employerProfile?.userId,
                  jobId: job.id || job._id,
                },
              })
            }
          >
            <MessageSquare size={15} /> Message Employer
          </Button>
          <Button
            size="sm"
            onClick={toggleLiveGps}
            className={isStreamingGps ? "bg-red-500 hover:bg-red-600" : "bg-orange-500 hover:bg-orange-600"}
          >
            {isStreamingGps ? (
              <>
                <Radio size={15} className="animate-ping" /> Stop GPS Stream
              </>
            ) : (
              <>
                <Navigation size={15} /> Stream Live GPS
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Live Navigation Map */}
      <div className="bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm h-72 relative">
        <div ref={mapRef} className="w-full h-full z-0" />
        {liveDistanceKm !== null && (
          <div className="absolute top-3 left-3 z-[1000] bg-white/95 backdrop-blur px-3.5 py-2 rounded-2xl shadow-md border border-gray-100 flex items-center gap-2.5">
            <Navigation size={15} className="text-orange-500" />
            <div className="text-xs">
              <span className="font-black text-gray-900">{liveEtaMins > 0 ? `${liveEtaMins} min away` : "At Job Site"}</span>
              <span className="text-gray-500 ml-1">({liveDistanceKm} km)</span>
            </div>
          </div>
        )}
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${getDestCoords(job).join(",")}`}
          target="_blank"
          rel="noreferrer"
          className="absolute top-3 right-3 z-[1000] bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-xl shadow text-xs font-bold flex items-center gap-1.5"
        >
          <Navigation size={13} /> Directions
        </a>
        <div className="absolute bottom-3 left-3 z-[1000] bg-white/90 backdrop-blur px-3 py-1.5 rounded-xl shadow text-xs font-bold text-gray-800 flex items-center gap-1.5 max-w-[85%]">
          <MapPin size={14} className="text-blue-600 shrink-0" />
          <span className="truncate">{job.location?.address || "Work Site"}</span>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 p-6 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{job.title}</h2>
            <p className="text-sm text-gray-500 mt-1">{job.description}</p>
            {job.employerProfile && (
              <p className="text-xs text-gray-500 mt-2 flex items-center gap-1.5">
                <Building2 size={14} className="text-blue-500" />
                Employer: <span className="font-bold text-gray-800">{job.employerProfile.companyName || job.employerProfile.fullName}</span>
              </p>
            )}
          </div>
          <div className="bg-emerald-50 px-4 py-2.5 rounded-2xl border border-emerald-100 text-right shrink-0">
            <span className="text-[10px] font-bold uppercase text-emerald-600 block">Your Payout</span>
            <span className="text-2xl font-black text-emerald-700">₹{job.negotiatedPrice || job.budget}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-gray-600">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-orange-500" />
            <span>
              {job.workDate || "Today"} · {job.startTime} ({job.duration})
            </span>
          </div>
        </div>

        {job.status === "accepted" && (
          <div className="space-y-4 pt-4 border-t border-gray-100">
            <h3 className="font-bold text-gray-900 text-sm">Step 1: Arrive & Check-in (Within 100m of Work Site)</h3>
            <p className="text-xs text-gray-500">
              You must be within 50–100 meters of the employer&apos;s location to start work. Ask the employer for the 4-digit Start PIN and capture check-in photo.
            </p>

            {liveDistanceMeters !== null && (
              <div
                className={`p-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                  liveDistanceMeters <= 100
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-amber-50 border-amber-200 text-amber-800"
                }`}
              >
                <span>
                  {liveDistanceMeters <= 100
                    ? `✓ Within Start Zone (${liveDistanceMeters}m away ≤ 100m) — Ready to Start!`
                    : `Distance to site: ${liveDistanceMeters}m (move within 100m to start work)`}
                </span>
                <button
                  type="button"
                  onClick={() => startGpsWatch(false)}
                  className="px-2.5 py-1 rounded-xl bg-white border border-gray-200 text-[11px] font-bold text-gray-700 shrink-0"
                >
                  Refresh GPS
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-gray-600 flex items-center gap-1 mb-1.5">
                  <KeyRound size={13} className="text-orange-500" /> Start PIN (optional in dev)
                </label>
                <input
                  type="tel"
                  maxLength={4}
                  value={startOtp}
                  onChange={(e) => setStartOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder={job.startOtp ? `e.g. ${job.startOtp}` : "4-digit PIN"}
                  className="w-full h-10 px-3.5 rounded-xl border border-gray-200 text-sm font-mono font-bold outline-none focus:border-orange-500"
                />
              </div>
              <div className="flex items-end">
                <label className="w-full h-10 px-4 rounded-2xl border border-dashed border-gray-300 hover:bg-gray-50 flex items-center justify-center gap-2 text-sm font-semibold text-gray-700 cursor-pointer transition-colors">
                  <Camera size={16} />
                  <span>{checkInPhoto ? "✓ Check-in Photo Attached" : "Upload Check-in Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => handlePhotoUpload(e, setCheckInPhoto)}
                  />
                </label>
              </div>
            </div>

            <Button
              fullWidth
              onClick={handleStartJob}
              isLoading={isSubmitting}
              className="bg-green-600 hover:bg-green-700 shadow-lg shadow-green-500/20"
            >
              <Play size={16} /> Start Work
            </Button>
          </div>
        )}

        {job.status === "started" && (
          <div className="space-y-4 pt-4 border-t border-gray-100">
            <h3 className="font-bold text-gray-900 text-sm">Step 2: Complete Task & Claim Payout</h3>
            <p className="text-xs text-gray-500">
              Once finished, take a completion photo and submit to release 95% net payout into your wallet.
            </p>

            <div className="flex items-center gap-3">
              <label className="px-4 py-2 rounded-2xl border border-dashed border-gray-300 hover:bg-gray-50 inline-flex items-center gap-2 text-sm font-semibold text-gray-700 cursor-pointer transition-colors">
                <Camera size={16} />
                <span>{checkOutPhoto ? "✓ After Photo Attached" : "Upload Completion Photo"}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handlePhotoUpload(e, setCheckOutPhoto)}
                />
              </label>
            </div>

            <Button
              fullWidth
              onClick={handleCompleteJob}
              isLoading={isSubmitting}
              className="bg-orange-500 hover:bg-orange-600 shadow-lg shadow-orange-500/20"
            >
              <CheckCircle size={16} /> Complete Work & Claim Payout
            </Button>
          </div>
        )}

        {job.status === "completed" && (
          <div className="space-y-4">
            <PaymentSettlementCard
              job={job}
              onAcknowledged={(updated) => setJob((prev) => ({ ...prev, ...updated }))}
            />
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900 text-sm">Ticket Completed</p>
                <p className="text-xs text-slate-500">
                  {job.paymentAcknowledged
                    ? `₹${job.workerPayout || 0} credited to your NexDuty wallet.`
                    : "Acknowledge Cash or UPI payment above to release earnings."}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button variant="secondary" size="sm" onClick={() => navigate("/worker/jobs")}>
                  My Jobs
                </Button>
                <Button size="sm" onClick={() => navigate("/worker/earnings")} className="bg-emerald-600 hover:bg-emerald-700">
                  View Earnings
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
