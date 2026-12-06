import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import L from "leaflet";

const DEFAULT_LAT = 12.9716;
const DEFAULT_LNG = 77.5946;

const pinIcon = L.divIcon({
  className: "nexduty-pin-marker",
  html: `
    <div style="position:relative;width:32px;height:40px;display:flex;align-items:center;justify-content:center;">
      <div style="width:26px;height:26px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#f97316;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(249,115,22,0.45);"></div>
      <div style="position:absolute;top:9px;width:8px;height:8px;border-radius:9999px;background:#ffffff;"></div>
    </div>
  `,
  iconSize: [32, 40],
  iconAnchor: [16, 36],
});

export default function LocationPickerMap({
  lat,
  lng,
  onSelect,
  height = "240px",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  const hasCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat !== 0 &&
    parsedLng !== 0;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initLat = hasCoords ? parsedLat : DEFAULT_LAT;
    const initLng = hasCoords ? parsedLng : DEFAULT_LNG;

    const map = L.map(containerRef.current, {
      center: [initLat, initLng],
      zoom: hasCoords ? 15 : 5,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([initLat, initLng], {
      icon: pinIcon,
      draggable: true,
    }).addTo(map);

    const emitChange = (nextLat, nextLng) => {
      if (onSelectRef.current) {
        onSelectRef.current(Number(nextLat.toFixed(6)), Number(nextLng.toFixed(6)));
      }
    };

    map.on("click", (e) => {
      const { lat: clickLat, lng: clickLng } = e.latlng;
      marker.setLatLng([clickLat, clickLng]);
      map.panTo([clickLat, clickLng]);
      emitChange(clickLat, clickLng);
    });

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      map.panTo([pos.lat, pos.lng]);
      emitChange(pos.lat, pos.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    // Ensure tiles render accurately inside animated modals/steps
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current || !hasCoords) return;
    const currentPos = markerRef.current.getLatLng();
    if (
      Math.abs(currentPos.lat - parsedLat) > 0.00001 ||
      Math.abs(currentPos.lng - parsedLng) > 0.00001
    ) {
      markerRef.current.setLatLng([parsedLat, parsedLng]);
      mapRef.current.setView([parsedLat, parsedLng], Math.max(mapRef.current.getZoom(), 14), {
        animate: true,
      });
    }
  }, [hasCoords, parsedLat, parsedLng]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="w-full rounded-2xl overflow-hidden border border-gray-200 bg-slate-100 z-0"
    />
  );
}
