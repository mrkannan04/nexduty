import { useState } from "react";
import { useNavigate } from "react-router";
import { useDispatch } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronRight, ChevronLeft } from "lucide-react";
import { toast, Toaster } from "sonner";
import StepPersonal from "./StepPersonal.jsx";
import StepSkills from "./StepSkills.jsx";
import StepRates from "./StepRates.jsx";
import StepKYC from "./StepKYC.jsx";
import Button from "../../../components/common/Button.jsx";
import api from "../../../api/axios.js";
import { updateUser } from "../../../redux/slices/authSlice.js";

const STEPS = [
  { id: 1, title: "Personal Info" },
  { id: 2, title: "Skills" },
  { id: 3, title: "Rates" },
  { id: 4, title: "KYC Upload" },
];

export default function WorkerOnboarding() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    age: "",
    photoUrl: "",
    gender: "",
    dob: "",
    bio: "",
    currentAddress: { street: "", city: "", state: "", pincode: "" },
    permanentAddress: { street: "", city: "", state: "", pincode: "" },
    primarySkill: "",
    secondarySkill: [],
    workTypes: ["On-Demand / Instant"],
    languages: [],
    experienceYears: 0,
    hourlyRate: 0,
    dailyRate: 0,
    documents: [], // files
    docType: "aadhaar",
    documentNumber: "",
    location: { type: "Point", coordinates: [0, 0], address: "", city: "", state: "" },
  });

  const updateFormData = (newData) => {
    setFormData((prev) => ({ ...prev, ...newData }));
  };

  const handleNext = async () => {
    if (currentStep === 1) {
      if (!formData.fullName.trim()) {
        toast.error("Please enter your full name");
        return;
      }
      if (!formData.age && !formData.dob) {
        toast.error("Please enter your age or date of birth");
        return;
      }
    }
    if (currentStep === 2) {
      if (!formData.primarySkill.trim()) {
        toast.error("Please select your primary skill");
        return;
      }
    }
    if (currentStep === 3) {
      if (!(Number(formData.dailyRate) > 0 || Number(formData.hourlyRate) > 0)) {
        toast.error("Please set at least an hourly or daily rate");
        return;
      }
    }

    if (currentStep === 4) {
      await submitOnboarding();
    } else {
      setCurrentStep((p) => Math.min(p + 1, 4));
    }
  };

  const handleBack = () => {
    setCurrentStep((p) => Math.max(p - 1, 1));
  };

  const submitOnboarding = async () => {
    setIsSubmitting(true);
    try {
      // 1. Update Profile with full worker registration fields
      await api.put("/worker/profile", {
        fullName: formData.fullName.trim(),
        age: formData.age ? Number(formData.age) : undefined,
        photoUrl: formData.photoUrl?.trim() || undefined,
        gender: formData.gender,
        dob: formData.dob || undefined,
        bio: formData.bio,
        currentAddress: formData.currentAddress,
        permanentAddress: formData.permanentAddress,
        primarySkill: formData.primarySkill.trim(),
        secondarySkill: formData.secondarySkill,
        workType: formData.workTypes,
        languages: formData.languages,
        experienceYears: Number(formData.experienceYears) || 0,
        hourlyRate: Number(formData.hourlyRate) || 0,
        dailyRate: Number(formData.dailyRate) || 0,
        location: formData.location,
      });

      const [lng, lat] = formData.location?.coordinates || [0, 0];
      if (lat && lng) {
        await api.put("/worker/location", {
          lat,
          lng,
          address: formData.location.address,
          city: formData.currentAddress.city || formData.location.city,
          state: formData.currentAddress.state || formData.location.state,
        }).catch(() => {});
      }

      // 2. Upload KYC if files & docNumber exist
      if (formData.documents.length > 0 && formData.documentNumber) {
        const formDataPayload = new FormData();
        formDataPayload.append("docType", formData.docType);
        formDataPayload.append("documentNumber", formData.documentNumber);
        formData.documents.forEach((file) => {
          formDataPayload.append("documents", file);
        });

        await api.post("/worker/kyc", formDataPayload, {
          headers: { "Content-Type": "multipart/form-data" },
        }).catch(() => { });
      }

      dispatch(updateUser({ isProfileComplete: true, fullName: formData.fullName.trim() }));
      toast.success("Registration complete! Welcome to NexDuty.");
      navigate("/worker/dashboard");
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to submit profile");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-amber-50 py-12 px-4 sm:px-6 lg:px-8">
      <Toaster richColors position="top-center" />

      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-3xl font-black text-gray-900 mb-2">Complete Your Profile</h1>
          <p className="text-gray-500">Let's get you set up to start earning.</p>
        </div>

        {/* Progress Bar */}
        <div className="mb-8">
          <div className="flex items-center justify-between relative">
            <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-gray-200 rounded-full z-0"></div>
            <div
              className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-orange-500 rounded-full z-0 transition-all duration-500"
              style={{ width: `${((currentStep - 1) / 3) * 100}%` }}
            ></div>

            {STEPS.map((step) => (
              <div key={step.id} className="relative z-10 flex flex-col items-center gap-2">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all duration-300
                    ${currentStep > step.id
                      ? "bg-green-500 text-white shadow-lg shadow-green-500/30"
                      : currentStep === step.id
                        ? "bg-orange-500 text-white shadow-lg shadow-orange-500/30 ring-4 ring-orange-500/20"
                        : "bg-white text-gray-400 border-2 border-gray-200"
                    }
                  `}
                >
                  {currentStep > step.id ? <Check size={18} /> : step.id}
                </div>
                <span className={`text-xs font-semibold ${currentStep >= step.id ? "text-gray-900" : "text-gray-400"}`}>
                  {step.title}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Form Content */}
        <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl shadow-gray-200/50 p-6 md:p-10 border border-white mb-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              {currentStep === 1 && <StepPersonal data={formData} updateData={updateFormData} />}
              {currentStep === 2 && <StepSkills data={formData} updateData={updateFormData} />}
              {currentStep === 3 && <StepRates data={formData} updateData={updateFormData} />}
              {currentStep === 4 && <StepKYC data={formData} updateData={updateFormData} />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            onClick={handleBack}
            disabled={currentStep === 1 || isSubmitting}
            className={currentStep === 1 ? "invisible" : ""}
          >
            <ChevronLeft size={18} /> Back
          </Button>

          <Button
            onClick={handleNext}
            isLoading={isSubmitting}
            className="shadow-xl shadow-orange-500/30"
          >
            {currentStep === 4 ? "Complete Profile" : "Continue"}
            {currentStep < 4 && <ChevronRight size={18} />}
          </Button>
        </div>
      </div>
    </div>
  );
}
