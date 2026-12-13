import { useState, useEffect, useRef } from "react";
import { MapPin, Navigation } from "lucide-react";
import { toast } from "sonner";
import Input from "../../../components/common/Input.jsx";
import LocationPickerMap from "../../../components/common/LocationPickerMap.jsx";
import { AvatarPickerField } from "../../../components/common/AvatarPicker.jsx";
import { detectCurrentSiteLocation, reverseGeocodeCoords } from "../../../utils/geolocation.js";

export default function StepPersonal({ data, updateData }) {
  const [isDetecting, setIsDetecting] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const autoTriedRef = useRef(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "dob" && value) {
      const birth = new Date(value);
      const today = new Date();
      let calcAge = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) calcAge -= 1;
      updateData({
        dob: value,
        age: calcAge >= 14 && calcAge <= 99 ? String(calcAge) : data.age,
      });
      return;
    }
    updateData({ [name]: value });
  };

  const handleAddress = (e) => {
    updateData({
      currentAddress: { ...data.currentAddress, [e.target.name]: e.target.value },
    });
  };

  const applyPinnedCoords = async (lat, lng, cityHint = "", stateHint = "", addressHint = "") => {
    const rev = await reverseGeocodeCoords(lat, lng);
    const city = cityHint || rev.city || "";
    const state = stateHint || rev.state || "";
    const pincode = rev.pincode || data.currentAddress?.pincode || "";
    const street = rev.street || data.currentAddress?.street || "";
    updateData({
      currentAddress: {
        street,
        city,
        state,
        pincode,
      },
      location: {
        type: "Point",
        coordinates: [Number(lng), Number(lat)],
        address: addressHint || rev.address || `Pinned Location (${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)})`,
        city,
        state,
      },
    });
  };

  const detectLocation = async (silent = false) => {
    setIsDetecting(true);
    try {
      const detected = await detectCurrentSiteLocation({
        allowIpFallback: false,
        maximumAge: silent ? 30000 : 0,
        highAccuracyTimeout: 10000,
      });
      if (!detected || !Number.isFinite(detected.lat) || !Number.isFinite(detected.lng)) {
        if (!silent) {
          setShowMapPicker(true);
          toast.error("Unable to get device GPS fix. Please tap your exact location on the map below.");
        }
        return;
      }

      updateData({
        currentAddress: {
          street: detected.street || data.currentAddress?.street || "",
          city: detected.city || "",
          state: detected.state || "",
          pincode: detected.pincode || data.currentAddress?.pincode || "",
        },
        location: {
          type: "Point",
          coordinates: [detected.lng, detected.lat],
          address: detected.address || "Detected GPS Location",
          city: detected.city || "",
          state: detected.state || "",
        },
      });
      if (!silent) {
        toast.success(
          `Accurate GPS captured${detected.city ? ` (${detected.city})` : ""}!`
        );
      }
    } finally {
      setIsDetecting(false);
    }
  };

  // Auto-detect GPS once when entering registration if not already captured
  useEffect(() => {
    if (!autoTriedRef.current && (!data.location?.coordinates || data.location.coordinates[0] === 0)) {
      autoTriedRef.current = true;
      detectLocation(true);
    }
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Personal Details</h2>
          <p className="text-xs text-gray-500 mt-0.5">Choose a photo link or cartoon avatar, add age, and pin your exact location.</p>
        </div>
      </div>

      {/* Two-Method Profile Avatar: Image Link or Cartoon Avatar */}
      <AvatarPickerField
        value={data.photoUrl || ""}
        onChange={(nextUrl) => updateData({ photoUrl: nextUrl })}
        roleHint="worker"
        accent="orange"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input
          label="Full Name *"
          name="fullName"
          value={data.fullName}
          onChange={handleChange}
          placeholder="e.g. Rahul Kumar"
          required
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Age (Years) *"
            name="age"
            type="number"
            min="18"
            max="80"
            value={data.age || ""}
            onChange={handleChange}
            placeholder="e.g. 26"
            required
          />
          <div className="space-y-1">
            <label className="block text-sm font-medium text-gray-700 ml-1">Gender</label>
            <select
              name="gender"
              value={data.gender}
              onChange={handleChange}
              className="w-full h-[46px] px-3 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 text-sm outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200"
            >
              <option value="">Select</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>
      </div>

      <Input
        label="Date of Birth (Optional — auto-calculates age)"
        name="dob"
        type="date"
        value={data.dob}
        onChange={handleChange}
      />

      <div className="space-y-1">
        <label className="block text-sm font-medium text-gray-700 ml-1">Short Bio & Work Summary</label>
        <textarea
          name="bio"
          value={data.bio}
          onChange={handleChange}
          placeholder="Describe your work experience, tools, and reliability..."
          rows={3}
          className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200 resize-none"
        />
      </div>

      <div className="pt-4 border-t border-gray-100 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-gray-900">Current Location & Address</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMapPicker((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl border border-blue-200 transition-all duration-200"
            >
              <MapPin size={14} />
              {showMapPicker ? "Hide Map" : "Pin on Map"}
            </button>
            <button
              type="button"
              onClick={() => detectLocation(false)}
              disabled={isDetecting}
              className="flex items-center gap-1.5 text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 px-3 py-1.5 rounded-xl border border-orange-200 transition-all duration-200"
            >
              {isDetecting ? (
                <div className="w-3.5 h-3.5 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Navigation size={14} />
              )}
              {isDetecting ? "Detecting GPS..." : "Refresh GPS Location"}
            </button>
          </div>
        </div>

        {showMapPicker && (
          <div className="space-y-2">
            <LocationPickerMap
              lat={data.location?.coordinates?.[1]}
              lng={data.location?.coordinates?.[0]}
              onSelect={(newLat, newLng) => applyPinnedCoords(newLat, newLng)}
              height="210px"
            />
            <p className="text-[11px] text-gray-500">
              Tap or drag the orange pin to your exact location so nearby employers see you accurately.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Street / Area"
            name="street"
            value={data.currentAddress.street}
            onChange={handleAddress}
            placeholder="e.g. Indiranagar 100ft Road"
          />
          <Input
            label="City"
            name="city"
            value={data.currentAddress.city}
            onChange={handleAddress}
            placeholder="e.g. Bengaluru"
          />
          <Input
            label="State"
            name="state"
            value={data.currentAddress.state}
            onChange={handleAddress}
            placeholder="e.g. Karnataka"
          />
          <Input
            label="Pincode"
            name="pincode"
            value={data.currentAddress.pincode}
            onChange={handleAddress}
            placeholder="e.g. 560038"
          />
        </div>

        {data.location?.coordinates?.[0] !== 0 && (
          <div className="p-3 bg-emerald-50 rounded-2xl text-xs text-emerald-700 flex items-center gap-1.5 border border-emerald-200">
            <MapPin size={14} className="text-emerald-600 shrink-0" />
            <span>
              Live GPS Location Ready: {data.currentAddress.city ? `${data.currentAddress.city}, ` : ""}
              [{Number(data.location.coordinates[1]).toFixed(4)}, {Number(data.location.coordinates[0]).toFixed(4)}]
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
