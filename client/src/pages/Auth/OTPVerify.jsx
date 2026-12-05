import { useState, useRef, useEffect } from "react";
import { useNavigate, useLocation } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, RefreshCw, ChevronRight, Zap, ArrowLeft, CheckCircle2 } from "lucide-react";
import { useDispatch } from "react-redux";
import { setCredentials } from "../../redux/slices/authSlice.js";
import { verifyOtp, sendOtp } from "../../api/auth.js";
import api from "../../api/axios.js";
import { Toaster, toast } from "sonner";

const OTP_LENGTH = 6;

export default function OTPVerify() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const phone = location.state?.phone || "";
  const devOtp = location.state?.devOtp || "";
  const intendedRole = location.state?.intendedRole || "ready2work";
  const isExistingUser = Boolean(location.state?.isExistingUser);

  const [otp, setOtp] = useState(
    String(devOtp).length === 6 ? String(devOtp).split("") : ["", "", "", "", "", ""]
  );
  const [isLoading, setIsLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(30);
  const inputRefs = useRef([]);

  useEffect(() => {
    if (!phone) {
      navigate("/auth/login");
      return;
    }
    inputRefs.current[0]?.focus();
    const interval = setInterval(() => {
      setResendTimer((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [phone, navigate]);

  const handleChange = (value, index) => {
    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);
    if (value && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const paste = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    const newOtp = [...otp];
    paste.split("").forEach((char, i) => { newOtp[i] = char; });
    setOtp(newOtp);
    inputRefs.current[Math.min(paste.length, OTP_LENGTH - 1)]?.focus();
  };

  const handleResend = async () => {
    if (resendTimer > 0) return;
    try {
      const res = await sendOtp(phone, intendedRole);
      const code = res.data?.data?.devOtp;
      toast.success(code ? `OTP resent: ${code}` : "OTP resent!");
      setResendTimer(30);
    } catch (err) {
      toast.error("Failed to resend code");
    }
  };

  const handleVerify = async () => {
    const otpStr = otp.join("");
    if (otpStr.length < OTP_LENGTH) {
      toast.error("Please enter all 6 digits");
      return;
    }
    setIsLoading(true);

    try {
      const response = await verifyOtp(phone, otpStr, intendedRole);
      const resData = response.data?.data || {};
      const user = resData.user;
      const accessToken = resData.accessToken;
      const refreshToken = resData.refreshToken;
      const needsOnboarding = Boolean(resData.needsOnboarding);

      if (!user) {
        throw new Error("No user returned");
      }

      dispatch(setCredentials({ user, accessToken, refreshToken }));

      if (user.isBanned) {
        toast.error("Your account is suspended. Opening Help Center.");
        navigate("/account-suspended");
        return;
      }

      const activeRole = intendedRole || user.activeRole || user.role || "ready2work";

      if (needsOnboarding) {
        toast.success("Number verified! Please enter your registration details.");
        if (activeRole === "give2work") {
          navigate("/employer/onboarding");
        } else {
          navigate("/worker/onboarding");
        }
        return;
      }

      toast.success("Welcome back! Signed in successfully.");
      if (activeRole === "ready2work") {
        navigate("/worker/dashboard");
      } else if (activeRole === "give2work") {
        navigate("/employer/dashboard");
      } else if (activeRole === "admin") {
        navigate("/admin/dashboard");
      } else {
        navigate("/auth/role-select");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid verification code.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50/70 via-[#F7F8FA] to-slate-100/70 flex items-center justify-center p-4 relative overflow-hidden font-sans">
      <Toaster richColors position="top-center" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-sm mb-3">
            <ShieldCheck size={28} className="text-emerald-600" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Verify Mobile OTP</h1>
          <p className="mt-1 text-slate-500 text-xs">
            Enter 6-digit code sent to <span className="font-bold text-slate-800 font-mono">{phone}</span>
          </p>
          <div className="mt-2.5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-600 shadow-xs">
            <span className={intendedRole === "give2work" ? "text-blue-600" : "text-orange-600"}>
              {intendedRole === "give2work" ? "Employer" : "Worker"}
            </span>
            <span>·</span>
            <span className={isExistingUser ? "text-blue-600" : "text-emerald-600"}>
              {isExistingUser ? "Already Registered (Login)" : "New Registration"}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-3xl p-7 shadow-xl shadow-slate-200/60">
          <div className="flex gap-2 justify-center mb-6" onPaste={handlePaste}>
            {otp.map((digit, i) => (
              <input
                key={i}
                ref={(el) => (inputRefs.current[i] = el)}
                type="tel"
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(e.target.value, i)}
                onKeyDown={(e) => handleKeyDown(e, i)}
                className={`w-12 h-14 text-center text-2xl font-black rounded-2xl border-2 outline-none transition-all duration-200 font-mono ${
                  digit
                    ? "border-orange-500 bg-orange-50/40 text-slate-900 shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-900 focus:border-orange-500 focus:bg-white"
                }`}
              />
            ))}
          </div>

          <button
            onClick={handleVerify}
            disabled={isLoading}
            className={`w-full py-3.5 text-white rounded-2xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50 ${
              intendedRole === "give2work"
                ? "bg-blue-600 hover:bg-blue-700 shadow-blue-600/20"
                : "bg-orange-500 hover:bg-orange-600 shadow-orange-500/20"
            }`}
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Verify & Continue</span>
                <ChevronRight size={16} />
              </>
            )}
          </button>

          <div className="text-center mt-5 text-xs text-slate-500">
            Didn't receive the code?{" "}
            <button
              onClick={handleResend}
              disabled={resendTimer > 0}
              className={`font-bold transition-colors ${
                resendTimer > 0
                  ? "text-slate-400 cursor-not-allowed"
                  : "text-orange-600 hover:text-orange-700 cursor-pointer"
              }`}
            >
              {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend Code"}
            </button>
          </div>
        </div>

        <button
          onClick={() => navigate("/auth/login")}
          className="flex items-center justify-center gap-1.5 text-slate-500 hover:text-slate-800 text-xs font-medium mt-5 mx-auto transition-colors"
        >
          <ArrowLeft size={13} />
          <span>Change mobile number</span>
        </button>
      </motion.div>
    </div>
  );
}
