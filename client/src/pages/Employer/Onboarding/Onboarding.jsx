import { useState } from "react";
import { useNavigate } from "react-router";
import { useDispatch, useSelector } from "react-redux";
import { Building2, ChevronRight } from "lucide-react";
import { toast, Toaster } from "sonner";
import Input from "../../../components/common/Input.jsx";
import Button from "../../../components/common/Button.jsx";
import { AvatarPickerField } from "../../../components/common/AvatarPicker.jsx";
import api from "../../../api/axios.js";
import { selectCurrentUser, updateUser } from "../../../redux/slices/authSlice.js";

export default function EmployerOnboarding() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    companyName: "",
    contactPerson: "",
    phone: user?.phone || "",
    photoUrl: "",
    email: "",
    companyType: "",
    industry: "",
    address: { street: "", city: "", state: "", pincode: "" },
    gstNumber: "",
    panNumber: "",
  });

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleAddress = (e) => {
    setFormData((prev) => ({
      ...prev,
      address: { ...prev.address, [e.target.name]: e.target.value },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const phoneDigits = String(formData.phone || "").replace(/\D/g, "");
    if (phoneDigits.length < 10) {
      toast.error("Please enter a valid 10-digit mobile number");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await api.put("/employer/profile", formData);
      const savedProfile = res.data?.data?.profile;
      const savedUser = res.data?.data?.user;
      if (savedProfile && (user?._id || user?.id)) {
        try {
          sessionStorage.setItem(`nexduty_ep_cache_${user._id || user.id}`, JSON.stringify(savedProfile));
        } catch {}
      }
      dispatch(
        updateUser(
          savedUser || {
            isProfileComplete: true,
            phone: formData.phone,
            fullName: formData.contactPerson || formData.companyName,
          }
        )
      );
      toast.success("Registration complete! Ready to hire verified workers.");
      navigate("/employer/dashboard");
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to submit profile");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50 py-12 px-4 sm:px-6 lg:px-8">
      <Toaster richColors position="top-center" />
      
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-10">
          <div className="inline-flex p-4 rounded-3xl bg-blue-500 shadow-xl shadow-blue-500/30 mb-4">
            <Building2 size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-black text-gray-900 mb-2">Company Details</h1>
          <p className="text-gray-500">Tell us about your business to start hiring.</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl shadow-gray-200/50 p-6 md:p-10 border border-white">
          <div className="space-y-8">
            {/* Basic Info */}
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-4">Basic Information</h2>
              <div className="mb-5">
                <AvatarPickerField
                  value={formData.photoUrl || ""}
                  onChange={(nextUrl) => setFormData((prev) => ({ ...prev, photoUrl: nextUrl }))}
                  roleHint="employer"
                  accent="blue"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Company / Individual Name"
                  name="companyName"
                  value={formData.companyName}
                  onChange={handleChange}
                  placeholder="e.g. Acme Corp"
                  required
                />
                <Input
                  label="Contact Person"
                  name="contactPerson"
                  value={formData.contactPerson}
                  onChange={handleChange}
                  placeholder="e.g. John Doe"
                  required
                />
                <Input
                  label="Mobile Number *"
                  name="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="e.g. +91 9876543210"
                  required
                />
                <Input
                  label="Business Email (Optional)"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="e.g. hr@company.com"
                />
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-gray-700 ml-1">Company Type</label>
                  <select
                    name="companyType"
                    value={formData.companyType}
                    onChange={handleChange}
                    className="w-full h-[46px] px-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all duration-200"
                  >
                    <option value="">Select Type</option>
                    <option value="individual">Individual / Homeowner</option>
                    <option value="proprietorship">Proprietorship</option>
                    <option value="partnership">Partnership</option>
                    <option value="pvt_ltd">Private Limited</option>
                  </select>
                </div>
                <Input
                  label="Industry"
                  name="industry"
                  value={formData.industry}
                  onChange={handleChange}
                  placeholder="e.g. Construction"
                />
              </div>
            </div>

            {/* Address */}
            <div className="pt-6 border-t border-gray-100">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Business Address</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <Input
                    label="Street Address"
                    name="street"
                    value={formData.address.street}
                    onChange={handleAddress}
                    placeholder="e.g. 123 Main St"
                  />
                </div>
                <Input
                  label="City"
                  name="city"
                  value={formData.address.city}
                  onChange={handleAddress}
                  placeholder="e.g. Mumbai"
                />
                <Input
                  label="Pincode"
                  name="pincode"
                  value={formData.address.pincode}
                  onChange={handleAddress}
                  placeholder="e.g. 400001"
                />
              </div>
            </div>

            {/* Legal */}
            <div className="pt-6 border-t border-gray-100">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Legal Details (Optional)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="GST Number"
                  name="gstNumber"
                  value={formData.gstNumber}
                  onChange={handleChange}
                  placeholder="e.g. 22AAAAA0000A1Z5"
                />
                <Input
                  label="PAN Number"
                  name="panNumber"
                  value={formData.panNumber}
                  onChange={handleChange}
                  placeholder="e.g. ABCDE1234F"
                />
              </div>
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={isSubmitting}
              className="bg-blue-600 hover:bg-blue-700 shadow-xl shadow-blue-500/30"
            >
              Complete Setup <ChevronRight size={18} />
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
