import { useState, useRef, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import { motion } from "framer-motion";
import {
  ShieldAlert,
  LifeBuoy,
  LogOut,
  Send,
  Phone,
  Mail,
  MessageSquare,
  Sparkles,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";
import { selectCurrentUser, logoutUser } from "../../redux/slices/authSlice.js";
import { logout as logoutApi, submitBanAppeal } from "../../api/auth.js";
import { askAiSupport } from "../../api/chat.js";
import Button from "../../components/common/Button.jsx";

const ADMIN_SUPPORT_PHONE = "+919999999999";
const ADMIN_SUPPORT_EMAIL = "admin@nexduty.com";

export default function BannedAccount() {
  const user = useSelector(selectCurrentUser);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [showHelpCenter, setShowHelpCenter] = useState(false);
  const [helpTab, setHelpTab] = useState("appeal"); // "appeal" | "contact" | "ai"

  // Appeal state
  const [appealSubject, setAppealSubject] = useState("Account Suspension Appeal");
  const [appealMessage, setAppealMessage] = useState("");
  const [isSubmittingAppeal, setIsSubmittingAppeal] = useState(false);
  const [appealSubmitted, setAppealSubmitted] = useState(false);

  // AI support state
  const [aiMessages, setAiMessages] = useState([
    {
      id: "ai_init",
      sender: "ai",
      text: `Hi, I'm NexDuty AI Support. Your account (${user?.phone || "Registered User"}) is currently suspended for: "${
        user?.banReason || "Policy violation"
      }". Ask me how to submit an appeal, contact the administrator directly, or clarify why this happened.`,
    },
  ]);
  const [aiInput, setAiInput] = useState("");
  const [isAiLoading, setIsAiLoading] = useState(false);
  const aiBottomRef = useRef(null);

  useEffect(() => {
    if (helpTab === "ai") {
      aiBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [aiMessages, helpTab]);

  const handleLogout = async () => {
    try {
      await logoutApi();
    } catch {}
    dispatch(logoutUser());
    navigate("/auth/login");
  };

  const handleAppealSubmit = async (e) => {
    e.preventDefault();
    if (!appealMessage.trim()) {
      toast.error("Please explain your reason for requesting an unban");
      return;
    }
    setIsSubmittingAppeal(true);
    try {
      await submitBanAppeal({
        subject: appealSubject.trim(),
        message: appealMessage.trim(),
        contactPhone: user?.phone || "",
      });
      setAppealSubmitted(true);
      toast.success("Appeal sent directly to Admin Moderation Team!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to submit appeal");
    } finally {
      setIsSubmittingAppeal(false);
    }
  };

  const sendAiQuestion = async (textOverride) => {
    const query = String(textOverride ?? aiInput).trim();
    if (!query || isAiLoading) return;
    setAiInput("");
    setAiMessages((prev) => [...prev, { id: `u_${Date.now()}`, sender: "user", text: query }]);
    setIsAiLoading(true);

    try {
      const res = await askAiSupport({
        message: `My account is suspended/banned (reason: ${user?.banReason || "policy"}). ${query}`,
        role: user?.activeRole || user?.role,
      });
      const reply =
        res.data?.data?.reply ||
        "You can submit a formal ban appeal in the Appeal tab, or contact the NexDuty Admin directly at admin@nexduty.com / +919999999999.";
      setAiMessages((prev) => [...prev, { id: `a_${Date.now()}`, sender: "ai", text: reply }]);
    } catch {
      setAiMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: "ai",
          text: `Your ban reason recorded by Admin is: "${
            user?.banReason || "Policy violation"
          }". To restore access: 1) Open the Appeal tab and explain your case so Admin can review & unban you, or 2) Reach Admin directly via ${ADMIN_SUPPORT_EMAIL} / ${ADMIN_SUPPORT_PHONE}.`,
        },
      ]);
    } finally {
      setIsAiLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-rose-50/70 via-[#F7F8FA] to-slate-100/70 flex flex-col items-center justify-center p-4 font-sans">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-xl space-y-5"
      >
        {/* Ban Reason Banner */}
        <div className="bg-white border-2 border-rose-200 rounded-3xl p-6 sm:p-7 shadow-lg shadow-rose-100/60">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <ShieldAlert size={26} />
            </div>
            <div className="flex-1">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-rose-100 text-rose-700 mb-2">
                Account Suspended
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900">
                Your NexDuty account is currently banned
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Account: <strong className="text-slate-700">{user?.phone || "Registered User"}</strong> (
                {user?.activeRole === "give2work" ? "Employer" : "Worker"})
              </p>

              <div className="mt-4 p-4 rounded-2xl bg-rose-50 border border-rose-200">
                <p className="text-[11px] font-black uppercase tracking-wider text-rose-700 mb-1">
                  Reason Provided by Administrator
                </p>
                <p className="text-sm font-semibold text-rose-950">
                  {user?.banReason || "Policy violation or safety hold placed by platform moderation."}
                </p>
              </div>
            </div>
          </div>

          {/* ONLY TWO MAIN OPTIONS: Help Center & Log Out */}
          {!showHelpCenter ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-6 pt-5 border-t border-slate-100">
              <Button
                onClick={() => setShowHelpCenter(true)}
                className="bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-600/20"
              >
                <LifeBuoy size={18} /> Help Center
              </Button>
              <Button
                variant="secondary"
                onClick={handleLogout}
                className="border-rose-200 text-rose-600 hover:bg-rose-50"
              >
                <LogOut size={18} /> Log Out
              </Button>
            </div>
          ) : (
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowHelpCenter(false)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft size={14} /> Close Help Center
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:text-rose-700"
              >
                <LogOut size={14} /> Log Out
              </button>
            </div>
          )}
        </div>

        {/* Help Center Panel */}
        {showHelpCenter && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white border border-slate-200 rounded-3xl p-6 shadow-md space-y-5"
          >
            <div>
              <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <LifeBuoy size={20} className="text-blue-600" /> Help Center
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Appeal your suspension, contact Admin directly, or message AI Support.
              </p>
            </div>

            {/* Help Center 3 Sub-Sections */}
            <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-2xl text-xs font-bold">
              {[
                { id: "appeal", label: "Appeal Ban" },
                { id: "contact", label: "Admin Contact" },
                { id: "ai", label: "AI Support" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHelpTab(tab.id)}
                  className={`py-2.5 rounded-xl transition-all ${
                    helpTab === tab.id ? "bg-white text-blue-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* 1. Appeal Form */}
            {helpTab === "appeal" && (
              appealSubmitted ? (
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <CheckCircle2 size={32} className="mx-auto text-emerald-600" />
                  <h3 className="font-bold text-emerald-900 text-sm">Appeal Received!</h3>
                  <p className="text-xs text-emerald-700">
                    Your appeal has been sent to the Administrator Complaints & Appeals queue. Once reviewed and unbanned, you can sign back in normally.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleAppealSubmit} className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Subject</label>
                    <input
                      type="text"
                      value={appealSubject}
                      onChange={(e) => setAppealSubject(e.target.value)}
                      className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Explain your appeal / request review *
                    </label>
                    <textarea
                      rows={4}
                      value={appealMessage}
                      onChange={(e) => setAppealMessage(e.target.value)}
                      placeholder="Explain why your account should be restored or attach relevant ticket details..."
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-blue-500 resize-none"
                      required
                    />
                  </div>
                  <Button type="submit" fullWidth isLoading={isSubmittingAppeal} className="bg-blue-600 hover:bg-blue-700">
                    <Send size={15} /> Submit Appeal to Admin
                  </Button>
                </form>
              )
            )}

            {/* 2. Direct Admin Contact */}
            {helpTab === "contact" && (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-slate-400">Admin Support Desk</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">{ADMIN_SUPPORT_PHONE}</p>
                    </div>
                    <a
                      href={`tel:${ADMIN_SUPPORT_PHONE}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                    >
                      <Phone size={14} /> Call Admin
                    </a>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-slate-400">Moderation Email</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">{ADMIN_SUPPORT_EMAIL}</p>
                    </div>
                    <a
                      href={`mailto:${ADMIN_SUPPORT_EMAIL}?subject=${encodeURIComponent(
                        `Account Ban Appeal - ${user?.phone || ""}`
                      )}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100"
                    >
                      <Mail size={14} /> Email Admin
                    </a>
                  </div>
                </div>
                <a
                  href={`https://wa.me/${ADMIN_SUPPORT_PHONE.replace(/\D/g, "")}?text=${encodeURIComponent(
                    `Hello NexDuty Admin, I am appealing my account suspension (${user?.phone || ""}). Reason shown: ${user?.banReason || ""}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageSquare size={16} /> Direct WhatsApp Admin Support
                </a>
              </div>
            )}

            {/* 3. Message AI Support */}
            {helpTab === "ai" && (
              <div className="space-y-3">
                <div className="h-60 overflow-y-auto p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  {aiMessages.map((m) => (
                    <div key={m.id} className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed ${
                          m.sender === "user"
                            ? "bg-blue-600 text-white rounded-br-sm"
                            : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                        }`}
                      >
                        {m.sender === "ai" && (
                          <span className="flex items-center gap-1 text-[10px] font-bold text-blue-600 mb-1">
                            <Sparkles size={11} /> NexAI Support
                          </span>
                        )}
                        {m.text}
                      </div>
                    </div>
                  ))}
                  <div ref={aiBottomRef} />
                </div>

                <div className="flex gap-1.5 flex-wrap">
                  {["How do I appeal?", "Why was I banned?", "Contact admin directly"].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendAiQuestion(chip)}
                      className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[11px] font-semibold transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendAiQuestion()}
                    placeholder="Ask NexAI Support..."
                    className="flex-1 h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-blue-500"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => sendAiQuestion()}
                    isLoading={isAiLoading}
                    className="bg-blue-600 hover:bg-blue-700"
                  >
                    <Send size={14} />
                  </Button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
