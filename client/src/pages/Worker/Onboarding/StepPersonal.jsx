import { useState, useEffect, useRef } from "react";
import { MapPin, Navigation, Camera, User } from "lucide-react";
import { toast } from "sonner";
import Input from "../../../components/common/Input.jsx";
import { resolveProfileImageUrl } from "../../../utils/imageUrl.js";

export default function StepPersonal({ data, updateData }) {
  const [isDetecting, setIsDetecting] = useState(false);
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

  const detectLocation = (silent = false) => {
    if (!navigator.geolocation) {
      if (!silent) toast.error("Geolocation is not supported by your browser");
      return;
    }
    setIsDetecting(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          const geo = await res.json();
          const addressObj = geo.address || {};

          const city = addressObj.city || addressObj.town || addressObj.village || addressObj.suburb || "";
          const state = addressObj.state || "";
          const pincode = addressObj.postcode || "";
          const street = addressObj.road || addressObj.suburb || "";

          updateData({
            currentAddress: {
              street,
              city,
              state,
              pincode,
            },
            location: {
              type: "Point",
              coordinates: [longitude, latitude],
              address: geo.display_name || "Detected GPS Location",
              city,
              state,
            },
          });
          if (!silent) toast.success("Location detected & address pre-filled!");
        } catch (err) {
          console.error(err);
          updateData({
            location: {
              type: "Point",
              coordinates: [longitude, latitude],
              address: "GPS Coordinates Captured",
              city: "",
              state: "",
            },
          });
          if (!silent) toast.success("GPS Coordinates captured! (Please fill address details manually)");
        } finally {
          setIsDetecting(false);
        }
      },
      (error) => {
        console.error(error);
        if (!silent) toast.error("Unable to access GPS location. Please enter manually.");
        setIsDetecting(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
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
          <p className="text-xs text-gray-500 mt-0.5">Add your photo link, age, and address so nearby employers can verify and find you.</p>
        </div>
      </div>

      {/* Profile Picture URL + Live Preview */}
      <div className="p-4 bg-orange-50/60 border border-orange-100 rounded-2xl flex flex-col sm:flex-row items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-white border border-orange-200 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
          {resolveProfileImageUrl(data.photoUrl) ? (
            <img
              src={resolveProfileImageUrl(data.photoUrl)}
              alt="Profile preview"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => { e.currentTarget.style.display = "none"; }}
            />
          ) : (
            <User className="w-7 h-7 text-orange-400" />
          )}
        </div>
        <div className="flex-1 w-full">
          <Input
            label="Profile Photo Link (Unsplash / Google Drive / Direct URL)"
            name="photoUrl"
            value={data.photoUrl || ""}
            onChange={handleChange}
            icon={<Camera size={16} />}
            placeholder="https://images.unsplash.com/... or Google Drive share link (optional)"
          />
        </div>
      </div>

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
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">Current Location & Address</h3>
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
