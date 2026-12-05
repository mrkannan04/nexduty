import { useState } from "react";
import { useNavigate } from "react-router";
import { motion } from "framer-motion";
import { Briefcase, HardHat, ChevronRight, Sparkles } from "lucide-react";
import { useDispatch } from "react-redux";
import { setCredentials, updateUser } from "../../redux/slices/authSlice.js";
import { setRole as setRoleApi } from "../../api/auth.js";
import api from "../../api/axios.js";
import { Toaster, toast } from "sonner";
import Button from "../../components/common/Button.jsx";

const ROLES = [
  {
    id: "ready2work",
    icon: HardHat,
    title: "I'm Looking for Work",
    subtitle: "Ready2Work",
    description:
      "Find jobs nearby, earn badges, track your income and grow your career.",
    color: "from-orange-400 to-orange-600",
    shadow: "shadow-orange-500/30",
    bg: "bg-orange-50",
    border: "border-orange-300",
    perks: ["Find work in your area", "Earn & grow", "Get verified fast"],
  },
  {
    id: "give2work",
    icon: Briefcase,
    title: "I Want to Hire",
    subtitle: "Give2Work",
    description:
      "Search verified workers by skill, location & rating. Hire in under 60 seconds.",
    color: "from-blue-500 to-indigo-600",
    shadow: "shadow-blue-500/30",
    bg: "bg-blue-50",
    border: "border-blue-300",
    perks: ["Hire verified workers", "AI-powered matching", "Pay securely"],
  },
];

export default function RoleSelect() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [selected, setSelected] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleContinue = async () => {
    if (!selected) {
      toast.error("Please select your role to continue");
      return;
    }
    setIsLoading(true);
    try {
      const response = await setRoleApi(selected);
      const { user } = response.data.data;
      dispatch(updateUser(user));

      if (selected === "ready2work") {
        try {
          const profileRes = await api.get("/worker/profile");
          const prof = profileRes.data.data.profile;
          if (prof.fullName && prof.primarySkill) {
            navigate("/worker/dashboard");
          } else {
            navigate("/worker/onboarding");
          }
        } catch {
          navigate("/worker/onboarding");
        }
      } else {
        try {
          const profileRes = await api.get("/employer/profile");
          const prof = profileRes.data.data.profile;
          if (prof.companyName || prof.fullName) {
            navigate("/employer/dashboard");
          } else {
            navigate("/employer/onboarding");
          }
        } catch {
          navigate("/employer/onboarding");
        }
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to save your role. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800 flex items-center justify-center p-4">
      <Toaster richColors position="top-center" />

      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-2xl relative z-10"
      >
        {/* Header */}
        <div className="text-center mb-10">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring" }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-orange-500/20 border border-orange-500/30 mb-6"
          >
            <Sparkles size={14} className="text-orange-400" />
            <span className="text-sm text-orange-400 font-medium">One last step!</span>
          </motion.div>
          <h1 className="text-4xl font-black text-white mb-3">
            How will you use <span className="text-orange-400">NexDuty</span>?
          </h1>
          <p className="text-gray-400 text-lg">
            Choose your role — you can always switch later
          </p>
        </div>

        {/* Role cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
          {ROLES.map((role, i) => {
            const Icon = role.icon;
            const isSelected = selected === role.id;
            return (
              <motion.button
                key={role.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 * i }}
                whileHover={{ scale: 1.02, y: -4 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setSelected(role.id)}
                className={`
                  relative text-left p-6 rounded-3xl border-2 transition-all duration-300 cursor-pointer
                  ${isSelected
                    ? `bg-white/10 backdrop-blur-sm ${role.border} shadow-2xl ${role.shadow}`
                    : "bg-white/5 border-white/10 hover:border-white/20"}
                `}
              >
                {/* Gradient icon */}
                <div className={`inline-flex p-4 rounded-2xl bg-gradient-to-br ${role.color} shadow-lg ${role.shadow} mb-4`}>
                  <Icon size={28} className="text-white" />
                </div>

                <div className="mb-1">
                  <span className={`text-xs font-bold uppercase tracking-widest bg-gradient-to-r ${role.color} bg-clip-text text-transparent`}>
                    {role.subtitle}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-white mb-2">{role.title}</h3>
                <p className="text-gray-400 text-sm mb-4">{role.description}</p>

                <ul className="space-y-1.5">
                  {role.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-2 text-sm text-gray-300">
                      <span className={`w-1.5 h-1.5 rounded-full bg-gradient-to-br ${role.color}`} />
                      {perk}
                    </li>
                  ))}
                </ul>

                {isSelected && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className={`absolute top-4 right-4 w-7 h-7 rounded-full bg-gradient-to-br ${role.color} flex items-center justify-center`}
                  >
                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </motion.div>
                )}
              </motion.button>
            );
          })}
        </div>

        <Button
          fullWidth
          size="xl"
          isLoading={isLoading}
          disabled={!selected}
          onClick={handleContinue}
          className="shadow-2xl shadow-orange-500/30"
        >
          Continue to Setup <ChevronRight size={22} />
        </Button>
      </motion.div>
    </div>
  );
}
