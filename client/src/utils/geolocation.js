import api from "../api/axios.js";

/**
 * Reverse-geocodes lat/lng via OpenStreetMap Nominatim with a tight timeout.
 */
export async function reverseGeocodeCoords(lat, lng) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}`,
      { signal: controller.signal }
    );
    const geo = await res.json();
    const addr = geo?.address || {};
    return {
      address: geo?.display_name || "",
      city: addr.city || addr.town || addr.village || addr.suburb || addr.state_district || "",
      state: addr.state || "",
    };
  } catch {
    return { address: "", city: "", state: "" };
  } finally {
    clearTimeout(timer);
  }
}

const getBrowserPosition = (options) =>
  new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });

/**
 * Multi-tier site location detector:
 * 1. High-accuracy browser GPS
 * 2. Coarse/network browser geolocation fallback
 * 3. Server-side Vercel Edge / IP geolocation fallback (/search/geo)
 */
export async function detectCurrentSiteLocation() {
  // Tier 1 & 2: Browser Geolocation API
  if (typeof navigator !== "undefined" && navigator.geolocation) {
    let pos = null;
    let source = "gps";

    try {
      pos = await getBrowserPosition({
        enableHighAccuracy: true,
        timeout: 5500,
        maximumAge: 30000,
      });
    } catch (err) {
      // Only skip Tier 2 if user explicitly denied permission (code === 1)
      if (err?.code !== 1) {
        try {
          pos = await getBrowserPosition({
            enableHighAccuracy: false,
            timeout: 5500,
            maximumAge: 180000,
          });
          source = "network";
        } catch {}
      }
    }

    if (pos?.coords) {
      const lat = Number(pos.coords.latitude);
      const lng = Number(pos.coords.longitude);
      const rev = await reverseGeocodeCoords(lat, lng);
      return {
        lat,
        lng,
        city: rev.city,
        state: rev.state,
        address: rev.address || `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        source,
      };
    }
  }

  // Tier 3: Backend Vercel Edge / IP Geolocation fallback (works even when GPS is disabled)
  try {
    const geoRes = await api.get("/search/geo");
    const g = geoRes?.data?.data;
    if (g && Number.isFinite(Number(g.lat)) && Number.isFinite(Number(g.lng))) {
      const lat = Number(g.lat);
      const lng = Number(g.lng);
      const rev = g.address ? { address: g.address, city: g.city, state: g.state } : await reverseGeocodeCoords(lat, lng);
      return {
        lat,
        lng,
        city: g.city || rev.city || "",
        state: g.state || rev.state || "",
        address: rev.address || g.address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        source: g.source || "ip",
      };
    }
  } catch {}

  return null;
}

