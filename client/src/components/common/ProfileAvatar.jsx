import { useState, useEffect, useMemo } from "react";
import { getProfileImageCandidates } from "../../utils/imageUrl.js";

/**
 * Resilient profile avatar / photo renderer.
 * Retries alternate CDN URLs (e.g., Google Drive mirrors) and falls back cleanly to initials.
 */
export default function ProfileAvatar({
  src,
  alt = "Profile",
  fallbackText = "U",
  fallbackIcon = null,
  className = "w-12 h-12 rounded-2xl object-cover",
  fallbackClassName = "w-12 h-12 rounded-2xl bg-orange-500 flex items-center justify-center text-white font-bold text-base",
}) {
  const candidates = useMemo(() => getProfileImageCandidates(src), [src]);
  const [attemptIdx, setAttemptIdx] = useState(0);
  const [allFailed, setAllFailed] = useState(false);

  useEffect(() => {
    setAttemptIdx(0);
    setAllFailed(false);
  }, [src]);

  const activeUrl = !allFailed ? candidates[attemptIdx] : "";

  if (!activeUrl) {
    return (
      <div className={fallbackClassName} aria-label={alt}>
        {fallbackIcon || fallbackText}
      </div>
    );
  }

  return (
    <img
      src={activeUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        if (attemptIdx + 1 < candidates.length) {
          setAttemptIdx((idx) => idx + 1);
        } else {
          setAllFailed(true);
        }
      }}
    />
  );
}
