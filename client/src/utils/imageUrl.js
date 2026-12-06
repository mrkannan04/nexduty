/**
 * Normalizes user-provided profile photo URLs so direct images, Google Drive share links,
 * and Unsplash page/image URLs render cleanly inside <img> tags.
 */
export function resolveProfileImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const url = rawUrl.trim();
  if (!url) return "";

  if (url.startsWith("data:image/") || url.startsWith("blob:") || url.startsWith("/")) {
    return url;
  }

  // Upgrade http -> https for external image hosts when possible
  const normalized = url.startsWith("http://") ? url.replace(/^http:\/\//i, "https://") : url;

  // Google Drive file share links -> reliable thumbnail endpoint
  // Examples:
  // - https://drive.google.com/file/d/FILE_ID/view?usp=sharing
  // - https://drive.google.com/open?id=FILE_ID
  // - https://drive.google.com/uc?export=view&id=FILE_ID
  const driveFileMatch = normalized.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveFileMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${driveFileMatch[1]}&sz=w1000`;
  }

  const driveQueryMatch = normalized.match(
    /drive\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i
  );
  if (driveQueryMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${driveQueryMatch[1]}&sz=w1000`;
  }

  // Google Photos / googleusercontent direct links
  if (/lh3\.googleusercontent\.com\//i.test(normalized)) {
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

  // Direct Unsplash CDN (images.unsplash.com / plus.unsplash.com) or any direct image URL
  return normalized;
}
