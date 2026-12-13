import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import {
  Settings, User, Bell, Moon, Globe, Shield, Phone,
  LogOut, Trash2, ChevronRight, RefreshCw, PlusCircle,
  Check, AlertTriangle, Landmark, MapPin,
} from "lucide-react";
import { toast } from "sonner";
import * as authApi from "../../api/auth.js";
import { detectCurrentSiteLocation } from "../../utils/geolocation.js";
import {
  logoutUser,
  setActiveRole,
  addRole as addRoleAction,
  updateUser,
  selectCurrentUser,
  selectActiveRole,
  selectRoles,
  selectHasDualRole,
} from "../../redux/slices/authSlice.js";
import Button from "../../components/common/Button.jsx";

function SectionCard({ title, children }) {
  return (
    <div className="bg-white rounded-3xl border border-gray-100 overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-50">
        <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function SettingRow({ icon: Icon, label, desc, onClick, danger, right }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-4 px-6 py-4 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0 text-left ${danger ? "hover:bg-red-50" : ""}`}
    >
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${danger ? "bg-red-50" : "bg-orange-50"}`}>
        <Icon size={18} className={danger ? "text-red-500" : "text-orange-500"} />
      </div>
      <div className="flex-1">
        <p className={`text-sm font-semibold ${danger ? "text-red-600" : "text-gray-900"}`}>{label}</p>
        {desc && <p className="text-xs text-gray-500 mt-0.5">{desc}</p>}
      </div>
      {right || <ChevronRight size={16} className="text-gray-300" />}
    </button>
  );
}

