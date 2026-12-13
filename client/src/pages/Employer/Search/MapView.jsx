import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { MapPin } from "lucide-react";
import { useSocket } from "../../../hooks/useSocket.js";

// Lazy-import Leaflet to avoid SSR issues
let L;
if (typeof window !== "undefined") {
  L = await import("leaflet").then(m => m.default || m);
}

// Custom orange marker icon
const createWorkerIcon = (isAvailable = true) => {
  if (!L) return null;
  return L.divIcon({
    html: `
      <div style="
        width: 40px; height: 40px;
        background: ${isAvailable ? "linear-gradient(135deg,#f97316,#fb923c)" : "#9ca3af"};
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        border: 3px solid white;
        box-shadow: 0 4px 14px rgba(249,115,22,0.4);
        display:flex; align-items:center; justify-content:center;
      ">
        <div style="transform:rotate(45deg);color:white;font-size:14px">👷</div>
      </div>
    `,
    className: "",
    iconSize: [40, 40],
    iconAnchor: [20, 40],
    popupAnchor: [0, -44],
  });
};

export default function MapView({ workers, onMarkerClick }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});
  const socket = useSocket();

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current || !L) return;

    // Initialize map centred on India
    const map = L.map(mapRef.current, {
      center: [20.5937, 78.9629],
      zoom: 5,
      zoomControl: true,
    });

    // Choose a tile layer that matches app theme (dark/light)
    const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const tileUrl = isDark
      ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

    L.tileLayer(tileUrl, {
      attribution: isDark
        ? '© <a href="https://carto.com/attributions">CARTO</a> © OpenStreetMap'
        : '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    mapInstanceRef.current = map;

    // Force a resize check once the map is mounted in a responsive layout
    setTimeout(() => map.invalidateSize(), 200);

    // Try to get accurate user GPS and zoom there (no stale cache)
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (!mapInstanceRef.current) return;
          map.setView([coords.latitude, coords.longitude], 13);

          // User location marker
          L.circleMarker([coords.latitude, coords.longitude], {
            radius: 10,
            fillColor: "#3b82f6",
            color: "white",
            weight: 3,
            fillOpacity: 0.9,
          }).addTo(map).bindPopup("📍 You are here");
        },
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    }

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersRef.current = {};
    };
  }, []);

  // Render worker markers when workers list updates
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !L) return;

    // Remove stale markers
    Object.values(markersRef.current).forEach((m) => m.remove());
    markersRef.current = {};

    workers.forEach((worker) => {
      const coords =
        worker.location?.coordinates ||
        (worker.locationLat && worker.locationLng ? [worker.locationLng, worker.locationLat] : null);
      if (!coords || (coords[0] === 0 && coords[1] === 0)) return;
      const [lng, lat] = coords;

      const icon = createWorkerIcon(worker.isAvailable);
      const marker = L.marker([lat, lng], { icon }).addTo(map);
      marker.bindPopup(`
        <div style="font-family:Inter,sans-serif;min-width:170px">
          <strong style="font-size:14px">${worker.fullName || "Worker"}</strong><br/>
          <span style="color:#6b7280;font-size:12px">${worker.primarySkill?.name || worker.customCategory || "Skilled Worker"}</span><br/>
          <span style="color:#f97316;font-weight:700">₹${worker.dailyRate || worker.hourlyRate || 0}${worker.dailyRate ? "/day" : "/hr"}</span>&nbsp;&nbsp;
          <span style="color:#eab308">★ ${(worker.avgRating || 0).toFixed(1)}</span>
        </div>
      `);
      // Open profile when marker popup is clicked or marker clicked
      marker.on('click', () => {
        if (onMarkerClick) onMarkerClick(worker);
      });

      const keyId = worker.userId || worker.id || worker._id;
      if (keyId) markersRef.current[keyId] = marker;
    });
  }, [workers]);

  // Listen for live location updates via socket
  useEffect(() => {
    if (!socket || !L) return;

    socket.on("worker:location-changed", ({ workerId, lat, lng }) => {
      const marker = markersRef.current[workerId];
      if (marker) {
        marker.setLatLng([lat, lng]);
      }
    });

    return () => {
      socket.off("worker:location-changed");
    };
  }, [socket]);

  return (
    <div className="bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm" style={{ height: "520px" }}>
      {workers.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-4 text-center shadow-xl">
            <MapPin size={28} className="text-orange-400 mx-auto mb-2" />
            <p className="text-sm text-gray-600 font-medium">Search to see workers on the map</p>
          </div>
        </div>
      )}
      <div ref={mapRef} className="w-full h-full z-0" />
    </div>
  );
}
