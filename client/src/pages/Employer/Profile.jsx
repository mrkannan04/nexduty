import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Building2, Mail, MapPin, Award, Shield,
  Edit3, Camera, Save, X, Globe, Phone,
} from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { selectCurrentUser, updateUser } from "../../redux/slices/authSlice.js";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import Input from "../../components/common/Input.jsx";
import ProfileAvatar from "../../components/common/ProfileAvatar.jsx";
import { AvatarPickerField, AvatarPickerModal } from "../../components/common/AvatarPicker.jsx";

const LOYALTY_COLORS = {
  bronze: "from-amber-600 to-amber-700",
  silver: "from-gray-400 to-gray-500",
  gold: "from-yellow-400 to-yellow-600",
  platinum: "from-purple-400 to-purple-600",
};

export default function EmployerProfile() {
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);

  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);

  const [formData, setFormData] = useState({
    fullName: "", phone: "", photoUrl: "", companyName: "", businessType: "",
    email: "", gstNumber: "", panNumber: "", website: "",
    address: { street: "", city: "", state: "", pincode: "" },
  });

  const getCacheKey = () => {
    const uid = user?._id || user?.id;
    return uid ? `nexduty_ep_cache_${uid}` : null;
  };

  const loadEmployerProfile = () => {
    setIsLoading(true);
    const cacheKey = getCacheKey();
    api.get("/employer/profile")
      .then((res) => {
        let p = res.data.data.profile;
        if (p && cacheKey) {
          try { sessionStorage.setItem(cacheKey, JSON.stringify(p)); } catch {}
        }
        setProfile(p);
        setFormData({
          fullName: p.fullName || "",
          phone: p.user?.phone || user?.phone || "",
          photoUrl: p.photoUrl || p.photo?.url || "",
          companyName: p.companyName || "",
          businessType: p.businessType || "",
          email: p.email || "",
          gstNumber: p.gstNumber || "",
          panNumber: p.panNumber || "",
          website: p.website || "",
          address: p.address || { street: "", city: "", state: "", pincode: "" },
        });
      })
      .catch(() => {
        if (cacheKey) {
          try {
            const raw = sessionStorage.getItem(cacheKey);
            if (raw) {
              const p = JSON.parse(raw);
              setProfile(p);
              return;
            }
          } catch {}
        }
        toast.error("Failed to load employer profile");
      })
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    loadEmployerProfile();
  }, [user?.phone]);

  const handleSaveAvatar = async (nextPhotoUrl) => {
    setIsSavingAvatar(true);
    try {
      const res = await api.put("/employer/profile", { photoUrl: nextPhotoUrl });
      const saved = res.data?.data?.profile;
      const nextProf = saved || { ...profile, photoUrl: nextPhotoUrl, photo: { url: nextPhotoUrl } };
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

  const handleSave = async () => {
    const phoneDigits = String(formData.phone || "").replace(/\D/g, "");
    if (phoneDigits.length < 10) {
      toast.error("Please enter a valid 10-digit mobile number");
      return;
    }
    setIsSaving(true);
    try {
      const res = await api.put("/employer/profile", formData);
      const saved = res.data.data.profile;
      setProfile(saved);
      const cacheKey = getCacheKey();
      if (saved && cacheKey) {
        try { sessionStorage.setItem(cacheKey, JSON.stringify(saved)); } catch {}
      }
      if (res.data?.data?.user) {
        dispatch(updateUser(res.data.data.user));
      } else {
        dispatch(updateUser({ phone: formData.phone, fullName: formData.fullName }));
      }
      setIsEditing(false);
      toast.success("Profile updated successfully!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update profile");
    } finally { setIsSaving(false); }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const loyaltyTier = profile?.loyaltyTier || "bronze";

  return (
    <div className="space-y-5 sm:space-y-6 max-w-3xl mx-auto pb-24 md:pb-8">
      {/* Header Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm"
      >
        {/* Cover */}
        <div className="h-24 sm:h-32 bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 relative">
          <div className="absolute inset-0 bg-gradient-to-br from-orange-500/20 to-amber-500/10" />
        </div>

        <div className="px-4 sm:px-6 pb-5 sm:pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 -mt-10 sm:-mt-12 mb-4">
            {/* Avatar */}
            <div className="relative self-start">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl border-4 border-white shadow-xl overflow-hidden bg-gradient-to-br from-orange-100 to-orange-200">
                <ProfileAvatar
                  src={profile?.photoUrl || profile?.photo?.url}
                  alt={profile?.companyName || profile?.fullName || "Company"}
                  fallbackIcon={
                    profile?.companyName?.[0]?.toUpperCase() || profile?.fullName?.[0]?.toUpperCase() || <Building2 size={32} />
                  }
                  className="w-full h-full object-cover"
                  fallbackClassName="w-full h-full flex items-center justify-center font-black text-2xl sm:text-3xl text-orange-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowAvatarModal(true)}
                title="Change photo via link or cartoon avatar"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-xl bg-orange-500 border-2 border-white flex items-center justify-center hover:bg-orange-600 transition-colors cursor-pointer"
              >
                <Camera size={14} className="text-white" />
              </button>
            </div>

            {/* Edit toggle */}
            <div className="flex flex-wrap gap-2 sm:mt-12">
              {isEditing ? (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)}>
                    <X size={15} /> Cancel
                  </Button>
                  <Button size="sm" isLoading={isSaving} onClick={handleSave}>
                    <Save size={15} /> Save Changes
                  </Button>
                </>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => setIsEditing(true)}>
                  <Edit3 size={15} /> Edit Profile
                </Button>
              )}
            </div>
          </div>

          {/* Info */}
          <div className="space-y-1">
            <div className="flex items-center flex-wrap gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-gray-900 break-words">
                {profile?.companyName || profile?.fullName || "Your Company"}
              </h2>
              {profile?.verificationStatus === "verified" && (
                <Shield size={18} className="text-green-500 fill-green-500 shrink-0" />
              )}
            </div>
            <p className="text-gray-500 text-xs sm:text-sm">{profile?.businessType || "Business"}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2">
              {(profile?.user?.phone || user?.phone) && (
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                  <Phone size={13} className="shrink-0 text-blue-500" /> {profile?.user?.phone || user?.phone}
                </span>
              )}
              {profile?.email && (
                <span className="flex items-center gap-1.5 text-xs text-gray-500 break-all">
                  <Mail size={13} className="shrink-0" /> {profile.email}
                </span>
              )}
              {profile?.address?.city && (
                <span className="flex items-center gap-1.5 text-xs text-gray-500">
                  <MapPin size={13} className="shrink-0" /> {profile.address.city}, {profile.address.state}
                </span>
              )}
              {profile?.website && (
                <span className="flex items-center gap-1.5 text-xs text-gray-500 break-all">
                  <Globe size={13} className="shrink-0" />
                  <a href={profile.website} target="_blank" rel="noopener noreferrer" className="text-orange-500 hover:underline">
                    {profile.website.replace(/^https?:\/\//, "")}
                  </a>
                </span>
              )}
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mt-5 pt-5 border-t border-gray-50">
            {[
              { label: "Total Spent", value: `₹${profile?.totalSpent || 0}` },
              { label: "Jobs Posted", value: profile?.totalJobsPosted || 0 },
              { label: "Completed", value: profile?.totalJobsCompleted || 0 },
              { label: "Loyalty Tier", value: <span className={`font-black bg-gradient-to-r ${LOYALTY_COLORS[loyaltyTier]} bg-clip-text text-transparent capitalize`}>{loyaltyTier}</span> },
            ].map((s) => (
              <div key={s.label} className="text-center bg-gray-50/70 rounded-2xl py-2.5 px-1.5">
                <div className="text-lg sm:text-xl font-black text-gray-900">{s.value}</div>
                <div className="text-[11px] sm:text-xs text-gray-500 mt-0.5 font-medium">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Edit Form */}
      {isEditing && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl border border-gray-100 p-4 sm:p-6 space-y-5"
        >
          <h3 className="text-lg font-black text-gray-900">Edit Details</h3>

          <AvatarPickerField
            value={formData.photoUrl || ""}
            onChange={(nextUrl) => setFormData({ ...formData, photoUrl: nextUrl })}
            roleHint="employer"
            accent="blue"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Full Name / Contact Person"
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
            <Input
              label="Company Name"
              value={formData.companyName}
              onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
            />
            <Input
              label="Business Type"
              value={formData.businessType}
              onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
            <Input
              label="GST Number (optional)"
              value={formData.gstNumber}
              onChange={(e) => setFormData({ ...formData, gstNumber: e.target.value })}
            />
            <Input
              label="PAN Number (optional)"
              value={formData.panNumber}
              onChange={(e) => setFormData({ ...formData, panNumber: e.target.value })}
            />
            <Input
              label="Website (optional)"
              value={formData.website}
              onChange={(e) => setFormData({ ...formData, website: e.target.value })}
            />
          </div>

          {/* Address */}
          <div>
            <label className="text-sm font-bold text-gray-700 block mb-3">Address</label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {["street", "city", "state", "pincode"].map((f) => (
                <Input
                  key={f}
                  label={f.charAt(0).toUpperCase() + f.slice(1)}
                  value={formData.address[f]}
                  onChange={(e) =>
                    setFormData({ ...formData, address: { ...formData.address, [f]: e.target.value } })
                  }
                />
              ))}
            </div>
          </div>

          <div className="p-3 bg-amber-50 rounded-2xl text-xs text-amber-700 flex items-start gap-2">
            <Shield size={14} className="mt-0.5 shrink-0" />
            Changing GST Number or Business Type will require re-verification by admin.
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)} className="w-full sm:w-auto">
              <X size={15} /> Cancel
            </Button>
            <Button size="sm" isLoading={isSaving} onClick={handleSave} className="w-full sm:w-auto">
              <Save size={15} /> Save Changes
            </Button>
          </div>
        </motion.div>
      )}

      {/* Saved Workers */}
      {profile?.savedWorkers?.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl border border-gray-100 p-4 sm:p-6"
        >
          <h3 className="text-lg font-black text-gray-900 mb-4 flex items-center gap-2">
            <Award size={20} className="text-orange-500" /> Saved Workers
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {profile.savedWorkers.map((w, idx) => (
              <div key={w.id || w._id || idx} className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white text-xs font-bold overflow-hidden shrink-0">
                    <ProfileAvatar
                      src={w.photoUrl || w.photo?.url}
                      alt={w.fullName || "Worker"}
                      fallbackText={w.fullName?.slice(0, 2) || "W"}
                      className="w-full h-full object-cover"
                      fallbackClassName="w-full h-full flex items-center justify-center text-white text-xs font-bold"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-gray-900 truncate">{w.fullName || "Worker"}</p>
                    <p className="text-[10px] text-gray-500">★ {w.avgRating?.toFixed(1) || "New"}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      <AvatarPickerModal
        isOpen={showAvatarModal}
        initialValue={profile?.photoUrl || profile?.photo?.url || ""}
        roleHint="employer"
        accent="blue"
        isSaving={isSavingAvatar}
        onClose={() => setShowAvatarModal(false)}
        onSave={handleSaveAvatar}
      />
    </div>
  );
}
