import { useState, useCallback, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import { Search, SlidersHorizontal, MapPin, Star, Shield, Clock, X, Map, List, Mic, MicOff, Sparkles } from "lucide-react";
import Button from "../../../components/common/Button.jsx";
import api from "../../../api/axios.js";
import MapView from "./MapView.jsx";
import { toast } from "sonner";
import { resolveProfileImageUrl } from "../../../utils/imageUrl.js";
import { detectCurrentSiteLocation } from "../../../utils/geolocation.js";

const SKILL_OPTIONS = [
  "All Skills", "Plumber", "Electrician", "Carpenter", "Mason", "Painter",
  "Driver", "Security Guard", "Cook", "Maid", "IT Support", "Delivery Executive"
];

const WorkerCard = ({ worker, onHire, onViewProfile }) => {
  const avatarUrl = resolveProfileImageUrl(worker.photoUrl || worker.photo?.url);
  const secondaryList = (worker.secondarySkills || worker.secondarySkill || [])
    .map((s) => s?.skill?.name || s?.name || (typeof s === "string" ? s : null))
    .filter(Boolean);
  const workNatures = Array.isArray(worker.workTypes)
    ? worker.workTypes
    : Array.isArray(worker.workType)
    ? worker.workType
    : [];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -4, boxShadow: "0 20px 40px -10px rgba(59,130,246,0.15)" }}
      className="bg-white rounded-3xl border border-gray-100 p-5 cursor-pointer transition-shadow duration-300"
    >
      <div className="flex items-start gap-4">
        {/* Avatar */}
        <div className="relative shrink-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={worker.fullName || "Worker"}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover border border-gray-200"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-bold text-lg">
              {worker.fullName?.slice(0, 2)?.toUpperCase() || "WK"}
            </div>
          )}
          {worker.verificationStatus === "verified" && (
            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full border-2 border-white flex items-center justify-center">
              <Shield size={10} className="text-white fill-white" />
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <h4 className="font-bold text-gray-900 truncate">
                {worker.fullName || "Worker"}
                {worker.age ? <span className="text-xs font-medium text-gray-400 ml-1.5">• {worker.age} yrs</span> : null}
              </h4>
              {(worker.verificationStatus === "verified" || worker.badges?.includes("Verified Worker")) ? (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold shrink-0">
                  <Shield size={10} /> Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold shrink-0">
                  Pending
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-green-50 text-green-700 text-[10px] font-bold shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                Online
              </span>
            </div>
            <span className="text-sm font-black text-gray-900 shrink-0">
              ₹{worker.dailyRate || worker.hourlyRate || 0}{worker.dailyRate ? "/day" : "/hr"}
            </span>
          </div>
          <p className="text-sm font-medium text-blue-600">
            {worker.primarySkill?.name || worker.customCategory || "Skilled Worker"}
          </p>

          {/* Meta */}
          <div className="flex items-center flex-wrap gap-3 mt-2 text-xs text-gray-500">
            <span className="flex items-center gap-1 font-medium text-amber-600">
              <Star size={12} className="fill-current" />
              {(worker.avgRating || 0).toFixed(1)}
            </span>
            <span className="flex items-center gap-1">
              <Clock size={12} />
              {worker.totalJobsCompleted || 0} jobs
            </span>
            {worker.distanceFromUser !== undefined && worker.distanceFromUser !== null && (
              <span className="flex items-center gap-1 text-emerald-600 font-semibold">
                <MapPin size={12} />
                {(worker.distanceFromUser / 1000).toFixed(1)} km away
              </span>
            )}
            {(worker.location?.city || worker.locationCity || worker.city) && (
              <span className="text-gray-400 truncate max-w-[120px]">
                {worker.location?.city || worker.locationCity || worker.city}
              </span>
            )}
          </div>

          {/* Work nature & secondary skill badges */}
          <div className="flex flex-wrap items-center gap-1.5 mt-3">
            {workNatures.slice(0, 2).map((wType) => (
              <span key={wType} className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200/60 text-[10px] font-bold rounded-full">
                {wType}
              </span>
            ))}
            {secondaryList.slice(0, 2).map((sk) => (
              <span key={sk} className="px-2 py-0.5 bg-gray-100 text-gray-600 text-[10px] font-semibold rounded-full">
                +{sk}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex gap-2 mt-4 pt-4 border-t border-gray-50">
        <Button
          fullWidth
          size="sm"
          onClick={() => onHire(worker)}
          className="shadow-sm shadow-blue-500/20"
        >
          Hire Now
        </Button>
        <Button variant="ghost" size="sm" className="border border-gray-200" onClick={() => onViewProfile(worker)}>
          View Profile
        </Button>
      </div>
    </motion.div>
  );
};

export default function SearchWorkers() {
  const [skill, setSkill] = useState("All Skills");
  const [maxDistance, setMaxDistance] = useState(25);
  const [maxRate, setMaxRate] = useState("");
  const [minRating, setMinRating] = useState(0);
  const [minExperience, setMinExperience] = useState(0);
  const [category, setCategory] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("");
  const [sortBy, setSortBy] = useState("distance");
  const [workers, setWorkers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState(searchParams.get("view") === "map" ? "map" : "list"); // "list" | "map"
  const [showFilters, setShowFilters] = useState(false);
  const [pagination, setPagination] = useState(null);
  const [error, setError] = useState(null);
  const [hasAutoSearched, setHasAutoSearched] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const navigate = useNavigate();

  const startVoiceSearch = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Speech recognition is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = "en-IN";
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
        toast.info("Listening... Speak skill name (e.g. Electrician, Plumber)", { icon: "🎙️" });
      };

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript.toLowerCase();
        let matched = "";

        if (transcript.includes("electr") || transcript.includes("bijli") || transcript.includes("wire")) {
          matched = "Electrician";
        } else if (transcript.includes("plumb") || transcript.includes("nal") || transcript.includes("pipe")) {
          matched = "Plumber";
        } else if (transcript.includes("carp") || transcript.includes("wood") || transcript.includes("furniture")) {
          matched = "Carpenter";
        } else if (transcript.includes("paint") || transcript.includes("rang")) {
          matched = "Painter";
        } else if (transcript.includes("mason") || transcript.includes("mistri") || transcript.includes("brick")) {
          matched = "Mason";
        } else if (transcript.includes("ac") || transcript.includes("cool") || transcript.includes("hvac")) {
          matched = "HVAC Technician";
        } else if (transcript.includes("weld")) {
          matched = "Welder";
        } else {
          matched = transcript.charAt(0).toUpperCase() + transcript.slice(1).trim();
        }

        setSkill(matched);
        toast.success(`Voice Recognized: "${matched}"`, { icon: "⚡" });
        setIsListening(false);
      };

      recognition.onerror = () => {
        setIsListening(false);
        toast.error("Voice input timeout. Please try again.");
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (err) {
      setIsListening(false);
      toast.error("Microphone access could not be initialized");
    }
  };

  useEffect(() => {
    const view = searchParams.get("view");
    if (view === "map" || view === "list") {
      setViewMode(view);
    }
  }, [searchParams]);

  const handleSearch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        maxDistance: maxDistance * 1000,
        minRating,
        sortBy,
      });

      try {
        const detected = await detectCurrentSiteLocation();
        if (detected && Number.isFinite(detected.lat) && Number.isFinite(detected.lng)) {
          params.set("lat", detected.lat);
          params.set("lng", detected.lng);
        }
      } catch {}
      if (skill !== "All Skills") params.set("skill", skill);
      if (maxRate) params.set("maxRate", maxRate);
      if (minExperience) params.set("minExperienceYears", minExperience);
      if (category) params.set("category", category);
      if (availabilityFilter) params.set("availability", availabilityFilter);

      const response = await api.get(`/search/workers?${params.toString()}`);
      setWorkers(response.data.data.workers);
      setPagination(response.data.data.pagination);
    } catch (err) {
      if (err.code === 1) {
        setError("Location access denied. Please allow location to search nearby workers.");
      } else {
        setError(err.response?.data?.message || "Search failed. Please try again.");
      }
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [skill, maxDistance, maxRate, minRating, minExperience, category, availabilityFilter, sortBy]);

  useEffect(() => {
    if (hasAutoSearched) return;

    const autoSearch = async () => {
      try {
        await handleSearch();
      } catch {
        // Ignore failures here; user can still manually search.
      } finally {
        setHasAutoSearched(true);
      }
    };

    autoSearch();
  }, [handleSearch, hasAutoSearched]);

  const handleHire = (worker) => {
    const workerId = worker.id || worker._id || worker.userId?._id || worker.userId;
    navigate("/employer/hire", { state: { worker: { ...worker, id: workerId, _id: workerId } } });
  };

  const handleViewProfile = (worker) => {
    const workerId = worker.id || worker._id || worker.userId?._id || worker.userId;
    if (!workerId) return;
    navigate(`/employer/worker/${workerId}`, {
      state: { distanceFromUser: worker.distanceFromUser },
    });
  };

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Find Workers</h1>
          <p className="text-gray-500 text-sm mt-1">AI-powered matching. Find verified workers near you.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode("list")}
            className={`p-2.5 rounded-xl transition-colors ${viewMode === "list" ? "bg-blue-500 text-white" : "bg-white text-gray-500 border border-gray-200"}`}
          >
            <List size={18} />
          </button>
          <button
            onClick={() => setViewMode("map")}
            className={`p-2.5 rounded-xl transition-colors ${viewMode === "map" ? "bg-blue-500 text-white" : "bg-white text-gray-500 border border-gray-200"}`}
          >
            <Map size={18} />
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch();
        }}
        className="bg-white rounded-3xl border border-gray-100 p-4 shadow-sm"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              list="skill-options"
              value={skill === "All Skills" ? "" : skill}
              onChange={(e) => setSkill(e.target.value || "All Skills")}
              placeholder="Search by skill or category (e.g. Plumber, Electrician)..."
              className="w-full h-11 pl-10 pr-12 bg-gray-50 rounded-2xl border border-gray-100 text-gray-900 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-400/10 transition-all duration-200"
            />
            <button
              type="button"
              onClick={startVoiceSearch}
              title="Voice Search (Hindi / English)"
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-xl transition-all ${
                isListening
                  ? "bg-red-500 text-white animate-pulse shadow-md shadow-red-500/50"
                  : "bg-gray-100 hover:bg-blue-50 text-gray-500 hover:text-blue-600"
              }`}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
            <datalist id="skill-options">
              {SKILL_OPTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl border transition-all duration-200 text-sm font-medium ${showFilters ? "border-blue-500 bg-blue-50 text-blue-600" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}
          >
            <SlidersHorizontal size={16} /> Filters
          </button>
          <Button type="submit" isLoading={isLoading} className="shadow-sm shadow-blue-500/30 whitespace-nowrap">
            Search
          </Button>
        </div>

        {/* Quick Category Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pt-3 pb-1 no-scrollbar">
          {SKILL_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setSkill(opt);
                setHasAutoSearched(false);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors border ${
                skill === opt
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-blue-50 hover:text-blue-600"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        {/* Expandable Filters */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="pt-4 mt-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Distance: {maxDistance} km
                  </label>
                  <input
                    type="range"
                    min={1} max={50} value={maxDistance}
                    onChange={(e) => setMaxDistance(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Min Experience (yrs)</label>
                  <input
                    type="number"
                    min={0}
                    value={minExperience}
                    onChange={(e) => setMinExperience(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-blue-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Max Daily Rate (₹)</label>
                  <input
                    type="number"
                    value={maxRate}
                    onChange={(e) => setMaxRate(e.target.value)}
                    placeholder="e.g. 1000"
                    className="w-full h-10 px-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-blue-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Min Rating: {minRating}★
                  </label>
                  <input
                    type="range"
                    min={0} max={5} step={0.5} value={minRating}
                    onChange={(e) => setMinRating(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Category (optional)</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Plumbing, Electrical"
                    className="w-full h-10 px-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-blue-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Availability</label>
                  <select value={availabilityFilter} onChange={(e) => setAvailabilityFilter(e.target.value)} className="w-full h-10 px-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-blue-400">
                    <option value="">Any</option>
                    <option value="immediate">Immediate</option>
                    <option value="weekdays">Weekdays</option>
                    <option value="weekends">Weekends</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Sort By</label>
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="w-full h-10 px-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-blue-400">
                    <option value="trust">Best Match</option>
                    <option value="distance">Distance</option>
                    <option value="rating">Rating</option>
                    <option value="rate">Rate (low to high)</option>
                  </select>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3 text-red-700 text-sm">
          <X size={16} className="shrink-0" />
          {error}
        </div>
      )}

      {/* Results */}
      {viewMode === "map" ? (
        <MapView workers={workers} onMarkerClick={handleViewProfile} />
      ) : (
        <div>
          {workers.length > 0 && (
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-gray-500">
                <strong className="text-gray-900">{pagination?.total || workers.length}</strong> workers found
              </p>
            </div>
          )}

          {workers.length === 0 && !isLoading && !error && (
            <div className="text-center py-16 bg-white rounded-3xl border border-gray-100 px-4">
              <div className="text-5xl mb-4">🔍</div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">No Matching Workers Found</h3>
              <p className="text-gray-500 max-w-sm mx-auto text-sm mb-4">
                Try selecting &ldquo;All Skills&rdquo; or clearing filters to see all available workers.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSkill("All Skills");
                  setCategory("");
                  setMaxRate("");
                  setMinRating(0);
                  setMinExperience(0);
                  setHasAutoSearched(false);
                }}
              >
                Show All Workers
              </Button>
            </div>
          )}

          <AnimatePresence mode="popLayout">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {workers.map((worker) => {
                const workerId = worker._id || worker.userId?._id || worker.userId;
                return (
                  <WorkerCard
                    key={workerId}
                    worker={worker}
                    onHire={handleHire}
                    onViewProfile={handleViewProfile}
                  />
                );
              })}
            </div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
