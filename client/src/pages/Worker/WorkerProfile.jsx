import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Star, Shield, Briefcase, MapPin, Award,
  Camera, Edit3, Save, X, Phone, Clock, Navigation, Search, Loader2,
} from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { selectCurrentUser, updateUser } from "../../redux/slices/authSlice.js";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import Input from "../../components/common/Input.jsx";
import ProfileAvatar from "../../components/common/ProfileAvatar.jsx";
import { AvatarPickerField, AvatarPickerModal } from "../../components/common/AvatarPicker.jsx";
import LocationPickerMap from "../../components/common/LocationPickerMap.jsx";
import { SKILL_CATEGORIES } from "../../utils/constants.js";
import {
  detectCurrentSiteLocation,
  reverseGeocodeCoords,
  geocodeAddressQuery,
} from "../../utils/geolocation.js";

function StarRating({ rating }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          size={14}
          className={s <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "text-gray-200"}
        />
      ))}
    </div>
  );
}

export default function WorkerProfile() {
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);

  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [locMode, setLocMode] = useState("gps"); // "gps" | "map" | "manual"
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [isSearchingAddr, setIsSearchingAddr] = useState(false);

  // Edit forms states
  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    age: "",
    photoUrl: "",
    gender: "",
    dob: "",
    bio: "",
    hourlyRate: 0,
    dailyRate: 0,
    monthlySalary: 0,
    primarySkill: "",
    languages: [],
    education: [],
    workType: [],
    availability: [],
    isImmediateJoining: false,
    emergencyContact: { name: "", phone: "", relation: "" },
    customCategory: [], // Handle secondary skills
    locationLat: "",
    locationLng: "",
    locationCity: "",
    locationState: "",
    locationAddress: "",
  });

  const [tempLang, setTempLang] = useState("");
  const [tempEdu, setTempEdu] = useState("");
  const [tempSkill, setTempSkill] = useState("");

  const buildFormFromProfile = (prof) => {
    const coordsLat = prof.locationLat ?? prof.location?.coordinates?.[1] ?? "";
    const coordsLng = prof.locationLng ?? prof.location?.coordinates?.[0] ?? "";
    const validLat = coordsLat && Number(coordsLat) !== 0 ? String(coordsLat) : "";
    const validLng = coordsLng && Number(coordsLng) !== 0 ? String(coordsLng) : "";
    return {
      fullName: prof.fullName || "",
      phone: prof.user?.phone || user?.phone || "",
      age: prof.age || "",
      photoUrl: prof.photoUrl || prof.photo?.url || "",
      gender: prof.gender || "",
      dob: prof.dob ? String(prof.dob).split("T")[0] : "",
      bio: prof.bio || "",
      hourlyRate: prof.hourlyRate || 0,
      dailyRate: prof.dailyRate || 0,
      monthlySalary: prof.monthlySalary || 0,
      primarySkill: prof.primarySkill?.name || prof.primarySkill || "",
      languages: prof.languages || [],
      education: prof.education || [],
      workType: prof.workTypes || prof.workType || [],
      availability: prof.availability || [],
      isImmediateJoining: prof.isImmediateJoining || false,
      emergencyContact: prof.emergencyContact || {
        name: prof.emergencyName || "",
        phone: prof.emergencyPhone || "",
        relation: prof.emergencyRelation || "",
      },
      customCategory: prof.customCategory
        ? String(prof.customCategory)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      locationLat: validLat,
      locationLng: validLng,
      locationCity: prof.locationCity || prof.location?.city || prof.city || "",
      locationState: prof.locationState || prof.location?.state || prof.state || "",
      locationAddress: prof.locationAddress || prof.location?.address || prof.streetAddress || "",
    };
  };

  const getCacheKey = () => {
    const uid = user?._id || user?.id;
    return uid ? `nexduty_wp_cache_${uid}` : null;
  };

  const fetchProfileAndReviews = async () => {
    const cacheKey = getCacheKey();
    try {
      const profileRes = await api.get("/worker/profile");
      let prof = profileRes?.data?.data?.profile;

      if (prof) {
        // Fallback merge ONLY when serverless memoryStore returned an empty skeleton without persisted DB rows
        const looksEmptyStub =
          !prof.primarySkill &&
          !prof.dailyRate &&
          !prof.hourlyRate &&
          !prof.bio &&
          (!prof.languages || prof.languages.length === 0) &&
          !prof.emergencyContact?.name;
        if (looksEmptyStub && cacheKey) {
          try {
            const cachedRaw = sessionStorage.getItem(cacheKey);
            if (cachedRaw) {
              const cachedProf = JSON.parse(cachedRaw);
              prof = { ...prof, ...cachedProf };
            }
          } catch {}
        } else if (cacheKey) {
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify(prof));
          } catch {}
        }

        setProfile(prof);
        setFormData(buildFormFromProfile(prof));

        // Load reviews using correct worker profile ID
        const profileId = prof?._id || prof?.id;
        if (profileId) {
          const reviewsRes = await api.get(`/reviews/worker/${profileId}`).catch(() => null);
          setReviews(reviewsRes?.data?.data?.reviews || []);
        }
      } else {
        setProfile(null);
      }
    } catch (error) {
      console.error(error);
      if (cacheKey) {
        try {
          const cachedRaw = sessionStorage.getItem(cacheKey);
          if (cachedRaw) {
            const cachedProf = JSON.parse(cachedRaw);
            setProfile(cachedProf);
            setFormData(buildFormFromProfile(cachedProf));
            return;
          }
        } catch {}
      }
      setProfile(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfileAndReviews();
  }, [user?._id, user?.id]);

  const handleSaveAvatar = async (nextPhotoUrl) => {
    setIsSavingAvatar(true);
    try {
      const res = await api.put("/worker/profile", { photoUrl: nextPhotoUrl });
      const savedProfile = res.data?.data?.profile;
      const nextProf = savedProfile || { ...profile, photoUrl: nextPhotoUrl, photo: { url: nextPhotoUrl } };
      setProfile(nextProf);
      setFormData((prev) => ({ ...prev, photoUrl: nextPhotoUrl }));
      const cacheKey = getCacheKey();
      if (cacheKey) {
        try { sessionStorage.setItem(cacheKey, JSON.stringify(nextProf)); } catch {}
      }
      dispatch(updateUser(res.data?.data?.user || { photoUrl: nextPhotoUrl }));
      setShowAvatarModal(false);
      toast.success("Profile picture updated!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update profile picture");
    } finally {
      setIsSavingAvatar(false);
    }
  };

  const handleDetectAccurateGps = async () => {
    setLocMode("gps");
    setIsLocatingGps(true);
    try {
      const detected = await detectCurrentSiteLocation({
        allowIpFallback: false,
        maximumAge: 0,
        highAccuracyTimeout: 10000,
      });
      if (!detected || !Number.isFinite(detected.lat) || !Number.isFinite(detected.lng)) {
        toast.error("Device GPS unavailable or permission denied. Switch to 'Pick on Map' to set your exact pin.");
        setLocMode("map");
        return;
      }
      setFormData((prev) => ({
        ...prev,
        locationLat: detected.lat.toFixed(6),
        locationLng: detected.lng.toFixed(6),
        locationCity: detected.city || prev.locationCity,
        locationState: detected.state || prev.locationState,
        locationAddress: detected.address || prev.locationAddress,
      }));
      toast.success(
        `GPS locked${detected.city ? ` in ${detected.city}` : ""}${
          detected.accuracy ? ` (±${detected.accuracy}m)` : ""
        }. Click Save Changes to update.`
      );
    } finally {
      setIsLocatingGps(false);
    }
  };

  const handleMapSelect = async (newLat, newLng) => {
    setFormData((prev) => ({
      ...prev,
      locationLat: Number(newLat).toFixed(6),
      locationLng: Number(newLng).toFixed(6),
    }));
    const rev = await reverseGeocodeCoords(newLat, newLng);
    if (rev?.address || rev?.city) {
      setFormData((prev) => ({
        ...prev,
        locationCity: rev.city || prev.locationCity,
        locationState: rev.state || prev.locationState,
        locationAddress: rev.address || prev.locationAddress,
      }));
    }
  };

  const handleFindWorkerAddress = async () => {
    const query = String(formData.locationAddress || formData.locationCity || "").trim();
    if (!query) {
      toast.error("Enter a street, area, or city to search on map");
      return;
    }
    setIsSearchingAddr(true);
    try {
      const hit = await geocodeAddressQuery(query);
      if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lng)) {
        setFormData((prev) => ({
          ...prev,
          locationLat: hit.lat.toFixed(6),
          locationLng: hit.lng.toFixed(6),
          locationCity: hit.city || prev.locationCity,
          locationState: hit.state || prev.locationState,
          locationAddress: hit.address || prev.locationAddress,
        }));
        setLocMode("map");
        toast.success(`Pinned ${hit.city || "location"} on map!`);
      } else {
        toast.warning("Address not found. Switch to 'Pick on Map' to tap your exact location.");
        setLocMode("map");
      }
    } finally {
      setIsSearchingAddr(false);
    }
  };

  const handleSave = async () => {
    const phoneDigits = String(formData.phone || "").replace(/\D/g, "");
    if (phoneDigits.length < 10) {
      toast.error("Please enter a valid 10-digit mobile number");
      return;
    }
    setIsSaving(true);
    try {
      const cleanedCustomSkills = formData.customCategory
        .map((s) => s.trim())
        .filter(Boolean)
        .join(", ");

      const parsedLat = Number(formData.locationLat);
      const parsedLng = Number(formData.locationLng);
      const hasValidCoords =
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        (parsedLat !== 0 || parsedLng !== 0);

      const payload = {
        ...formData,
        workTypes: formData.workType,
        customCategory: cleanedCustomSkills,
        ...(hasValidCoords
          ? {
              location: {
                type: "Point",
                coordinates: [parsedLng, parsedLat],
                lat: parsedLat,
                lng: parsedLng,
                address: formData.locationAddress,
                city: formData.locationCity,
                state: formData.locationState,
              },
            }
          : {}),
      };
      const res = await api.put("/worker/profile", payload);

      if (hasValidCoords) {
        await api
          .put("/worker/location", {
            lat: parsedLat,
            lng: parsedLng,
            address: formData.locationAddress,
            city: formData.locationCity,
            state: formData.locationState,
          })
          .catch(() => null);
        window.dispatchEvent(
          new CustomEvent("nexduty:worker-location-updated", {
            detail: {
              lat: parsedLat,
              lng: parsedLng,
              city: formData.locationCity,
              state: formData.locationState,
              address: formData.locationAddress,
              source: locMode === "gps" ? "gps" : "pinned",
            },
          })
        );
      }

      const savedProfile = res.data?.data?.profile;
      if (savedProfile) {
        setProfile(savedProfile);
        setFormData(buildFormFromProfile(savedProfile));
        const cacheKey = getCacheKey();
        if (cacheKey) {
          try { sessionStorage.setItem(cacheKey, JSON.stringify(savedProfile)); } catch {}
        }
      }
      if (res.data?.data?.user) {
        dispatch(updateUser(res.data.data.user));
      } else {
        dispatch(updateUser({ phone: formData.phone, fullName: formData.fullName, isProfileComplete: true }));
      }
      setIsEditing(false);
      toast.success("Profile updated successfully!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save profile");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="text-center py-16 px-4 bg-white rounded-3xl border border-gray-100 space-y-3">
        <p className="text-gray-600 font-semibold">Failed to load profile details.</p>
        <Button size="sm" onClick={() => { setIsLoading(true); fetchProfileAndReviews(); }}>
          Retry Loading Profile
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5 sm:space-y-6 pb-24 md:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-gray-900 font-sans">My Profile</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-0.5">Manage your public worker profile and preferences.</p>
        </div>
        <div className="self-start sm:self-auto">
          {isEditing ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)}>
                <X size={15} /> Cancel
              </Button>
              <Button size="sm" isLoading={isSaving} onClick={handleSave}>
                <Save size={15} /> Save
              </Button>
            </div>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setIsEditing(true)}>
              <Edit3 size={15} /> Edit Profile
            </Button>
          )}
        </div>
      </div>

      {/* Profile Card */}
      <div className="bg-gradient-to-br from-orange-500 to-amber-500 rounded-3xl p-4 sm:p-6 text-white shadow-lg shadow-orange-500/20 relative overflow-hidden">
        <div className="absolute -right-8 -bottom-8 opacity-10 pointer-events-none">
          <Award size={160} />
        </div>
        <div className="relative z-10 flex items-center gap-3.5 sm:gap-5">
          <div className="relative shrink-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center overflow-hidden border-2 border-white/30">
              <ProfileAvatar
                src={profile.photoUrl || profile.photo?.url}
                alt={profile.fullName || "Worker"}
                fallbackText={profile.fullName ? profile.fullName[0].toUpperCase() : user?.phone?.slice(-1) || "W"}
                className="w-full h-full object-cover"
                fallbackClassName="w-full h-full flex items-center justify-center text-2xl sm:text-3xl font-black text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAvatarModal(true)}
              title="Change photo via link or cartoon avatar"
              className="absolute -bottom-1 -right-1 w-7 h-7 bg-white rounded-xl flex items-center justify-center shadow-md cursor-pointer hover:bg-orange-50 transition-colors border border-gray-100"
            >
              <Camera size={14} className="text-orange-500" />
            </button>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-black truncate">{profile.fullName || "Your Name"}</h2>
            <p className="text-orange-100 text-xs sm:text-sm font-semibold mt-0.5">
              Level {profile.level || 1} Worker
              {profile.primarySkill?.name ? ` • ${profile.primarySkill.name}` : ""}
            </p>
            <div className="flex items-center flex-wrap gap-2 mt-2">
              <div className="flex items-center gap-1 bg-white/15 rounded-lg px-2 py-1">
                <Star size={12} className="fill-white text-white" />
                <span className="text-xs font-bold">{profile.avgRating?.toFixed(1) || "0.0"}</span>
              </div>
              {profile.verificationStatus === "verified" ? (
                <div className="flex items-center gap-1 bg-green-400/20 rounded-lg px-2 py-1">
                  <Shield size={12} className="text-green-200" />
                  <span className="text-xs font-bold text-green-100">Admin Verified</span>
                </div>
              ) : (
                <div className="flex items-center gap-1 bg-white/15 rounded-lg px-2 py-1">
                  <Clock size={12} className="text-amber-100" />
                  <span className="text-xs font-bold text-amber-50">
                    {profile.verificationStatus === "rejected" ? "Rejected" : "Pending Admin Verify"}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-5">
          {[
            { label: "Jobs Done", value: profile.totalJobsCompleted || 0 },
            { label: "Trust Score", value: `${profile.trustScore || 0}%` },
            { label: "XP Points", value: profile.xpPoints || 0 },
          ].map((stat) => (
            <div key={stat.label} className="bg-white/15 backdrop-blur-sm rounded-2xl p-2.5 sm:p-3 text-center border border-white/20">
              <span className="block text-lg sm:text-xl font-black">{stat.value}</span>
              <span className="text-[10px] text-orange-100 font-bold uppercase tracking-wider">{stat.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Editing View */}
      {isEditing ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl border border-gray-100 p-4 sm:p-6 space-y-5 sm:space-y-6"
        >
          <h3 className="text-lg font-black text-gray-900">Edit Details</h3>

          <AvatarPickerField
            value={formData.photoUrl || ""}
            onChange={(nextUrl) => setFormData({ ...formData, photoUrl: nextUrl })}
            roleHint="worker"
            accent="orange"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
            />
            <Input
              label="Mobile Number *"
              type="tel"
              required
              placeholder="+91 9876543210"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-gray-700 ml-1">Gender</label>
              <select
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                className="w-full h-[46px] px-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200"
              >
                <option value="">Select Gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-gray-700 ml-1">Primary Skill</label>
              <select
                value={formData.primarySkill}
                onChange={(e) => setFormData({ ...formData, primarySkill: e.target.value })}
                className="w-full h-[46px] px-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200"
              >
                <option value="">Select Primary Skill</option>
                {SKILL_CATEGORIES.map((skill) => (
                  <option key={skill} value={skill}>{skill}</option>
                ))}
              </select>
            </div>
            <Input
              label="Age"
              type="number"
              value={formData.age || ""}
              onChange={(e) => setFormData({ ...formData, age: e.target.value })}
            />
          </div>

          <div className="pt-4 border-t border-gray-100">
            <h4 className="font-bold text-gray-900 mb-3">Rates (₹)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Hourly"
                type="number"
                value={formData.hourlyRate}
                onChange={(e) => setFormData({ ...formData, hourlyRate: Number(e.target.value) })}
              />
              <Input
                label="Daily"
                type="number"
                value={formData.dailyRate}
                onChange={(e) => setFormData({ ...formData, dailyRate: Number(e.target.value) })}
              />
              <Input
                label="Monthly"
                type="number"
                value={formData.monthlySalary}
                onChange={(e) => setFormData({ ...formData, monthlySalary: Number(e.target.value) })}
              />
            </div>
          </div>

          {/* Emergency Contact */}
          <div className="pt-4 border-t border-gray-100 space-y-4">
            <h4 className="font-bold text-gray-900">Emergency Contact</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Input
                label="Name"
                value={formData.emergencyContact.name}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    emergencyContact: { ...formData.emergencyContact, name: e.target.value },
                  })
                }
              />
              <Input
                label="Phone"
                value={formData.emergencyContact.phone}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    emergencyContact: { ...formData.emergencyContact, phone: e.target.value },
                  })
                }
              />
              <Input
                label="Relation"
                value={formData.emergencyContact.relation}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    emergencyContact: { ...formData.emergencyContact, relation: e.target.value },
                  })
                }
              />
            </div>
          </div>

          {/* Languages */}
          <div className="pt-4 border-t border-gray-100">
            <h4 className="font-bold text-gray-900 mb-3">Languages</h4>
            <div className="flex flex-wrap gap-2 mb-3">
              {formData.languages.map((l) => (
                <span
                  key={l}
                  className="flex items-center gap-1 px-3 py-1 bg-orange-50 text-orange-600 rounded-xl text-xs font-bold"
                >
                  {l}
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({ ...formData, languages: formData.languages.filter((x) => x !== l) })
                    }
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={tempLang}
                onChange={(e) => setTempLang(e.target.value)}
                placeholder="e.g. English"
                className="flex-1 min-w-0 px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (tempLang && !formData.languages.includes(tempLang)) {
                    setFormData({ ...formData, languages: [...formData.languages, tempLang] });
                    setTempLang("");
                  }
                }}
                className="px-4 py-2.5 bg-orange-500 text-white rounded-xl text-xs font-bold shrink-0"
              >
                Add Language
              </button>
            </div>
          </div>

          {/* Multiple Skills */}
          <div className="pt-4 border-t border-gray-100">
            <h4 className="font-bold text-gray-900 mb-3">Additional Skills</h4>
            <div className="flex flex-wrap gap-2 mb-3">
              {formData.customCategory.map((skill) => (
                <span
                  key={skill}
                  className="flex items-center gap-1 px-3 py-1 bg-blue-50 text-blue-600 rounded-xl text-xs font-bold"
                >
                  {skill}
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({ ...formData, customCategory: formData.customCategory.filter((x) => x !== skill) })
                    }
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={tempSkill}
                onChange={(e) => setTempSkill(e.target.value)}
                placeholder="e.g. Electrician, Driving"
                className="flex-1 min-w-0 px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (tempSkill && !formData.customCategory.includes(tempSkill)) {
                    setFormData({ ...formData, customCategory: [...formData.customCategory, tempSkill] });
                    setTempSkill("");
                  }
                }}
                className="px-4 py-2.5 bg-blue-500 text-white rounded-xl text-xs font-bold shrink-0"
              >
                Add Skill
              </button>
            </div>
          </div>

          {/* Work Location (3-Mode Pinning: GPS / Map / Manual) */}
          <div className="pt-4 border-t border-gray-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-gray-900 flex items-center gap-1.5">
                <MapPin size={16} className="text-orange-500" /> My Exact Work Location
              </h4>
              <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-slate-800 gap-1">
                {[
                  { id: "gps", label: "Current GPS" },
                  { id: "map", label: "Pick on Map" },
                  { id: "manual", label: "Manual" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => (m.id === "gps" ? handleDetectAccurateGps() : setLocMode(m.id))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      locMode === m.id
                        ? "bg-orange-500 text-white"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {locMode === "gps" && (
              <div className="p-3 rounded-2xl bg-orange-50/60 border border-orange-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-xs text-gray-700">
                  <p className="font-bold text-gray-900">
                    {formData.locationCity
                      ? `${formData.locationCity}${formData.locationState ? `, ${formData.locationState}` : ""}`
                      : "Capture accurate device GPS"}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {formData.locationLat && formData.locationLng
                      ? `Coordinates: ${Number(formData.locationLat).toFixed(5)}, ${Number(formData.locationLng).toFixed(5)}`
                      : "No coordinates saved yet"}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleDetectAccurateGps}
                  disabled={isLocatingGps}
                >
                  {isLocatingGps ? <Loader2 size={14} className="animate-spin" /> : <Navigation size={14} />}
                  {isLocatingGps ? "Locating..." : "Detect Exact GPS"}
                </Button>
              </div>
            )}

            {locMode === "map" && (
              <div className="space-y-2">
                <LocationPickerMap
                  lat={formData.locationLat}
                  lng={formData.locationLng}
                  onSelect={handleMapSelect}
                  height="220px"
                />
                <p className="text-[11px] text-gray-500">
                  Tap anywhere or drag the orange pin to place yourself accurately on the map.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={formData.locationAddress}
                  onChange={(e) => setFormData({ ...formData, locationAddress: e.target.value })}
                  placeholder="Enter area, landmark, town or street..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs sm:text-sm outline-none focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={handleFindWorkerAddress}
                  disabled={isSearchingAddr}
                  className="px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
                >
                  {isSearchingAddr ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                  Find on Map
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <Input
                  label="City / Town"
                  value={formData.locationCity}
                  onChange={(e) => setFormData({ ...formData, locationCity: e.target.value })}
                />
                <Input
                  label="State"
                  value={formData.locationState}
                  onChange={(e) => setFormData({ ...formData, locationState: e.target.value })}
                />
                <Input
                  label="Latitude"
                  type="number"
                  step="any"
                  value={formData.locationLat}
                  onChange={(e) => setFormData({ ...formData, locationLat: e.target.value })}
                />
                <Input
                  label="Longitude"
                  type="number"
                  step="any"
                  value={formData.locationLng}
                  onChange={(e) => setFormData({ ...formData, locationLng: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)} className="w-full sm:w-auto">
              <X size={15} /> Cancel
            </Button>
            <Button size="sm" isLoading={isSaving} onClick={handleSave} className="w-full sm:w-auto">
              <Save size={15} /> Save Changes
            </Button>
          </div>
        </motion.div>
      ) : (
        /* Read View */
        <>
          {/* Skills & Details */}
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-4">
            <h3 className="font-bold text-gray-900 text-base">Work Details</h3>

            <div className="space-y-3">
              {(profile.user?.phone || user?.phone) && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2.5 border-b border-gray-50">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Phone size={16} className="text-orange-400 shrink-0" />
                    <span className="text-sm font-semibold">Mobile Number</span>
                  </div>
                  <span className="text-sm font-bold text-gray-900">
                    {profile.user?.phone || user?.phone}
                  </span>
                </div>
              )}

              {profile.primarySkill && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2.5 border-b border-gray-50">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Briefcase size={16} className="text-orange-400 shrink-0" />
                    <span className="text-sm font-semibold">Primary Skill</span>
                  </div>
                  <span className="text-sm font-bold text-gray-900 capitalize">
                    {profile.primarySkill?.name || profile.primarySkill}
                  </span>
                </div>
              )}

              {(profile.secondarySkills?.length > 0 || profile.customCategory) && (
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 py-2.5 border-b border-gray-50">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Briefcase size={16} className="text-blue-400 shrink-0" />
                    <span className="text-sm font-semibold">Secondary Skills</span>
                  </div>
                  <div className="flex flex-wrap gap-1 sm:justify-end sm:max-w-[60%]">
                    {(profile.secondarySkills || []).map((s, idx) => {
                      const label = s?.skill?.name || s?.name || s;
                      return (
                        <span key={idx} className="px-2 py-0.5 bg-blue-50 text-blue-600 text-[10px] font-bold rounded-lg">
                          {label}
                        </span>
                      );
                    })}
                    {profile.customCategory && profile.customCategory.split(", ").map((skill) => (
                      <span key={skill} className="px-2 py-0.5 bg-blue-50 text-blue-600 text-[10px] font-bold rounded-lg">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(profile.workTypes?.length > 0 || profile.workType?.length > 0) && (
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 py-2.5 border-b border-gray-50">
                  <span className="text-sm font-semibold text-gray-600">Nature of Work</span>
                  <div className="flex flex-wrap gap-1 sm:justify-end sm:max-w-[60%]">
                    {(profile.workTypes || profile.workType || []).map((wt) => (
                      <span key={wt} className="px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-bold rounded-lg">
                        {wt}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {profile.age && (
                <div className="flex items-center justify-between py-2.5 border-b border-gray-50">
                  <span className="text-sm font-semibold text-gray-600">Age</span>
                  <span className="text-sm font-bold text-gray-900">{profile.age} years</span>
                </div>
              )}

              {profile.dailyRate && (
                <div className="flex items-center justify-between py-2.5 border-b border-gray-50">
                  <span className="text-sm font-semibold text-gray-600">Daily Rate</span>
                  <span className="text-sm font-bold text-green-600">₹{profile.dailyRate}</span>
                </div>
              )}

              {profile.hourlyRate && (
                <div className="flex items-center justify-between py-2.5 border-b border-gray-50">
                  <span className="text-sm font-semibold text-gray-600">Hourly Rate</span>
                  <span className="text-sm font-bold text-green-600">₹{profile.hourlyRate}</span>
                </div>
              )}

              {(profile.location?.address || profile.locationAddress || (profile.locationLat && profile.locationLng)) && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5">
                  <div className="flex items-center gap-2 text-gray-600">
                    <MapPin size={16} className="text-orange-400 shrink-0" />
                    <span className="text-sm font-semibold">Location</span>
                  </div>
                  <div className="sm:text-right sm:max-w-[65%] space-y-1">
                    <p className="text-xs sm:text-sm font-bold text-gray-900 break-words">
                      {profile.location?.address ||
                        profile.locationAddress ||
                        [profile.locationCity || profile.city, profile.locationState || profile.state].filter(Boolean).join(", ") ||
                        "GPS Location Saved"}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setLocMode("map");
                        setIsEditing(true);
                      }}
                      className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
                    >
                      Fix / Pin exact location on map →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {profile.bio && (
              <div className="mt-2 p-3 bg-gray-50 rounded-2xl">
                <p className="text-sm text-gray-600 leading-relaxed">{profile.bio}</p>
              </div>
            )}
          </div>

          {/* Languages & Emergency Contact */}
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-4">
            <h3 className="font-bold text-gray-900 text-base">Languages & Contacts</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-2">Languages Known</p>
                <div className="flex flex-wrap gap-1.5">
                  {profile.languages?.length > 0 ? (
                    profile.languages.map((l) => (
                      <span key={l} className="px-2.5 py-1 rounded-lg bg-orange-50 text-orange-600 text-xs font-bold">
                        {l}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-gray-400 italic">None added</span>
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-2">Emergency Contact</p>
                {profile.emergencyContact?.name ? (
                  <div className="text-xs space-y-0.5">
                    <p className="font-bold text-gray-800">{profile.emergencyContact.name} ({profile.emergencyContact.relation})</p>
                    <p className="text-gray-500">{profile.emergencyContact.phone}</p>
                  </div>
                ) : (
                  <span className="text-xs text-gray-400 italic">None added</span>
                )}
              </div>
            </div>
          </div>

          {/* Reviews Section */}
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-900 text-base">Reviews</h3>
              {reviews.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                  <span className="font-black text-gray-900">{profile.avgRating?.toFixed(1) || "0.0"}</span>
                  <span className="text-gray-400 text-sm">({reviews.length})</span>
                </div>
              )}
            </div>

            {reviews.length === 0 ? (
              <div className="text-center py-8">
                <div className="text-4xl mb-2">⭐</div>
                <p className="text-gray-500 text-sm font-semibold">No reviews yet</p>
                <p className="text-gray-400 text-xs mt-1">Complete your first job to get rated!</p>
              </div>
            ) : (
              <div className="space-y-3">
                {reviews.map((review, rIdx) => {
                  const empName =
                    review.reviewer?.employerProfile?.companyName ||
                    review.reviewer?.employerProfile?.fullName ||
                    review.reviewer?.fullName ||
                    review.reviewerId?.fullName ||
                    "Employer";
                  return (
                    <div key={review.id || review._id || rIdx} className="p-4 bg-gray-50 rounded-2xl space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-orange-100 flex items-center justify-center text-orange-600 font-black text-sm">
                            {empName[0]?.toUpperCase() || "E"}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-gray-700">{empName}</p>
                            <StarRating rating={review.rating} />
                          </div>
                        </div>
                        <span className="text-[10px] text-gray-400">
                          {new Date(review.createdAt).toLocaleDateString("en-IN")}
                        </span>
                      </div>

                      {review.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {review.tags.map((tag) => (
                            <span key={tag} className="text-[10px] px-2 py-0.5 bg-orange-100 text-orange-600 rounded-full font-bold">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {review.comment && (
                        <p className="text-sm text-gray-600 leading-relaxed">&ldquo;{review.comment}&rdquo;</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <AvatarPickerModal
        isOpen={showAvatarModal}
        initialValue={profile.photoUrl || profile.photo?.url || ""}
        roleHint="worker"
        accent="orange"
        isSaving={isSavingAvatar}
        onClose={() => setShowAvatarModal(false)}
        onSave={handleSaveAvatar}
      />
    </div>
  );
}
