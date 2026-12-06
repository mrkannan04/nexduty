import { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router";
import { motion } from "framer-motion";
import {
  Star, Shield, Briefcase, MapPin, Award, Clock,
  Phone, MessageSquare, ArrowLeft, Zap,
  ChevronRight, Camera, BookmarkPlus, BookmarkCheck,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import { resolveProfileImageUrl } from "../../utils/imageUrl.js";

function StarRating({ rating, size = 14 }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star key={s} size={size} className={s <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "text-gray-200"} />
      ))}
    </div>
  );
}

function StatBadge({ label, value, color = "orange" }) {
  const colors = { orange: "bg-orange-50 text-orange-600", green: "bg-green-50 text-green-600", blue: "bg-blue-50 text-blue-600", purple: "bg-purple-50 text-purple-600" };
  return (
    <div className={`text-center p-3 rounded-2xl ${colors[color]}`}>
      <div className="text-xl font-black">{value}</div>
      <div className="text-xs mt-0.5 opacity-80">{label}</div>
    </div>
  );
}

export default function PublicWorkerProfile() {
  const { workerId } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const passedDistance = state?.distanceFromUser;

  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");

  useEffect(() => {
    Promise.all([
      api.get(`/worker/public/${workerId}`),
      api.get(`/reviews/worker/${workerId}`).catch(() => ({ data: { data: { reviews: [] } } })),
    ]).then(([profileRes, reviewsRes]) => {
      setProfile(profileRes.data.data.profile);
      setReviews(reviewsRes.data.data?.reviews || []);
    }).catch(() => toast.error("Failed to load worker profile"))
      .finally(() => setIsLoading(false));
  }, [workerId]);

  const handleSaveWorker = async () => {
    setIsSaving(true);
    try {
      if (isSaved) {
        await api.delete(`/employer/saved-workers/${workerId}`);
        setIsSaved(false);
        toast.success("Removed from saved workers");
      } else {
        await api.post(`/employer/saved-workers/${workerId}`);
        setIsSaved(true);
        toast.success("Worker saved!");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save worker");
    } finally {
      setIsSaving(false);
    }
  };

  const handleHire = () => {
    const resolvedId = profile.id || profile._id;
    navigate("/employer/hire", { state: { worker: { ...profile, id: resolvedId, _id: resolvedId } } });
  };

  const handleStartChat = async () => {
    try {
      const participantId = profile.userId?._id || profile.userId;
      if (!participantId) {
        toast.error("Unable to start chat. Worker contact is unavailable.");
        return;
      }
      const res = await api.post("/chat/conversations", { participantId });
      navigate("/employer/chat", { state: { conversationId: res.data.data.conversation._id } });
    } catch {
      toast.error("Failed to start conversation");
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-500">Worker not found.</p>
      </div>
    );
  }

  const TABS = ["overview", "portfolio", "reviews"];

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-24">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-sm font-bold text-gray-600 hover:text-gray-900 bg-white border border-gray-200 px-3.5 py-2 rounded-2xl shadow-xs transition-colors"
        >
          <ArrowLeft size={16} /> Back
        </button>
        {passedDistance !== undefined && passedDistance !== null && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
            <MapPin size={13} /> {(passedDistance / 1000).toFixed(1)} km away from you
          </span>
        )}
      </div>

      {/* ── Profile Hero Card ── */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm"
      >
        {/* Mild Top Banner */}
        <div className="h-24 bg-gradient-to-r from-orange-100 via-amber-50 to-blue-100 border-b border-gray-100 relative" />

        <div className="p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 -mt-12 mb-4">
            {/* Avatar */}
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl border-4 border-white shadow-lg overflow-hidden bg-gradient-to-br from-orange-100 to-amber-100 shrink-0">
              {resolveProfileImageUrl(profile.photoUrl || profile.photo?.url) ? (
                <img
                  src={resolveProfileImageUrl(profile.photoUrl || profile.photo?.url)}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-2xl font-black text-orange-600">
                  {profile.fullName?.slice(0, 2)?.toUpperCase() || "W"}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap gap-2 sm:mt-8">
              <button
                onClick={handleSaveWorker}
                disabled={isSaving}
                className={`p-2.5 rounded-2xl border transition-all ${isSaved ? "bg-orange-500 border-orange-500 text-white" : "border-gray-200 text-gray-500 hover:border-orange-300 hover:bg-orange-50"}`}
                title="Save worker"
              >
                {isSaved ? <BookmarkCheck size={18} /> : <BookmarkPlus size={18} />}
              </button>
              <Button variant="secondary" size="sm" onClick={handleStartChat}>
                <MessageSquare size={15} /> Chat
              </Button>
              <Button size="sm" onClick={handleHire} className="bg-orange-500 hover:bg-orange-600 shadow-md shadow-orange-500/20">
                <Zap size={15} /> Hire Now
              </Button>
            </div>
          </div>

          {/* Name & Info */}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-black text-gray-900">{profile.fullName || "Worker"}</h1>
              {profile.verificationStatus === "verified" && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-bold">
                  <Shield size={10} /> Verified
                </span>
              )}
            </div>
            <p className="text-gray-600 font-medium mt-0.5">
              {profile.primarySkill?.name || "Skilled Worker"}
              {profile.age ? ` • ${profile.age} yrs` : ""}
              {profile.experienceYears ? ` • ${profile.experienceYears} yrs exp` : ""}
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-2">
              <div className="flex items-center gap-1.5">
                <StarRating rating={profile.avgRating || 0} />
                <span className="text-sm font-bold text-gray-900">{profile.avgRating?.toFixed(1) || "New"}</span>
                <span className="text-xs text-gray-400">({profile.totalJobsCompleted || 0} jobs)</span>
              </div>
              {(profile.location?.city || profile.locationCity || profile.city) && (
                <span className="flex items-center gap-1 text-xs text-gray-500">
                  <MapPin size={12} /> {profile.location?.city || profile.locationCity || profile.city}
                  {(profile.location?.state || profile.locationState || profile.state) ? `, ${profile.location?.state || profile.locationState || profile.state}` : ""}
                </span>
              )}
              {profile.isAvailable !== undefined && (
                <span className={`flex items-center gap-1 text-xs font-semibold ${profile.isAvailable ? "text-green-500" : "text-gray-400"}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${profile.isAvailable ? "bg-green-500" : "bg-gray-300"}`} />
                  {profile.isAvailable ? "Available Now" : "Unavailable"}
                </span>
              )}
            </div>
            {(profile.user?.phone || profile.userId?.phone) && (
              <div className="mt-4 space-y-3">
                <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Contact Number</p>
                  <p className="mt-1 text-sm font-semibold text-gray-900">{profile.user?.phone || profile.userId?.phone}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <a
                    href={`tel:${(profile.user?.phone || profile.userId?.phone).replace(/\D/g, "")}`}
                    className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:border-orange-300 hover:text-orange-600 transition"
                  >
                    <Phone size={16} /> Call
                  </a>
                  <a
                    href={`https://wa.me/${(profile.user?.phone || profile.userId?.phone).replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-2xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 transition"
                  >
                    <MessageSquare size={16} /> WhatsApp
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Rate chips */}
          {(profile.hourlyRate > 0 || profile.dailyRate > 0 || profile.monthlySalary > 0) && (
            <div className="flex flex-wrap gap-2 mt-4">
              {profile.hourlyRate > 0 && <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-600 border border-orange-100">₹{profile.hourlyRate}/hr</span>}
              {profile.dailyRate > 0 && <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-600 border border-orange-100">₹{profile.dailyRate}/day</span>}
              {profile.monthlySalary > 0 && <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-600 border border-orange-100">₹{profile.monthlySalary}/mo</span>}
            </div>
          )}

          {/* Location Address Card if available */}
          {(profile.locationAddress || profile.location?.address || profile.streetAddress) && (
            <div className="mt-4 p-3 rounded-2xl bg-blue-50/60 border border-blue-100 flex items-center gap-2.5 text-xs text-blue-900">
              <MapPin size={15} className="text-blue-600 shrink-0" />
              <span className="font-medium">
                {profile.locationAddress || profile.location?.address || `${profile.streetAddress}, ${profile.city || ""}`}
              </span>
            </div>
          )}

          {/* Stats grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            <StatBadge label="Jobs Done" value={profile.totalJobsCompleted || 0} color="orange" />
            <StatBadge label="Rating" value={profile.avgRating > 0 ? profile.avgRating.toFixed(1) : "New"} color="green" />
            <StatBadge label="Trust Score" value={`${profile.trustScore || 0}%`} color="blue" />
            <StatBadge label="Level" value={`Lv.${profile.level || 1}`} color="purple" />
          </div>

          {/* Badges */}
          {profile.badges?.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {profile.badges.map((b) => (
                <span key={b} className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-600 border border-amber-100">
                  🏆 {b}
                </span>
              ))}
            </div>
          )}
        </div>
      </motion.div>

      {/* ── Tabs ── */}
      <div className="flex gap-1 bg-white rounded-2xl border border-gray-100 p-1.5">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setActiveTab(t)}
            className={`flex-1 py-2 px-4 rounded-xl text-sm font-bold capitalize transition-all ${
              activeTab === t ? "bg-orange-500 text-white shadow-lg shadow-orange-500/30" : "text-gray-500 hover:bg-gray-50"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* ── Tab Content ── */}
      <AnimatePresenceWrapper activeTab={activeTab}>
        {activeTab === "overview" && (
          <div className="space-y-4">
            {/* Bio */}
            {profile.bio && (
              <div className="bg-white rounded-3xl border border-gray-100 p-5">
                <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-2">About</h3>
                <p className="text-gray-700 text-sm leading-relaxed">{profile.bio}</p>
              </div>
            )}
            {/* Skills & Nature of Work */}
            <div className="bg-white rounded-3xl border border-gray-100 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">Skills</h3>
                <div className="flex flex-wrap gap-2">
                  {profile.primarySkill && (
                    <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-orange-500 text-white">
                      {profile.primarySkill.name} (Primary)
                    </span>
                  )}
                  {(profile.secondarySkills || profile.secondarySkill || []).map((s, idx) => {
                    const label = s?.skill?.name || s?.name || (typeof s === "string" ? s : "");
                    if (!label) return null;
                    return (
                      <span key={s?.id || s?._id || idx} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-gray-100 text-gray-700">
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>
              {(profile.workTypes?.length > 0 || profile.workType?.length > 0) && (
                <div>
                  <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-2">Nature of Work</h3>
                  <div className="flex flex-wrap gap-2">
                    {(profile.workTypes || profile.workType || []).map((wt) => (
                      <span key={wt} className="px-3 py-1 rounded-xl text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/70">
                        {wt}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {/* Languages */}
            {profile.languages?.length > 0 && (
              <div className="bg-white rounded-3xl border border-gray-100 p-5">
                <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">Languages</h3>
                <div className="flex flex-wrap gap-2">
                  {profile.languages.map((l) => (
                    <span key={l} className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 text-blue-600">{l}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "portfolio" && (
          <div className="bg-white rounded-3xl border border-gray-100 p-5">
            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">Portfolio</h3>
            {profile.experience?.portfolio?.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {profile.experience.portfolio.map((url, i) => (
                  <div key={i} className="aspect-square rounded-2xl overflow-hidden bg-gray-100">
                    <img src={url} alt={`Portfolio ${i + 1}`} className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-10 text-gray-400">
                <Camera size={40} className="mx-auto mb-2 opacity-30" />
                <p className="text-sm">No portfolio items yet</p>
              </div>
            )}
          </div>
        )}

        {activeTab === "reviews" && (
          <div className="bg-white rounded-3xl border border-gray-100 p-5">
            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">Reviews ({reviews.length})</h3>
            {reviews.length === 0 ? (
              <div className="text-center py-10 text-gray-400">
                <Star size={40} className="mx-auto mb-2 opacity-30" />
                <p className="text-sm">No reviews yet</p>
              </div>
            ) : (
              <div className="space-y-4">
                {reviews.map((r, i) => (
                  <div key={i} className="pb-4 border-b border-gray-50 last:border-0">
                    <div className="flex items-center justify-between mb-2">
                      <StarRating rating={r.rating} />
                      <span className="text-xs text-gray-400">
                        {new Date(r.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 leading-relaxed">{r.comment || r.review}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </AnimatePresenceWrapper>

      {/* Sticky Hire Button */}
      <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] sm:w-auto max-w-sm">
        <Button
          size="lg"
          onClick={handleHire}
          className="w-full sm:w-auto shadow-xl shadow-orange-500/30 px-6 sm:px-8 justify-center"
        >
          <Zap size={18} /> Hire {profile.fullName?.split(" ")[0] || "Worker"} Now
          <ChevronRight size={18} />
        </Button>
      </div>

      {/* Bottom padding for sticky button */}
      <div className="h-20" />
    </div>
  );
}

// Simple wrapper for tab animation
function AnimatePresenceWrapper({ children, activeTab }) {
  return (
    <motion.div
      key={activeTab}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      {children}
    </motion.div>
  );
}
