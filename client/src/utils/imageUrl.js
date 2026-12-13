import { getCartoonAvatarUri, isCartoonAvatarId } from "./cartoonAvatars.js";

/**
 * Extracts Google Drive file ID from common share/view/open/uc/thumbnail URLs.
 */
export function extractGoogleDriveFileId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const url = rawUrl.trim();
  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch?.[1]) return fileMatch[1];

  const queryMatch = url.match(
    /drive\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i
  );
  if (queryMatch?.[1]) return queryMatch[1];

  const userContentMatch = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i);
  if (userContentMatch?.[1]) return userContentMatch[1];

  return "";
}

/**
 * Normalizes user-provided profile photo URLs OR built-in `avatar:<id>` tokens
 * so cartoon avatars, direct images, Google Drive share links, and Unsplash URLs
 * render cleanly inside <img> tags.
 */
export function resolveProfileImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const url = rawUrl.trim();
  if (!url) return "";

  if (isCartoonAvatarId(url)) {
    return getCartoonAvatarUri(url);
  }

  if (url.startsWith("data:image/") || url.startsWith("blob:") || url.startsWith("/")) {
    return url;
  }

  // Upgrade http -> https or add https:// when scheme was omitted
  let normalized = url;
  if (normalized.startsWith("http://")) {
    normalized = normalized.replace(/^http:\/\//i, "https://");
  } else if (!normalized.startsWith("https://") && /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  const driveId = extractGoogleDriveFileId(normalized);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}=w800`;
  }

  // Google Photos / googleusercontent direct links
  if (/lh[0-9]+\.googleusercontent\.com\//i.test(normalized)) {
    return normalized;
  }

  // Unsplash page links (e.g. https://unsplash.com/photos/portrait-slug-ABC123xyz)
  if (/^https?:\/\/(?:www\.)?unsplash\.com\/photos\//i.test(normalized)) {
    const cleanPath = normalized.split("?")[0].replace(/\/+$/, "");
    const parts = cleanPath.split("/photos/")[1]?.split("/")[0] || "";
    const photoId = parts.includes("-") ? parts.split("-").pop() : parts;
    if (photoId) {
      return `https://unsplash.com/photos/${photoId}/download?w=800`;
    }
  }

  // Pexels photo page links (e.g. https://www.pexels.com/photo/slug-123456/)
  if (/^https?:\/\/(?:www\.)?pexels\.com\/photo\//i.test(normalized)) {
    const idMatch = normalized.match(/-(\d+)\/?(?:\?.*)?$/);
    if (idMatch?.[1]) {
      return `https://images.pexels.com/photos/${idMatch[1]}/pexels-photo-${idMatch[1]}.jpeg?auto=compress&cs=tinysrgb&w=600`;
    }
  }

  return normalized;
}

/**
 * Provides an ordered list of candidate image URLs so <img> can retry if a host redirects/blocks.
 */
export function getProfileImageCandidates(rawUrl) {
  const primary = resolveProfileImageUrl(rawUrl);
  if (!primary) return [];
  const candidates = [primary];

  const driveId = extractGoogleDriveFileId(rawUrl);
  if (driveId) {
    const alt1 = `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`;
    const alt2 = `https://drive.google.com/uc?export=view&id=${driveId}`;
    if (!candidates.includes(alt1)) candidates.push(alt1);
    if (!candidates.includes(alt2)) candidates.push(alt2);
  }

  return candidates;
}
