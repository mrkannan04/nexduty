import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import { MessageSquare, Search, Send, ArrowLeft, Sparkles, Check, CheckCheck, UserPlus } from "lucide-react";
import { useSelector } from "react-redux";
import { selectCurrentUser, selectActiveRole } from "../../redux/slices/authSlice.js";
import { useSocket } from "../../hooks/useSocket.js";
import * as chatApi from "../../api/chat.js";
import api from "../../api/axios.js";
import { toast } from "sonner";
import { resolveProfileImageUrl } from "../../utils/imageUrl.js";

const WORKER_AI_CHIPS = [
  "What is my wallet balance?",
  "How to check-in & complete work?",
  "How does live GPS tracking work?",
  "Draft arrival message to employer",
];

const EMPLOYER_AI_CHIPS = [
  "Show my active ticket status",
  "How to track worker on map?",
  "How does Start PIN work?",
  "Draft message to worker",
];

const WORKER_CHAT_QUICK_REPLIES = [
  "On my way now 📍",
  "Reached your location! Please share Start PIN.",
  "Work completed! Please check & rate.",
];

const EMPLOYER_CHAT_QUICK_REPLIES = [
  "Hi! Please confirm when you are leaving.",
  "Call when you reach the main gate.",
  "Thank you for completing the work!",
];

const getOtherParticipant = (conv, currentUserId) => {
  if (!conv?.participants?.length) return null;
  return conv.participants.find((p) => {
    const pid = p?._id || p?.id || p?.userId || p?.user?.id;
    return pid && pid !== currentUserId;
  }) || conv.participants[0];
};

const getParticipantLabel = (other) => {
  if (!other) return "NexDuty User";
  if (other.fullName?.trim()) return other.fullName.trim();
  if (other.companyName?.trim()) return other.companyName.trim();
  const suffix = other.phone?.slice(-4) || "";
  const roleLabel = other.activeRole === "ready2work" ? "Worker" : "Employer";
  return suffix ? `${roleLabel} ···${suffix}` : roleLabel;
};

const getAiFallbackResponse = (input, isWorker) => {
  const text = String(input || "").trim().toLowerCase();
  if (!text) {
    return isWorker
      ? "Hi! Ask me about your wallet earnings, GPS tracking, checking in with Start PIN, or drafting messages to employers."
      : "Hi! Ask me about finding workers, live GPS tracking, Start PINs, escrow payments, or messaging workers.";
  }

  const keywords = [
    { re: /\b(payment|wallet|balance|withdraw|earning|earnings|salary|upi)\b/, resp: "Open My Earnings (Worker) or Wallet (Employer) to view live balances and transaction history. Workers receive 95% net payout automatically upon job completion and can withdraw via UPI." },
    { re: /\b(login|otp|sign in|sign-in|verification|code|phone)\b/, resp: "Choose Worker or Employer on login, enter your 10-digit number, and verify the OTP. Registered numbers log right in; new numbers complete onboarding." },
    { re: /\b(gps|location|map|track|distance|nearby)\b/, resp: "Live GPS runs automatically when a worker logs in or opens an accepted job. Employers see both locations and live ETA on Track Live." },
    { re: /\b(pin|start|complete|job|ticket|hire)\b/, resp: "To finish a job: 1) Worker accepts alert -> 2) Starts work (using Employer's 4-digit PIN on Track Live if entered) -> 3) Taps Complete Work & Claim Payout." },
  ];

  const match = keywords.find((item) => item.re.test(text));
  if (match) return match.resp;
  return isWorker
    ? "Try asking 'What is my wallet balance?', 'How does live GPS work?', or tap a quick prompt above!"
    : "Try asking 'Show my active ticket status', 'How to track worker on map?', or tap a quick prompt above!";
};

