import api from "../api/axios.js";

/**
 * Reverse-geocodes lat/lng via OpenStreetMap Nominatim with a tight timeout.
 */
export async function reverseGeocodeCoords(lat, lng) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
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
      pincode: addr.postcode || "",
      street: addr.road || addr.neighbourhood || addr.suburb || "",
    };
  } catch {
    return { address: "", city: "", state: "", pincode: "", street: "" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Forward-geocodes a text address/city into coordinates via OpenStreetMap Nominatim.
 */
export async function geocodeAddressQuery(query) {
  const trimmed = String(query || "").trim();
  if (!trimmed) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${encodeURIComponent(
        trimmed
      )}`,
      { signal: controller.signal }
    );
    const results = await res.json();
    if (!Array.isArray(results) || results.length === 0) return null;
    const hit = results[0];
    const addr = hit.address || {};
    return {
      lat: Number(hit.lat),
      lng: Number(hit.lon),
      address: hit.display_name || trimmed,
      city: addr.city || addr.town || addr.village || addr.suburb || addr.state_district || "",
      state: addr.state || "",
      pincode: addr.postcode || "",
      street: addr.road || addr.suburb || "",
    };
  } catch {
    return null;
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
 * 1. High-accuracy browser GPS (with fresh lock when maximumAge = 0)
 * 2. Coarse/network browser geolocation fallback (skipped if permission denied)
 * 3. Server-side Vercel Edge / IP geolocation fallback (/search/geo) when allowIpFallback = true
 */
export async function detectCurrentSiteLocation(options = {}) {
  const {
    allowIpFallback = true,
    maximumAge = 0,
    highAccuracyTimeout = 10000,
  } = options;

  // Tier 1 & 2: Browser Geolocation API
  if (typeof navigator !== "undefined" && navigator.geolocation) {
    let pos = null;
    let source = "gps";

    try {
      pos = await getBrowserPosition({
        enableHighAccuracy: true,
        timeout: highAccuracyTimeout,
        maximumAge,
      });
    } catch (err) {
      // Only skip Tier 2 if user explicitly denied permission (code === 1)
      if (err?.code !== 1) {
        try {
          pos = await getBrowserPosition({
            enableHighAccuracy: false,
            timeout: 7000,
            maximumAge,
          });
          source = "network";
        } catch {}
      }
    }

    if (pos?.coords) {
      const lat = Number(pos.coords.latitude);
      const lng = Number(pos.coords.longitude);
      const accuracy = Number(pos.coords.accuracy);
      const rev = await reverseGeocodeCoords(lat, lng);
      return {
        lat,
        lng,
        accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : null,
        city: rev.city,
        state: rev.state,
        pincode: rev.pincode,
        street: rev.street,
        address: rev.address || `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        source,
      };
    }
  }

  // Tier 3: Backend Vercel Edge / IP Geolocation fallback (only when explicitly allowed)
  if (allowIpFallback) {
    try {
      const geoRes = await api.get("/search/geo");
      const g = geoRes?.data?.data;
      if (g && Number.isFinite(Number(g.lat)) && Number.isFinite(Number(g.lng))) {
        const lat = Number(g.lat);
        const lng = Number(g.lng);
        const rev = g.address
          ? { address: g.address, city: g.city, state: g.state, pincode: "", street: "" }
          : await reverseGeocodeCoords(lat, lng);
        return {
          lat,
          lng,
          accuracy: null,
          city: g.city || rev.city || "",
          state: g.state || rev.state || "",
          pincode: rev.pincode || "",
          street: rev.street || "",
          address: rev.address || g.address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          source: g.source || "ip",
        };
      }
    } catch {}
  }

  return null;
}
