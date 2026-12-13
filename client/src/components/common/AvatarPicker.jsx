import { useState, useEffect } from "react";
import { Link2, Sparkles, Check, X, AlertCircle, User } from "lucide-react";
import { CARTOON_AVATARS, isCartoonAvatarId } from "../../utils/cartoonAvatars.js";
import { getProfileImageCandidates } from "../../utils/imageUrl.js";
import ProfileAvatar from "./ProfileAvatar.jsx";
import Button from "./Button.jsx";

/**
 * Reusable 2-method Profile Image Chooser:
 *   Method 1: Image Link (Unsplash / Google Drive / Direct URL)
 *   Method 2: Cartoon Avatars (12 built-in vector cartoon portraits)
 */
export function AvatarPickerField({
  value = "",
  onChange,
  roleHint = "worker", // "worker" | "employer" | "all"
  accent = "orange", // "orange" | "blue"
  compact = false,
}) {
  const isCartoon = isCartoonAvatarId(value);
  const [activeTab, setActiveTab] = useState(isCartoon ? "cartoon" : "link");
  const [linkStatus, setLinkStatus] = useState("idle"); // "idle" | "checking" | "ok" | "error"
  const [candIdx, setCandIdx] = useState(0);

  const linkCandidates = getProfileImageCandidates(!isCartoon ? value : "");
  const testUrl = !isCartoon ? linkCandidates[candIdx] || "" : "";

  useEffect(() => {
    if (isCartoonAvatarId(value)) {
      setLinkStatus("idle");
      return;
    }
    if (!value || !String(value).trim()) {
      setLinkStatus("idle");
      setCandIdx(0);
      return;
    }
    setCandIdx(0);
    setLinkStatus("checking");
  }, [value]);

  const sortedAvatars = [...CARTOON_AVATARS].sort((a, b) => {
    if (roleHint === "all") return 0;
    const aMatch = a.roleHint === roleHint ? 0 : 1;
    const bMatch = b.roleHint === roleHint ? 0 : 1;
    return aMatch - bMatch;
  });

  const activeRing = accent === "blue" ? "border-blue-500 ring-2 ring-blue-500/25" : "border-orange-500 ring-2 ring-orange-500/25";
  const activeTabCls =
    accent === "blue"
      ? "bg-blue-600 text-white shadow-sm"
      : "bg-orange-500 text-white shadow-sm";

  return (
    <div className="p-3.5 sm:p-4 bg-orange-50/50 dark:bg-slate-900/70 border border-orange-100 dark:border-slate-700 rounded-2xl space-y-3.5">
      {/* Top Preview + 2-Method Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-800 border border-orange-200 dark:border-slate-600 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
            <ProfileAvatar
              src={value}
              alt="Avatar Preview"
              fallbackIcon={<User size={22} className={accent === "blue" ? "text-blue-400" : "text-orange-400"} />}
              className="w-full h-full object-cover"
              fallbackClassName="w-full h-full flex items-center justify-center"
            />
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900 dark:text-white">
              Profile Photo / Cartoon Avatar
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Choose via image link or pick a built-in cartoon avatar
            </p>
          </div>
        </div>

        {/* Method Switcher (strictly 2 methods) */}
        <div className="inline-flex p-1 rounded-xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("link")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "link"
                ? activeTabCls
                : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700"
            }`}
          >
            <Link2 size={13} /> Image Link
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("cartoon")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "cartoon"
                ? activeTabCls
                : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700"
            }`}
          >
            <Sparkles size={13} /> Cartoon Avatar
          </button>
        </div>
      </div>

      {/* Method 1: Image Link */}
      {activeTab === "link" && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              type="url"
              value={isCartoon ? "" : value || ""}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Paste Google Drive share link, Unsplash, or image URL..."
              className="flex-1 min-w-0 h-[42px] px-3.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-xl text-xs sm:text-sm text-gray-900 dark:text-white outline-none focus:border-orange-500"
            />
            {value && (
              <button
                type="button"
                onClick={() => onChange("")}
                className="px-3 h-[42px] rounded-xl border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-500 hover:text-red-500 shrink-0"
                title="Clear photo"
              >
                Clear
              </button>
            )}
          </div>

          {/* Invisible image tester for instant feedback on link validity */}
          {testUrl && (
            <img
              key={testUrl}
              src={testUrl}
              referrerPolicy="no-referrer"
              alt=""
              className="hidden"
              onLoad={() => setLinkStatus("ok")}
              onError={() => {
                if (candIdx + 1 < linkCandidates.length) {
                  setCandIdx((i) => i + 1);
                } else {
                  setLinkStatus("error");
                }
              }}
            />
          )}

          {linkStatus === "ok" && !isCartoon && value && (
            <p className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
              <Check size={12} /> Link preview loaded! Click Save to keep it.
            </p>
          )}
          {linkStatus === "error" && !isCartoon && value && (
            <div className="text-[11px] text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 rounded-xl p-2 flex items-start gap-1.5">
              <AlertCircle size={13} className="shrink-0 mt-0.5" />
              <span>
                This link could not be loaded (for Google Drive, set sharing to &ldquo;Anyone with the link&rdquo;, or switch to the <b>Cartoon Avatar</b> tab).
              </span>
            </div>
          )}
        </div>
      )}

      {/* Method 2: Cartoon Avatar Grid */}
      {activeTab === "cartoon" && (
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
          {sortedAvatars.map((av) => {
            const selected = value === av.id;
            return (
              <button
                key={av.id}
                type="button"
                onClick={() => onChange(av.id)}
                className={`group relative flex flex-col items-center p-1.5 rounded-2xl border transition-all cursor-pointer ${
                  selected
                    ? `${activeRing} bg-white dark:bg-slate-800 scale-[1.03]`
                    : "border-gray-200/80 dark:border-slate-700 bg-white/80 dark:bg-slate-800/60 hover:border-orange-300"
                }`}
              >
                <img
                  src={av.dataUri}
                  alt={av.label}
                  className={`${compact ? "w-11 h-11" : "w-12 h-12 sm:w-14 sm:h-14"} rounded-xl object-cover`}
                />
                <span className="text-[10px] font-bold text-gray-700 dark:text-gray-300 mt-1 truncate max-w-full">
                  {av.label}
                </span>
                {selected && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                    <Check size={11} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Quick Modal wrapper triggered when user taps the camera/avatar icon on their profile card.
 */
export function AvatarPickerModal({
  isOpen,
  initialValue = "",
  roleHint = "worker",
  accent = "orange",
  isSaving = false,
  onClose,
  onSave,
}) {
  const [draft, setDraft] = useState(initialValue || "");

  useEffect(() => {
    if (isOpen) setDraft(initialValue || "");
  }, [isOpen, initialValue]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-2xl w-full max-w-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black text-gray-900 dark:text-white">
            Update Profile Picture
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <AvatarPickerField
          value={draft}
          onChange={setDraft}
          roleHint={roleHint}
          accent={accent}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            isLoading={isSaving}
            onClick={() => onSave(draft)}
          >
            <Check size={15} /> Save Avatar
          </Button>
        </div>
      </div>
    </div>
  );
}