export default function SettingsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(selectCurrentUser);
  const activeRole = useSelector(selectActiveRole);
  const roles = useSelector(selectRoles);
  const hasDualRole = useSelector(selectHasDualRole);

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showAddRoleModal, setShowAddRoleModal] = useState(false);
  const [showBankModal, setShowBankModal] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [bankDetails, setBankDetails] = useState({ accountNumber: "", ifsc: "", bankName: "", holder: "" });
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [mobilePhone, setMobilePhone] = useState(user?.phone || "");
  const [isSavingPhone, setIsSavingPhone] = useState(false);
  const getStoredDark = () => {
    try {
      const saved = localStorage.getItem("nexduty_dark_mode");
      if (saved === "1" || saved === "true") return true;
      if (saved === "0" || saved === "false") return false;
    } catch {}
    return user?.prefersDarkMode ?? false;
  };

  const [prefs, setPrefs] = useState({
    newJob: user?.notificationPrefs?.newJob ?? true,
    payment: user?.notificationPrefs?.payment ?? true,
    messages: user?.notificationPrefs?.messages ?? true,
    promotions: user?.notificationPrefs?.promotions ?? false,
    prefersDarkMode: getStoredDark(),
    preferredLanguage: user?.preferredLanguage ?? "en",
  });

  const otherRole = roles.find((r) => r !== activeRole);
  const roleLabel = (r) => (r === "ready2work" ? "Worker (Find Work)" : "Employer (Hire Workers)");

  useEffect(() => {
    setMobilePhone(user?.phone || "");
    const nextDark = typeof user?.prefersDarkMode === "boolean" ? user.prefersDarkMode : getStoredDark();
    setPrefs({
      newJob: user?.notificationPrefs?.newJob ?? true,
      payment: user?.notificationPrefs?.payment ?? true,
      messages: user?.notificationPrefs?.messages ?? true,
      promotions: user?.notificationPrefs?.promotions ?? false,
      prefersDarkMode: nextDark,
      preferredLanguage: user?.preferredLanguage ?? "en",
    });
  }, [user]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", Boolean(prefs.prefersDarkMode));
    try {
      localStorage.setItem("nexduty_dark_mode", prefs.prefersDarkMode ? "1" : "0");
    } catch {}
  }, [prefs.prefersDarkMode]);

  const handleToggleDarkMode = async (enabled) => {
    const nextPrefs = { ...prefs, prefersDarkMode: enabled };
    setPrefs(nextPrefs);
    document.documentElement.classList.toggle("dark", enabled);
    try {
      localStorage.setItem("nexduty_dark_mode", enabled ? "1" : "0");
    } catch {}
    dispatch(updateUser({ prefersDarkMode: enabled }));
    try {
      const response = await authApi.updateNotificationPrefs(nextPrefs);
      const updatedUser = response?.data?.data?.user;
      if (updatedUser) dispatch(updateUser(updatedUser));
      toast.success(enabled ? "Dark mode enabled" : "Light mode enabled");
    } catch {}
  };

  const handleSavePreferences = async () => {
    setIsSavingPrefs(true);
    try {
      const response = await authApi.updateNotificationPrefs(prefs);
      const updatedUser = response?.data?.data?.user;
      if (updatedUser) {
        dispatch(updateUser(updatedUser));
      } else {
        dispatch(updateUser({ prefersDarkMode: prefs.prefersDarkMode, preferredLanguage: prefs.preferredLanguage }));
      }
      toast.success("Preferences updated");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update preferences");
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handleSwitchRole = async () => {
    if (!otherRole) return;
    setIsSwitching(true);
    try {
      const res = await authApi.switchRole(otherRole);
      const updatedUser = res?.data?.data?.user;
      if (updatedUser) {
        dispatch(updateUser(updatedUser));
      } else {
        dispatch(setActiveRole(otherRole));
      }
      toast.success(`Switched to ${roleLabel(otherRole)}`);
      navigate(otherRole === "ready2work" ? "/worker/dashboard" : "/employer/dashboard");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to switch role");
    } finally {
      setIsSwitching(false);
    }
  };

  const handleAddRole = async () => {
    const newRole = roles.includes("ready2work") ? "give2work" : "ready2work";
    try {
      await authApi.addRole(newRole);
      dispatch(addRoleAction(newRole));
      toast.success(`${roleLabel(newRole)} added to your account!`);
      setShowAddRoleModal(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to add role");
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await authApi.logout();
      dispatch(logoutUser());
      navigate("/");
    } catch {
      dispatch(logoutUser());
      navigate("/");
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await authApi.deleteAccount();
      dispatch(logoutUser());
      toast.success("Account deleted. We're sorry to see you go.");
      navigate("/");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete account");
    }
  };

  const handleSavePhone = async (e) => {
    e.preventDefault();
    const digits = mobilePhone.replace(/\D/g, "");
    if (digits.length < 10) {
      toast.error("Please enter a valid 10-digit mobile number");
      return;
    }
    setIsSavingPhone(true);
    try {
      const res = await authApi.updatePhone(mobilePhone);
      const updatedUser = res?.data?.data?.user;
      if (updatedUser) {
        dispatch(updateUser(updatedUser));
        setMobilePhone(updatedUser.phone || mobilePhone);
      }
      toast.success("Mobile number saved!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update mobile number");
    } finally {
      setIsSavingPhone(false);
    }
  };

  const handleSaveBankAccount = async () => {
    try {
      await authApi.saveBankAccount(bankDetails);
      toast.success("Bank account saved successfully");
      setShowBankModal(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save bank account");
    }
  };

  const handleDetectLocation = async () => {
    setIsUpdatingLocation(true);
    try {
      const detected = await detectCurrentSiteLocation({
        allowIpFallback: false,
        maximumAge: 0,
        highAccuracyTimeout: 10000,
      });

      if (!detected || !Number.isFinite(detected.lat) || !Number.isFinite(detected.lng)) {
        toast.error("Device GPS unavailable or denied. Open My Profile to pin your exact spot on the map.");
        return;
      }

      const res = await authApi.updateLocation({
        lat: detected.lat,
        lng: detected.lng,
        address: detected.address || "Current GPS location",
        city: detected.city || "",
        state: detected.state || "",
      });

      window.dispatchEvent(
        new CustomEvent("nexduty:worker-location-updated", {
          detail: {
            lat: detected.lat,
            lng: detected.lng,
            city: detected.city || "",
            state: detected.state || "",
            address: detected.address || "",
            source: detected.source || "gps",
          },
        })
      );

      toast.success(
        `${res?.data?.message || "Location updated"}${detected.city ? ` (${detected.city})` : ""}`
      );
    } catch (err) {
      toast.error(err?.response?.data?.message || "Unable to detect current location");
    } finally {
      setIsUpdatingLocation(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto pb-24 md:pb-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
          <Settings size={22} className="text-orange-500" /> Settings
        </h1>
        <p className="text-gray-500 text-sm mt-1">Manage your account and preferences</p>
      </div>

      {/* Account */}
      <SectionCard title="Account">
        <form onSubmit={handleSavePhone} className="px-4 sm:px-6 py-4 border-b border-gray-50 space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-orange-50 flex items-center justify-center shrink-0">
              <Phone size={16} className="text-orange-500" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">Mobile Number *</p>
              <p className="text-xs text-gray-500">Required for job alerts, live tracking & verification</p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="tel"
              required
              value={mobilePhone}
              onChange={(e) => setMobilePhone(e.target.value)}
              placeholder="+91 9876543210"
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm text-gray-900 outline-none focus:bg-white focus:border-orange-500"
            />
            <Button type="submit" size="sm" isLoading={isSavingPhone} className="shrink-0">
              Save Number
            </Button>
          </div>
        </form>
        <SettingRow
          icon={User}
          label="Edit Profile"
          desc={activeRole === "ready2work" ? "Update your worker profile" : "Update your employer profile"}
          onClick={() => navigate(activeRole === "ready2work" ? "/worker/profile" : "/employer/profile")}
        />
        <SettingRow
          icon={Shield}
          label="KYC Verification"
          desc="Upload identity documents for verification"
          onClick={() => navigate("/worker/onboarding")}
        />
        <SettingRow
          icon={Landmark}
          label="Bank Account"
          desc="Save your payout details for withdrawals"
          onClick={() => setShowBankModal(true)}
        />
      </SectionCard>

      {/* Role Management */}
      <SectionCard title="Role Management">
        {/* Current role */}
        <div className="px-6 py-4 border-b border-gray-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center">
              <Check size={18} className="text-orange-500" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-gray-900">Current Role</p>
              <p className="text-xs text-orange-500 font-medium mt-0.5">
                {roleLabel(activeRole)}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-orange-100 text-orange-600">
              ACTIVE
            </span>
          </div>
        </div>

        {/* Switch role */}
        {hasDualRole && (
          <SettingRow
            icon={RefreshCw}
            label={`Switch to ${roleLabel(otherRole)}`}
            desc="Toggle between your two roles"
            onClick={handleSwitchRole}
            right={
              isSwitching
                ? <div className="w-4 h-4 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                : <ChevronRight size={16} className="text-gray-300" />
            }
          />
        )}

        {/* Add second role */}
        {!hasDualRole && (
          <SettingRow
            icon={PlusCircle}
            label={`Add ${roles.includes("ready2work") ? "Employer" : "Worker"} Role`}
            desc="Enable dual-role access on your account"
            onClick={() => setShowAddRoleModal(true)}
          />
        )}
      </SectionCard>

      {/* Location */}
      <SectionCard title="Location">
        <SettingRow
          icon={MapPin}
          label="Use current GPS location"
          desc="Update your current location for worker/employer matching"
          onClick={handleDetectLocation}
          right={
            isUpdatingLocation ? (
              <div className="w-4 h-4 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
            ) : (
              <ChevronRight size={16} className="text-gray-300" />
            )
          }
        />
      </SectionCard>

      {/* Preferences */}
      <SectionCard title="Preferences">
        <div className="p-6 space-y-4">
          <div className="rounded-2xl border border-gray-100 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center">
                <Bell size={18} className="text-orange-500" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900">Notifications</p>
                <p className="text-xs text-gray-500">Choose which alerts you receive</p>
              </div>
            </div>
            {[
              { key: "newJob", label: "New jobs" },
              { key: "payment", label: "Payments" },
              { key: "messages", label: "Messages" },
              { key: "promotions", label: "Promotions" },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-700">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) => setPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                  className="h-4 w-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500"
                />
              </label>
            ))}
          </div>

          <div className="rounded-2xl border border-gray-100 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center">
                <Moon size={18} className="text-orange-500" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900">Theme</p>
                <p className="text-xs text-gray-500">Use the dark interface</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(prefs.prefersDarkMode)}
              onClick={() => handleToggleDarkMode(!prefs.prefersDarkMode)}
              className="w-full flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2.5 text-sm text-gray-700 cursor-pointer touch-manipulation"
            >
              <span className="font-medium">Dark mode</span>
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  prefs.prefersDarkMode ? "bg-orange-500" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    prefs.prefersDarkMode ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="rounded-2xl border border-gray-100 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center">
                <Globe size={18} className="text-orange-500" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900">Language</p>
                <p className="text-xs text-gray-500">Pick your preferred language</p>
              </div>
            </div>
            <select
              value={prefs.preferredLanguage}
              onChange={(e) => setPrefs((prev) => ({ ...prev, preferredLanguage: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="ta">Tamil</option>
            </select>
          </div>

          <Button fullWidth onClick={handleSavePreferences} isLoading={isSavingPrefs}>
            Save Preferences
          </Button>
        </div>
      </SectionCard>

      {/* Danger Zone */}
      <SectionCard title="Danger Zone">
        <SettingRow
          icon={LogOut}
          label="Logout"
          desc="Sign out of this device"
          onClick={handleLogout}
          danger
        />
        <SettingRow
          icon={Trash2}
          label="Delete Account"
          desc="Permanently deactivate your account"
          onClick={() => setShowDeleteModal(true)}
          danger
        />
      </SectionCard>

      {/* Add Role Confirmation Modal */}
      {showAddRoleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl"
          >
            <PlusCircle size={40} className="text-orange-500 mx-auto mb-4" />
            <h3 className="text-xl font-black text-gray-900 text-center mb-2">Add Second Role</h3>
            <p className="text-gray-500 text-sm text-center mb-6">
              You'll be able to switch between Worker and Employer roles anytime from Settings.
            </p>
            <div className="flex gap-3">
              <Button variant="secondary" fullWidth onClick={() => setShowAddRoleModal(false)}>
                Cancel
              </Button>
              <Button fullWidth onClick={handleAddRole}>
                Add Role
              </Button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Bank Account Modal */}
      {showBankModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl"
          >
            <Landmark size={36} className="text-orange-500 mx-auto mb-4" />
            <h3 className="text-xl font-black text-gray-900 text-center mb-2">Add Bank Account</h3>
            <p className="text-gray-500 text-sm text-center mb-6">This will be used for future withdrawals.</p>
            <div className="space-y-3">
              <input
                className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 outline-none focus:border-orange-400"
                placeholder="Bank Name"
                value={bankDetails.bankName}
                onChange={(e) => setBankDetails((prev) => ({ ...prev, bankName: e.target.value }))}
              />
              <input
                className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 outline-none focus:border-orange-400"
                placeholder="Account Holder Name"
                value={bankDetails.holder}
                onChange={(e) => setBankDetails((prev) => ({ ...prev, holder: e.target.value }))}
              />
              <input
                className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 outline-none focus:border-orange-400"
                placeholder="Account Number"
                value={bankDetails.accountNumber}
                onChange={(e) => setBankDetails((prev) => ({ ...prev, accountNumber: e.target.value }))}
              />
              <input
                className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 outline-none focus:border-orange-400"
                placeholder="IFSC Code"
                value={bankDetails.ifsc}
                onChange={(e) => setBankDetails((prev) => ({ ...prev, ifsc: e.target.value }))}
              />
            </div>
            <div className="flex gap-3 mt-6">
              <Button variant="secondary" fullWidth onClick={() => setShowBankModal(false)}>
                Cancel
              </Button>
              <Button fullWidth onClick={handleSaveBankAccount}>
                Save Bank Details
              </Button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Delete Account Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl"
          >
            <AlertTriangle size={40} className="text-red-500 mx-auto mb-4" />
            <h3 className="text-xl font-black text-gray-900 text-center mb-2">Delete Account?</h3>
            <p className="text-gray-500 text-sm text-center mb-6">
              This will deactivate your account and anonymize your data. This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <Button variant="secondary" fullWidth onClick={() => setShowDeleteModal(false)}>
                Cancel
              </Button>
              <button
                onClick={handleDeleteAccount}
                className="flex-1 py-3 px-4 bg-red-500 hover:bg-red-600 text-white rounded-2xl font-bold text-sm transition-colors"
              >
                Delete Account
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
