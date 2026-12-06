import { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronRight, ChevronLeft, Briefcase, MapPin,
  Calendar, Clock, DollarSign, User, CheckCircle, Zap, Navigation, Search, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import Input from "../../components/common/Input.jsx";
import LocationPickerMap from "../../components/common/LocationPickerMap.jsx";
import { resolveProfileImageUrl } from "../../utils/imageUrl.js";

const STEPS = [
  { id: 1, label: "Work Details", icon: Clock },
  { id: 2, label: "Job Info", icon: Briefcase },
  { id: 3, label: "Location", icon: MapPin },
  { id: 4, label: "Review", icon: CheckCircle },
];

const WORK_TYPES = ["Full Time", "Part Time", "Contract", "Temporary", "One-time Task"];
const DURATIONS = ["1 Hour", "2 Hours", "4 Hours", "Half Day (5h)", "Full Day (8h)", "Multi-Day"];
const SKILL_CATEGORIES = [
  "Plumber", "Electrician", "Carpenter", "Mason", "Painter",
  "AC Technician", "Welder", "Driver", "Security Guard",
  "Cook", "Maid", "Babysitter", "Cleaner",
  "Delivery Executive", "Helper / Loader", "IT Support", "All Skills",
];

export default function HireFlow() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const worker = state?.worker; // Pre-filled when hiring a specific worker; null when posting open broadcast job
  const isBroadcastMode = !worker;

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [locationMode, setLocationMode] = useState("gps"); // "gps" | "map" | "manual"
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [isGeocodingAddress, setIsGeocodingAddress] = useState(false);

  // Form state
  const todayStr = new Date().toISOString().split("T")[0];
  const [form, setForm] = useState({
    // Step 1
    requiredSkill: worker?.primarySkill?.name || "Plumber",
    maxDistanceKm: 25,
    workType: "One-time Task", numberOfWorkers: 1,
    workDate: todayStr, startTime: "10:00", duration: "4 Hours",
    // Step 2
    title: "",
    description: "",
    budget: worker?.dailyRate ? String(worker.dailyRate) : "500",
    specialInstructions: "", isEmergency: false,
    // Step 3
    locationAddress: "", locationLat: "", locationLng: "",
    useCurrentLocation: false,
  });

  const update = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const reverseGeocodeCoords = useCallback(async (lat, lng) => {
    try {
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
      );
      const geo = await geoRes.json();
      return geo.display_name || "";
    } catch {
      return "";
    }
  }, []);

  const applySelectedCoords = useCallback(
    async (lat, lng, silentAddrLookup = false) => {
      const latNum = Number(lat);
      const lngNum = Number(lng);
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return;

      setForm((f) => ({
        ...f,
        locationLat: latNum.toFixed(6),
        locationLng: lngNum.toFixed(6),
        locationAddress: f.locationAddress || `Pinned Location (${latNum.toFixed(4)}, ${lngNum.toFixed(4)})`,
      }));

      const resolvedAddr = await reverseGeocodeCoords(latNum, lngNum);
      if (resolvedAddr) {
        setForm((f) => ({ ...f, locationAddress: resolvedAddr }));
      } else if (!silentAddrLookup) {
        setForm((f) => ({
          ...f,
          locationAddress: f.locationAddress || `Pinned Location (${latNum.toFixed(4)}, ${lngNum.toFixed(4)})`,
        }));
      }
    },
    [reverseGeocodeCoords]
  );

  const detectEmployerLocation = (silent = true) => {
    if (!navigator.geolocation) {
      if (!silent) {
        toast.error("GPS not supported in this browser. Please select on map or enter manually.");
        setLocationMode("map");
      }
      return;
    }

    if (!silent) {
      setLocationMode("gps");
      setIsLocatingGps(true);
    }

    const onSuccess = async (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const resolvedAddr = await reverseGeocodeCoords(lat, lng);

      setForm((f) => ({
        ...f,
        useCurrentLocation: true,
        locationLat: f.locationLat && silent ? f.locationLat : lat.toFixed(6),
        locationLng: f.locationLng && silent ? f.locationLng : lng.toFixed(6),
        locationAddress:
          f.locationAddress && silent
            ? f.locationAddress
            : resolvedAddr || `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      }));
      setIsLocatingGps(false);
      if (!silent) toast.success("Current GPS location captured & pinned!");
    };

    const onHighAccuracyFail = () => {
      // Fallback to coarse/network location if high-accuracy GPS times out indoors
      navigator.geolocation.getCurrentPosition(
        onSuccess,
        () => {
          setIsLocatingGps(false);
          if (!silent) {
            toast.error("GPS signal unavailable. Switched to Map & Manual entry — please pin or type your location.");
            setLocationMode("map");
          }
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onHighAccuracyFail, {
      enableHighAccuracy: true,
      timeout: 7000,
    });
  };

  const handleFindAddressOnMap = async () => {
    const query = String(form.locationAddress || "").trim();
    if (!query) {
      toast.error("Please enter an address or landmark first");
      return;
    }
    setIsGeocodingAddress(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
      );
      const results = await res.json();
      if (Array.isArray(results) && results.length > 0) {
        const hit = results[0];
        const latNum = Number(hit.lat);
        const lngNum = Number(hit.lon);
        setForm((f) => ({
          ...f,
          useCurrentLocation: false,
          locationLat: latNum.toFixed(6),
          locationLng: lngNum.toFixed(6),
          locationAddress: hit.display_name || query,
        }));
        setLocationMode("map");
        toast.success("Address pinned on map!");
      } else {
        toast.warning("Address not found automatically. Please tap the exact spot on the map or enter Lat/Lng manually.");
        setLocationMode("map");
      }
    } catch {
      toast.error("Could not search address right now. Please tap on the map or enter Latitude & Longitude.");
    } finally {
      setIsGeocodingAddress(false);
    }
  };

  useEffect(() => {
    detectEmployerLocation(true);
  }, []);

  const validateStep = () => {
    if (step === 1) {
      if (!form.workType || !form.workDate || !form.startTime || !form.duration) {
        toast.error("Please fill all work detail fields"); return false;
      }
    }
    if (step === 2) {
      if (!form.title || !form.description || !form.budget) {
        toast.error("Please fill title, description and budget"); return false;
      }
      if (Number(form.budget) <= 0) { toast.error("Budget must be greater than 0"); return false; }
    }
    if (step === 3) {
      const hasCoords =
        Number.isFinite(parseFloat(form.locationLat)) &&
        Number.isFinite(parseFloat(form.locationLng)) &&
        parseFloat(form.locationLat) !== 0 &&
        parseFloat(form.locationLng) !== 0;

      if (!form.locationAddress?.trim() && !hasCoords) {
        toast.error("Please capture GPS, pick a spot on the map, or enter address / coordinates");
        return false;
      }
      if (!form.locationAddress?.trim() && hasCoords) {
        update(
          "locationAddress",
          `Pinned Coordinates (${parseFloat(form.locationLat).toFixed(4)}, ${parseFloat(form.locationLng).toFixed(4)})`
        );
      }
    }
    return true;
  };

  const nextStep = () => { if (validateStep()) setStep((s) => Math.min(4, s + 1)); };
  const prevStep = () => setStep((s) => Math.max(1, s - 1));

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const payload = {
        ...(worker ? { workerId: worker.id || worker._id } : {}),
        ...(isBroadcastMode ? { requiredSkill: form.requiredSkill, maxDistanceKm: Number(form.maxDistanceKm) || 25 } : {}),
        title: form.title,
        description: form.description,
        workType: form.workType,
        numberOfWorkers: form.numberOfWorkers,
        workDate: form.workDate,
        startTime: form.startTime,
        duration: form.duration,
        budget: Number(form.budget),
        specialInstructions: form.specialInstructions,
        isEmergency: form.isEmergency,
        location: {
          address: form.locationAddress,
          coordinates: [
            parseFloat(form.locationLng) || worker?.locationLng || worker?.location?.coordinates?.[0] || 77.5946,
            parseFloat(form.locationLat) || worker?.locationLat || worker?.location?.coordinates?.[1] || 12.9716,
          ],
        },
      };

      const res = await api.post("/jobs", payload);
      const createdJob = res.data?.data?.job;
      const trackId = createdJob?.id || createdJob?._id;
      const matched = createdJob?.matchedWorkerCount;
      toast.success(
        isBroadcastMode
          ? `Alert sent to ${matched || "nearby"} ${form.requiredSkill} worker(s)! Opening live radar...`
          : "Alert sent to worker! Opening live tracking radar..."
      );
      if (trackId) {
        navigate(`/employer/jobs/track/${trackId}`);
      } else {
        navigate("/employer/work-tickets");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to create job.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-900">
          {isBroadcastMode ? "Post a Job (Alert Nearby Workers)" : "Hire Worker"}
        </h1>
        {worker ? (
          <p className="text-sm text-gray-500 mt-1 flex items-center gap-1.5">
            <User size={14} /> Hiring: <span className="font-semibold text-gray-700">{worker.fullName || "Selected Worker"}</span>
          </p>
        ) : (
          <p className="text-sm text-gray-500 mt-1">
            All nearby workers matching your skill will get a live Rapido-style booking alert. First to accept gets assigned!
          </p>
        )}
      </div>

      {/* Step indicator */}
      <div className="bg-white rounded-3xl border border-gray-100 p-4">
        <div className="flex items-center justify-between">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const isActive = step === s.id;
            const isDone = step > s.id;
            return (
              <div key={s.id} className="flex items-center flex-1">
                <div className="flex flex-col items-center gap-1">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all ${
                    isDone ? "bg-green-500" : isActive ? "bg-orange-500" : "bg-gray-100"
                  }`}>
                    {isDone
                      ? <CheckCircle size={18} className="text-white" />
                      : <Icon size={18} className={isActive ? "text-white" : "text-gray-400"} />
                    }
                  </div>
                  <span className={`text-[10px] font-bold hidden sm:block ${isActive ? "text-orange-500" : isDone ? "text-green-500" : "text-gray-400"}`}>
                    {s.label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div className={`flex-1 h-0.5 mx-2 transition-colors ${isDone ? "bg-green-400" : "bg-gray-100"}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.2 }}
          className="bg-white rounded-3xl border border-gray-100 p-6 space-y-5"
        >
          {/* ── Step 1: Work Details ── */}
          {step === 1 && (
            <>
              <h2 className="text-lg font-black text-gray-900">Work Details</h2>
              {isBroadcastMode && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-blue-50/70 rounded-2xl border border-blue-100">
                  <div>
                    <label className="text-xs font-bold text-blue-900 uppercase tracking-wider block mb-1.5">
                      Required Skill *
                    </label>
                    <select
                      value={form.requiredSkill}
                      onChange={(e) => update("requiredSkill", e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-blue-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:border-blue-500"
                    >
                      {SKILL_CATEGORIES.map((sk) => (
                        <option key={sk} value={sk}>{sk}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-blue-900 uppercase tracking-wider block mb-1.5">
                      Nearby Radius ({form.maxDistanceKm} km)
                    </label>
                    <select
                      value={form.maxDistanceKm}
                      onChange={(e) => update("maxDistanceKm", Number(e.target.value))}
                      className="w-full h-11 px-3.5 bg-white border border-blue-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:border-blue-500"
                    >
                      <option value={5}>Within 5 km</option>
                      <option value={15}>Within 15 km</option>
                      <option value={25}>Within 25 km</option>
                      <option value={50}>Within 50 km</option>
                    </select>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Work Type</label>
                  <div className="flex flex-wrap gap-2">
                    {WORK_TYPES.map((t) => (
                      <button
                        key={t}
                        onClick={() => update("workType", t)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                          form.workType === t
                            ? "bg-orange-500 text-white border-orange-500"
                            : "border-gray-200 text-gray-600 hover:border-orange-300"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <Input label="Work Date" type="date" leftIcon={Calendar}
                  value={form.workDate} onChange={(e) => update("workDate", e.target.value)} />
                <Input label="Start Time" type="time" leftIcon={Clock}
                  value={form.startTime} onChange={(e) => update("startTime", e.target.value)} />
                <div className="col-span-2">
                  <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Duration</label>
                  <div className="flex flex-wrap gap-2">
                    {DURATIONS.map((d) => (
                      <button
                        key={d}
                        onClick={() => update("duration", d)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                          form.duration === d
                            ? "bg-orange-500 text-white border-orange-500"
                            : "border-gray-200 text-gray-600 hover:border-orange-300"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
                <Input label="Number of Workers" type="number" min={1} max={50}
                  value={form.numberOfWorkers} onChange={(e) => update("numberOfWorkers", e.target.value)} />
              </div>
            </>
          )}

          {/* ── Step 2: Job Info ── */}
          {step === 2 && (
            <>
              <h2 className="text-lg font-black text-gray-900">Job Information</h2>
              <Input label="Job Title" placeholder="e.g., Fix water pipe in bathroom"
                value={form.title} onChange={(e) => update("title", e.target.value)} />
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => update("description", e.target.value)}
                  placeholder="Describe the work in detail. Include any special requirements..."
                  rows={4}
                  className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-400/10 transition-all resize-none"
                />
              </div>
              <Input label="Budget (₹)" type="number" leftIcon={DollarSign}
                placeholder="e.g., 500"
                value={form.budget} onChange={(e) => update("budget", e.target.value)} />
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Special Instructions (optional)</label>
                <textarea
                  value={form.specialInstructions}
                  onChange={(e) => update("specialInstructions", e.target.value)}
                  placeholder="e.g., Bring your own tools. Gate code: 1234"
                  rows={2}
                  className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-400/10 transition-all resize-none"
                />
              </div>
              <label className="flex items-center gap-3 cursor-pointer p-3 bg-red-50 rounded-2xl border border-red-100">
                <input
                  type="checkbox"
                  checked={form.isEmergency}
                  onChange={(e) => update("isEmergency", e.target.checked)}
                  className="w-4 h-4 accent-orange-500"
                />
                <div>
                  <div className="text-sm font-bold text-red-700 flex items-center gap-1">
                    <Zap size={14} /> Emergency Hire
                  </div>
                  <p className="text-xs text-red-500">Worker gets priority alert. May cost more.</p>
                </div>
              </label>
            </>
          )}

          {/* ── Step 3: Location (3 Modes: Current GPS, Map Pin, Manual Address + Lat/Lng) ── */}
          {step === 3 && (
            <>
              <div>
                <h2 className="text-lg font-black text-gray-900">Work Location</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Choose any of the 3 options below to set your exact job site location.
                </p>
              </div>

              {/* 3 Option Selector Tabs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => detectEmployerLocation(false)}
                  className={`flex items-center justify-center gap-2 px-3 py-3 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
                    locationMode === "gps"
                      ? "bg-orange-500 text-white border-orange-500 shadow-sm"
                      : "bg-orange-50/70 text-orange-700 border-orange-200 hover:bg-orange-100"
                  }`}
                >
                  {isLocatingGps ? <Loader2 size={15} className="animate-spin" /> : <Navigation size={15} />}
                  <span>1. Current GPS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLocationMode("map")}
                  className={`flex items-center justify-center gap-2 px-3 py-3 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
                    locationMode === "map"
                      ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                      : "bg-blue-50/70 text-blue-700 border-blue-200 hover:bg-blue-100"
                  }`}
                >
                  <MapPin size={15} />
                  <span>2. Pick on Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLocationMode("manual")}
                  className={`flex items-center justify-center gap-2 px-3 py-3 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
                    locationMode === "manual"
                      ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                      : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <Search size={15} />
                  <span>3. Manual Entry</span>
                </button>
              </div>

              {/* Interactive Map Pin Selector (always visible in map mode, compact preview in gps/manual) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-gray-700">
                    {locationMode === "map"
                      ? "Tap anywhere on the map or drag the orange pin to exact site"
                      : "Pinned Site Preview (tap map to adjust pin)"}
                  </span>
                  {form.locationLat && form.locationLng && (
                    <span className="font-mono text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                      {Number(form.locationLat).toFixed(4)}, {Number(form.locationLng).toFixed(4)}
                    </span>
                  )}
                </div>
                <LocationPickerMap
                  lat={form.locationLat}
                  lng={form.locationLng}
                  height={locationMode === "map" ? "260px" : "180px"}
                  onSelect={(nextLat, nextLng) => {
                    setForm((f) => ({ ...f, useCurrentLocation: false }));
                    applySelectedCoords(nextLat, nextLng, false);
                  }}
                />
              </div>

              {/* Manual Address + Geocode Search + Manual Lat/Lng Inputs */}
              <div className="space-y-3 pt-1">
                <div className="flex flex-col sm:flex-row gap-2 items-end">
                  <div className="flex-1 w-full">
                    <Input
                      label="Work Site Address *"
                      placeholder="e.g., 15, MG Road, Bangalore, Karnataka 560001"
                      leftIcon={MapPin}
                      value={form.locationAddress}
                      onChange={(e) => update("locationAddress", e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    isLoading={isGeocodingAddress}
                    onClick={handleFindAddressOnMap}
                    className="h-[46px] shrink-0 w-full sm:w-auto"
                  >
                    <Search size={14} /> Pin Address
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Latitude"
                    type="number"
                    step="any"
                    placeholder="e.g., 12.971600"
                    value={form.locationLat}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        useCurrentLocation: false,
                        locationLat: e.target.value,
                      }))
                    }
                  />
                  <Input
                    label="Longitude"
                    type="number"
                    step="any"
                    placeholder="e.g., 77.594600"
                    value={form.locationLng}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        useCurrentLocation: false,
                        locationLng: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            </>
          )}

          {/* ── Step 4: Review & Send ── */}
          {step === 4 && (
            <>
              <h2 className="text-lg font-black text-gray-900">Review & Send</h2>
              {worker ? (
                <div className="flex items-center gap-3 p-4 bg-orange-50 rounded-2xl border border-orange-100">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white font-bold overflow-hidden">
                    {resolveProfileImageUrl(worker.photoUrl || worker.photo?.url) ? (
                      <img
                        src={resolveProfileImageUrl(worker.photoUrl || worker.photo?.url)}
                        alt={worker.fullName || "Worker"}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      worker.fullName?.slice(0, 2) || "W"
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">{worker.fullName || "Selected Worker"}</p>
                    <p className="text-xs text-gray-500">★ {worker.avgRating?.toFixed(1) || "New"} · {worker.dailyRate ? `₹${worker.dailyRate}/day` : "Rate TBD"}</p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
                  <p className="font-bold text-blue-900 text-sm">
                    Broadcasting to Nearby "{form.requiredSkill}" Workers ({form.maxDistanceKm} km radius)
                  </p>
                  <p className="text-xs text-blue-700 mt-0.5">
                    Matching available workers will receive a live ringing order popup immediately.
                  </p>
                </div>
              )}

              <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
                {[
                  ...(isBroadcastMode ? [{ label: "Required Skill", value: form.requiredSkill }] : []),
                  { label: "Job Title", value: form.title },
                  { label: "Work Type", value: form.workType },
                  { label: "Date & Time", value: `${form.workDate} at ${form.startTime}` },
                  { label: "Duration", value: form.duration },
                  { label: "Budget", value: `₹${form.budget}` },
                  { label: "Location", value: form.locationAddress },
                  { label: "Emergency", value: form.isEmergency ? "⚡ Yes" : "No" },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between items-start">
                    <span className="text-xs font-semibold text-gray-500">{label}</span>
                    <span className="text-xs font-bold text-gray-900 text-right max-w-[55%]">{value || "—"}</span>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-blue-50 rounded-2xl text-xs text-blue-700">
                💡 Budget will be held in escrow and released to the worker upon job completion.
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className="flex gap-3">
        {step > 1 && (
          <Button variant="secondary" onClick={prevStep} className="flex-1">
            <ChevronLeft size={18} /> Back
          </Button>
        )}
        {step < 4 ? (
          <Button onClick={nextStep} className="flex-1">
            Next <ChevronRight size={18} />
          </Button>
        ) : (
          <Button onClick={handleSubmit} isLoading={isSubmitting} className="flex-1 shadow-lg shadow-orange-500/30">
            <Zap size={18} /> Send Work Ticket
          </Button>
        )}
      </div>
    </div>
  );
}
