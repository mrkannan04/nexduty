import { useState } from "react";
import { useNavigate } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  PhoneCall,
  ChevronRight,
  Shield,
  CheckCircle2,
  HardHat,
  Building2,
} from "lucide-react";
import { sendOtp } from "../../api/auth.js";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Toaster, toast } from "sonner";

const schema = z.object({
  phone: z
    .string()
    .min(10, "Enter a valid 10-digit phone number")
    .max(10, "Enter a valid 10-digit phone number")
    .regex(/^[6-9]\d{9}$/, "Enter a valid Indian mobile number (starts with 6-9)"),
});

const COUNTRY_CODE = "+91";

export default function PhoneLogin() {
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState(null); // null | "ready2work" | "give2work"
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { phone: "" },
  });

  const onSubmit = async ({ phone }) => {
    if (!selectedRole) {
      toast.error("Please select Worker or Employer first!");
      return;
    }

    setIsLoading(true);
    const fullPhone = `${COUNTRY_CODE}${phone}`;
    try {
      const response = await sendOtp(fullPhone, selectedRole);
      const data = response.data?.data || {};
      const devOtp = data.devOtp || "123456";
      const isExistingUser = Boolean(data.isExistingUser);

      toast.success(
        isExistingUser
          ? `Registered number detected! Enter OTP (${devOtp}) to log in.`
          : `New number! Enter OTP (${devOtp}) to register your details.`,
        { duration: 5000 }
      );

      navigate("/auth/otp", {
        state: {
          phone: fullPhone,
          devOtp,
          intendedRole: selectedRole,
          isExistingUser,
        },
      });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50/70 via-[#F7F8FA] to-slate-100/70 flex items-center justify-center p-4 relative overflow-hidden font-sans">
      <Toaster richColors position="top-center" />

      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-orange-200/35 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-amber-100/40 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md relative z-10"
      >
        {/* Brand Logo Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-lg shadow-orange-500/20 mb-3">
            <span className="text-2xl font-black text-white">N</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">NexDuty</h1>
          <p className="mt-1 text-slate-500 text-xs font-medium">
            Hire Verified Workers in 60 Seconds
          </p>
        </div>

        {/* Crisp Light Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-7 shadow-xl shadow-slate-200/60"
        >
          {/* STEP 1: Choose Employer or Worker FIRST */}
          <div className="mb-5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Step 1 · Choose Account Type
              </span>
              {selectedRole && (
                <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 size={12} /> Selected
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Worker Choice */}
              <button
                type="button"
                onClick={() => setSelectedRole("ready2work")}
                className={`relative p-3.5 rounded-2xl border-2 text-left transition-all ${
                  selectedRole === "ready2work"
                    ? "bg-orange-50/70 border-orange-500 shadow-sm"
                    : "bg-slate-50/70 border-slate-200/80 hover:border-orange-300 hover:bg-white"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${
                    selectedRole === "ready2work"
                      ? "bg-orange-500 text-white"
                      : "bg-white border border-slate-200 text-slate-500"
                  }`}
                >
                  <HardHat size={18} />
                </div>
                <div className="text-sm font-extrabold text-slate-900">Worker</div>
                <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                  Find jobs & earn daily
                </div>
              </button>

              {/* Employer Choice */}
              <button
                type="button"
                onClick={() => setSelectedRole("give2work")}
                className={`relative p-3.5 rounded-2xl border-2 text-left transition-all ${
                  selectedRole === "give2work"
                    ? "bg-blue-50/70 border-blue-500 shadow-sm"
                    : "bg-slate-50/70 border-slate-200/80 hover:border-blue-300 hover:bg-white"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${
                    selectedRole === "give2work"
                      ? "bg-blue-600 text-white"
                      : "bg-white border border-slate-200 text-slate-500"
                  }`}
                >
                  <Building2 size={18} />
                </div>
                <div className="text-sm font-extrabold text-slate-900">Employer</div>
                <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                  Hire skilled workers fast
                </div>
              </button>
            </div>
          </div>

          {/* STEP 2: Unlocked ONLY after choosing Role */}
          <AnimatePresence mode="wait">
            {!selectedRole ? (
              <motion.div
                key="prompt-role"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center mb-4"
              >
                <p className="text-xs text-slate-500 font-medium">
                  Select <span className="text-orange-600 font-bold">Worker</span> or{" "}
                  <span className="text-blue-600 font-bold">Employer</span> above to enter your
                  mobile number.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="phone-form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-3.5 mb-2"
              >
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Step 2 · Mobile Number
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Already registered numbers log in directly; new numbers register details after OTP.
                  </p>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
                  <div className="flex gap-2.5">
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-3 font-bold text-slate-700 text-xs shrink-0 font-mono">
                      🇮🇳 +91
                    </div>
                    <div className="flex-1 relative">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                        <PhoneCall size={15} />
                      </div>
                      <input
                        type="tel"
                        maxLength={10}
                        placeholder="Enter 10-digit mobile number"
                        {...register("phone")}
                        className={`w-full pl-9 pr-3.5 py-3 bg-slate-50 border rounded-2xl text-slate-900 placeholder-slate-400 outline-none text-sm font-mono transition-all focus:bg-white ${
                          errors.phone
                            ? "border-rose-400 focus:ring-2 focus:ring-rose-500/15"
                            : "border-slate-200 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                        }`}
                      />
                    </div>
                  </div>

                  {errors.phone && (
                    <p className="text-rose-600 text-xs font-medium">{errors.phone.message}</p>
                  )}

                  <button
                    type="submit"
                    disabled={isLoading}
                    className={`w-full py-3.5 text-white rounded-2xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50 ${
                      selectedRole === "ready2work"
                        ? "bg-orange-500 hover:bg-orange-600 shadow-orange-500/20"
                        : "bg-blue-600 hover:bg-blue-700 shadow-blue-600/20"
                    }`}
                  >
                    {isLoading ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>
                          Continue as {selectedRole === "ready2work" ? "Worker" : "Employer"}
                        </span>
                        <ChevronRight size={16} />
                      </>
                    )}
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center justify-between pt-4 mt-5 border-t border-slate-100 text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <Shield size={12} className="text-emerald-600" /> Safe & Verified
            </span>
            <button
              type="button"
              onClick={() => navigate("/admin/login")}
              className="text-blue-600 hover:text-blue-700 font-bold transition-colors"
            >
              Admin Portal →
            </button>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