// ─── Conversation Item ────────────────────────────────────
function ConversationItem({ conv, currentUserId, isActive, onClick }) {
  const isAi = conv._id === "ai-support";
  const other = isAi ? null : getOtherParticipant(conv, currentUserId);
  const label = isAi ? "NexDuty AI Assistant" : getParticipantLabel(other);
  const initial = isAi ? "AI" : (label.slice(0, 2).toUpperCase() || "NX");
  const unread = conv.unreadCount || 0;
  const lastMsg = conv.lastMessage || "Start the conversation";
  const lastTime = conv.lastMessageAt
    ? new Date(conv.lastMessageAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
    : "";

  return (
    <motion.div
      whileHover={{ x: 4 }}
      onClick={onClick}
      className={`flex items-center gap-3 p-4 cursor-pointer transition-colors border-b border-gray-50 last:border-0 ${
        isActive ? "bg-orange-50 border-l-4 border-l-orange-500" : "hover:bg-gray-50"
      }`}
    >
      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-sm shrink-0 overflow-hidden ${
        isAi ? "bg-gradient-to-br from-indigo-500 to-blue-600" : "bg-gradient-to-br from-orange-400 to-orange-600"
      }`}>
        {resolveProfileImageUrl(other?.photoUrl) ? (
          <img
            src={resolveProfileImageUrl(other.photoUrl)}
            alt={label}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : isAi ? (
          <Sparkles size={20} />
        ) : (
          initial
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-center gap-2">
          <span className="font-semibold text-gray-900 text-sm truncate">{label}</span>
          <span className="text-[10px] text-gray-400 shrink-0">{lastTime}</span>
        </div>
        <p className="text-xs text-gray-500 truncate mt-0.5">{lastMsg}</p>
      </div>
      {unread > 0 && !isAi && (
        <span className="w-5 h-5 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </motion.div>
  );
}

// ─── Message Bubble ───────────────────────────────────────
function MessageBubble({ msg, isMine }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex ${isMine ? "justify-end" : "justify-start"} mb-2`}
    >
      <div
        className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
          isMine
            ? "bg-orange-500 text-white rounded-br-md"
            : "bg-white border border-gray-100 text-gray-800 rounded-bl-md shadow-sm"
        }`}
      >
        {msg.isDeleted ? (
          <span className="italic opacity-60">This message was deleted</span>
        ) : (
          msg.content
        )}
        <div className={`flex items-center gap-1 mt-1 ${isMine ? "justify-end" : "justify-start"}`}>
          <span className={`text-[10px] ${isMine ? "text-orange-100" : "text-gray-400"}`}>
            {new Date(msg.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
          </span>
          {isMine && (
            msg.isRead
              ? <CheckCheck size={12} className="text-orange-200" />
              : <Check size={12} className="text-orange-200" />
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ─── Main Chat Component ──────────────────────────────────
export default function ChatPage() {
  const user = useSelector(selectCurrentUser);
  const activeRole = useSelector(selectActiveRole) || user?.activeRole || user?.role || "ready2work";
  const isWorker = activeRole === "ready2work";
  const currentUserId = user?._id || user?.id;
  const location = useLocation();
  const socket = useSocket();
  const bottomRef = useRef(null);
  const handledRouteStateRef = useRef(false);

  const [conversations, setConversations] = useState([]);
  const [jobContacts, setJobContacts] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [aiChips, setAiChips] = useState(isWorker ? WORKER_AI_CHIPS : EMPLOYER_AI_CHIPS);

  const buildAiConv = useCallback(() => ({
    _id: "ai-support",
    id: "ai-support",
    participants: [{ _id: "ai", phone: "NexAI", activeRole: "admin", fullName: "NexDuty AI Assistant" }],
    lastMessage: isWorker
      ? "Ask NexAI about earnings, live GPS, Start PIN, or employer replies"
      : "Ask NexAI about tracking workers, Start PINs, escrow, or messages",
    lastMessageAt: new Date().toISOString(),
  }), [isWorker]);

  const loadConversations = useCallback(async () => {
    try {
      const res = await chatApi.getConversations();
      const fetchedConvs = res.data?.data?.conversations || [];
      const list = [buildAiConv(), ...fetchedConvs];
      setConversations(list);
      return list;
    } catch {
      const fallback = [buildAiConv()];
      setConversations(fallback);
      toast.error("Failed to load conversations");
      return fallback;
    }
  }, [buildAiConv]);

  // Initial load + load recent job contacts so booked Worker/Employer can chat in 1 click
  useEffect(() => {
    let active = true;
    const init = async () => {
      const list = await loadConversations();
      if (!active) return;

      // Also gather counterpart contacts from recent jobs
      try {
        const jobsRes = await api.get("/jobs");
        const jobs = jobsRes.data?.data?.jobs || [];
        const contactMap = new Map();
        jobs.forEach((j) => {
          const targetId = isWorker
            ? j.employerUserId || j.employerProfile?.userId
            : j.workerUserId || j.workerProfile?.userId;
          if (!targetId || targetId === currentUserId || contactMap.has(targetId)) return;
          const name = isWorker
            ? j.employerProfile?.companyName || j.employerProfile?.fullName || `Employer ···${(j.employerProfile?.user?.phone || "").slice(-4)}`
            : j.workerProfile?.fullName || `Worker ···${(j.workerProfile?.user?.phone || "").slice(-4)}`;
          contactMap.set(targetId, {
            userId: targetId,
            name,
            subtitle: j.title || (isWorker ? "Employer" : j.workerProfile?.primarySkill?.name || "Worker"),
            jobId: j.id || j._id,
          });
        });
        if (active) setJobContacts(Array.from(contactMap.values()));
      } catch {}

      // Open conversation requested via route state (from TrackJob, ActiveJob, Profile, Notifications)
      const state = location.state;
      if (!handledRouteStateRef.current && state) {
        handledRouteStateRef.current = true;
        if (state.conversationId) {
          const found = list.find((c) => c._id === state.conversationId || c.id === state.conversationId);
          if (found) {
            setActiveConv(found);
            return;
          }
        }
        if (state.participantId && state.participantId !== currentUserId) {
          try {
            const created = await chatApi.getOrCreateConversation({
              participantId: state.participantId,
              ...(state.jobId ? { jobId: state.jobId } : {}),
            });
            const conv = created.data?.data?.conversation;
            if (conv && active) {
              setConversations((prev) => {
                const exists = prev.some((c) => c._id === conv._id);
                return exists ? prev : [prev[0] || buildAiConv(), conv, ...prev.slice(1)];
              });
              setActiveConv(conv);
              return;
            }
          } catch {}
        }
      }

      if (active && !activeConv && list.length > 0) {
        setActiveConv(list.length > 1 ? list[1] : list[0]);
      }
    };
    init();
    return () => { active = false; };
  }, [loadConversations, currentUserId, isWorker, location.state, buildAiConv]);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!activeConv) return;

    if (activeConv._id === "ai-support") {
      setMessages([
        {
          _id: "welcome",
          content: isWorker
            ? "Hi! I am NexAI, your NexDuty Worker Assistant. Ask me about wallet earnings, checking in, live GPS tracking, or tap a quick suggestion below!"
            : "Hi! I am NexAI, your NexDuty Employer Assistant. Ask me about active tickets, live GPS tracking, Start PINs, or tap a quick suggestion below!",
          senderId: "ai",
          createdAt: new Date().toISOString(),
          isRead: true,
        },
      ]);
      setAiChips(isWorker ? WORKER_AI_CHIPS : EMPLOYER_AI_CHIPS);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
      return;
    }

    chatApi
      .getMessages(activeConv._id || activeConv.id)
      .then((res) => {
        setMessages(res.data?.data?.messages || []);
        setConversations((prev) =>
          prev.map((c) => (c._id === activeConv._id ? { ...c, unreadCount: 0 } : c))
        );
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
      })
      .catch(() => toast.error("Failed to load messages"));
  }, [activeConv?._id, isWorker]);

  // Socket: receive new messages in real time
  useEffect(() => {
    if (!socket) return;
    const handler = ({ conversationId, message }) => {
      if (activeConv?._id === conversationId || activeConv?.id === conversationId) {
        setMessages((prev) => {
          const exists = prev.some((m) => (m.id || m._id) === (message.id || message._id));
          return exists ? prev : [...prev, message];
        });
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      } else {
        loadConversations();
      }
      setConversations((prev) =>
        prev.map((c) =>
          c._id === conversationId || c.id === conversationId
            ? {
                ...c,
                lastMessage: message.content,
                lastMessageAt: message.createdAt,
                unreadCount: activeConv?._id === conversationId ? 0 : (c.unreadCount || 0) + 1,
              }
            : c
        )
      );
    };
    socket.on("chat:new-message", handler);
    return () => socket.off("chat:new-message", handler);
  }, [socket, activeConv?._id, loadConversations]);

  const sendText = async (textToSend) => {
    const trimmed = String(textToSend || "").trim();
    if (!trimmed || !activeConv || isSending) return;
    setIsSending(true);
    setInput("");

    if (activeConv._id === "ai-support") {
      const userMsg = {
        _id: `u_${Date.now()}`,
        content: trimmed,
        senderId: currentUserId,
        createdAt: new Date().toISOString(),
        isRead: true,
      };
      setMessages((prev) => [...prev, userMsg]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 60);

      try {
        const aiRes = await chatApi.askAiSupport({ message: trimmed, role: activeRole });
        const reply = aiRes.data?.data?.reply || getAiFallbackResponse(trimmed, isWorker);
        const suggestions = aiRes.data?.data?.suggestions;
        if (Array.isArray(suggestions) && suggestions.length > 0) {
          setAiChips(suggestions);
        }
        setMessages((prev) => [
          ...prev,
          { _id: `ai_${Date.now()}`, content: reply, senderId: "ai", createdAt: new Date().toISOString(), isRead: true },
        ]);
      } catch {
        const reply = getAiFallbackResponse(trimmed, isWorker);
        setMessages((prev) => [
          ...prev,
          { _id: `ai_${Date.now()}`, content: reply, senderId: "ai", createdAt: new Date().toISOString(), isRead: true },
        ]);
      } finally {
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
        setIsSending(false);
      }
      return;
    }

    try {
      const res = await chatApi.sendMessage(activeConv._id || activeConv.id, { content: trimmed });
      const newMsg = res.data.data.message;
      setMessages((prev) => [...prev, newMsg]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
      setConversations((prev) =>
        prev.map((c) =>
          c._id === activeConv._id
            ? { ...c, lastMessage: newMsg.content, lastMessageAt: newMsg.createdAt }
            : c
        )
      );
    } catch {
      toast.error("Failed to send message");
      setInput(trimmed);
    } finally {
      setIsSending(false);
    }
  };

  const handleStartContactChat = async (contact) => {
    try {
      const res = await chatApi.getOrCreateConversation({
        participantId: contact.userId,
        jobId: contact.jobId,
      });
      const conv = res.data?.data?.conversation;
      if (conv) {
        setConversations((prev) => {
          const exists = prev.some((c) => c._id === conv._id);
          return exists ? prev : [prev[0] || buildAiConv(), conv, ...prev.slice(1)];
        });
        setActiveConv(conv);
      }
    } catch {
      toast.error("Failed to open conversation");
    }
  };

  const filteredConvs = conversations.filter((c) => {
    if (!searchQuery.trim()) return true;
    const other = getOtherParticipant(c, currentUserId);
    const label = c._id === "ai-support" ? "NexDuty AI" : getParticipantLabel(other);
    return (
      label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      other?.phone?.includes(searchQuery)
    );
  });

  const activeOther = activeConv && activeConv._id !== "ai-support"
    ? getOtherParticipant(activeConv, currentUserId)
    : null;
  const activeTitle = activeConv?._id === "ai-support"
    ? "NexDuty AI Assistant"
    : getParticipantLabel(activeOther);

  const quickChips = activeConv?._id === "ai-support"
    ? aiChips
    : isWorker
    ? WORKER_CHAT_QUICK_REPLIES
    : EMPLOYER_CHAT_QUICK_REPLIES;

  return (
    <div className="flex h-[calc(100vh-8rem)] bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm">
      {/* ── Sidebar (Conversation List) ── */}
      <div className={`w-full md:w-80 border-r border-gray-100 flex flex-col ${activeConv && "hidden md:flex"}`}>
        {/* Header */}
        <div className="p-4 border-b border-gray-50">
          <h2 className="text-lg font-black text-gray-900 mb-3 flex items-center gap-2">
            <MessageSquare size={20} className="text-orange-500" /> Messages
          </h2>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full pl-9 pr-4 py-2.5 bg-gray-50 rounded-2xl text-sm border border-gray-100 outline-none focus:border-orange-300 focus:ring-4 focus:ring-orange-400/10"
            />
          </div>
        </div>

        {/* Conversations + Quick Job Contacts */}
        <div className="flex-1 overflow-y-auto">
          {filteredConvs.map((conv) => (
            <ConversationItem
              key={conv._id}
              conv={conv}
              currentUserId={currentUserId}
              isActive={activeConv?._id === conv._id}
              onClick={() => setActiveConv(conv)}
            />
          ))}

          {jobContacts.length > 0 && (
            <div className="p-3 border-t border-gray-100 bg-gray-50/50">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-1 mb-2">
                Quick Chat from Bookings
              </p>
              <div className="space-y-1.5">
                {jobContacts.map((contact) => (
                  <button
                    key={contact.userId}
                    type="button"
                    onClick={() => handleStartContactChat(contact)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white hover:bg-orange-50 border border-gray-100 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-800 truncate">{contact.name}</p>
                      <p className="text-[10px] text-gray-400 truncate">{contact.subtitle}</p>
                    </div>
                    <UserPlus size={14} className="text-orange-500 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Chat Window ── */}
      <div className={`flex-1 flex flex-col ${!activeConv && "hidden md:flex"}`}>
        {!activeConv ? (
          <div className="flex-1 flex items-center justify-center text-center">
            <div>
              <MessageSquare size={60} className="text-gray-200 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-gray-400">Select a conversation</h3>
              <p className="text-gray-400 text-sm mt-2">Choose NexDuty AI or a booked contact to start chatting.</p>
            </div>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="flex items-center gap-3 p-4 border-b border-gray-50">
              <button
                onClick={() => setActiveConv(null)}
                className="md:hidden p-2 rounded-xl hover:bg-gray-100 transition-colors"
              >
                <ArrowLeft size={18} />
              </button>
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-white font-bold text-sm overflow-hidden ${
                activeConv._id === "ai-support"
                  ? "bg-gradient-to-br from-indigo-500 to-blue-600"
                  : "bg-gradient-to-br from-orange-400 to-orange-600"
              }`}>
                {resolveProfileImageUrl(activeOther?.photoUrl) ? (
                  <img
                    src={resolveProfileImageUrl(activeOther.photoUrl)}
                    alt={activeTitle}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : activeConv._id === "ai-support" ? (
                  <Sparkles size={18} />
                ) : (
                  activeTitle.slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="flex-1">
                <p className="font-bold text-gray-900 text-sm">{activeTitle}</p>
                <p className="text-xs text-emerald-600 font-medium">
                  {activeConv._id === "ai-support" ? "Context-Aware AI Support" : activeOther?.primarySkill || "Connected"}
                </p>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 bg-gray-50/50 space-y-1">
              <AnimatePresence>
                {messages.map((msg, idx) => (
                  <MessageBubble
                    key={msg.id || msg._id || idx}
                    msg={msg}
                    isMine={
                      msg.senderId?._id === currentUserId ||
                      msg.senderId === currentUserId
                    }
                  />
                ))}
              </AnimatePresence>
              <div ref={bottomRef} />
            </div>

            {/* Smart Suggestion / Quick Reply Chips */}
            {quickChips?.length > 0 && (
              <div className="px-4 py-2 border-t border-gray-50 bg-gray-50/70 flex gap-2 overflow-x-auto no-scrollbar">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isSending}
                    onClick={() => sendText(chip)}
                    className="shrink-0 px-3 py-1.5 rounded-full bg-white hover:bg-orange-50 text-gray-700 hover:text-orange-600 border border-gray-200 text-xs font-semibold transition-colors"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div className="p-4 border-t border-gray-100 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-2 bg-gray-50 rounded-2xl border border-gray-100 px-4 py-2.5 focus-within:border-orange-400 focus-within:ring-4 focus-within:ring-orange-400/10 transition-all">
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendText(input)}
                    placeholder={activeConv._id === "ai-support" ? "Ask NexAI anything..." : "Type a message..."}
                    className="flex-1 bg-transparent text-sm outline-none text-gray-800 placeholder:text-gray-400"
                  />
                </div>
                <button
                  onClick={() => sendText(input)}
                  disabled={!input.trim() || isSending}
                  className="w-11 h-11 rounded-2xl bg-orange-500 text-white flex items-center justify-center hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-orange-500/30"
                >
                  <Send size={18} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
