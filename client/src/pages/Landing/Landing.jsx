import { useNavigate } from "react-router";
import { motion } from "framer-motion";
import {
  Zap, Search, Star, MapPin, Shield, Clock,
  ChevronRight, Play, Users, Briefcase, Award
} from "lucide-react";
import Button from "../../components/common/Button.jsx";

const STATS = [
  { icon: Users, value: "2L+", label: "Verified Workers" },
  { icon: Briefcase, value: "50K+", label: "Jobs Completed" },
  { icon: Star, value: "4.9★", label: "Average Rating" },
  { icon: Clock, value: "<60s", label: "Hire Time" },
];

const CATEGORIES = [
  { icon: "🏗️", name: "Construction", count: "12K+" },
  { icon: "🧹", name: "Cleaning", count: "8K+" },
  { icon: "🚗", name: "Driving", count: "15K+" },
  { icon: "🔒", name: "Security", count: "6K+" },
  { icon: "🔧", name: "Plumbing", count: "4K+" },
  { icon: "👨‍🍳", name: "Cooking", count: "9K+" },
  { icon: "💻", name: "IT Support", count: "3K+" },
  { icon: "🏥", name: "Healthcare", count: "5K+" },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    icon: Search,
    title: "Search Workers",
    desc: "Use voice or smart filters by skill, distance, and daily rate to find verified pros near you.",
    color: "bg-orange-50 text-orange-600",
  },
  {
    step: "02",
    icon: Shield,
    title: "Instant Ringing Dispatch",
    desc: "Book a worker in one tap — they receive an instant order alert, accept, and share live ETA.",
    color: "bg-blue-50 text-blue-600",
  },
  {
    step: "03",
    icon: Zap,
    title: "Live Tracking & Escrow",
    desc: "Verify arrival with a 4-digit Start PIN, track progress on map, and release payment smoothly.",
    color: "bg-emerald-50 text-emerald-600",
  },
];

const TESTIMONIALS = [
  {
    name: "Rahul Sharma",
    role: "Employer · Delhi",
    avatar: "RS",
    rating: 5,
    text: "Hired a plumber in 45 seconds! Background verified, tracked live like a food delivery, and showed up right on time.",
    color: "from-orange-400 to-amber-500",
  },
  {
    name: "Priya Devi",
    role: "Worker · Mumbai",
    avatar: "PD",
    rating: 5,
    text: "I earn ₹1,200+/day through NexDuty. Instant order alerts make accepting nearby jobs super simple and payouts hit quickly.",
    color: "from-emerald-400 to-teal-500",
  },
  {
    name: "Arun Kumar",
    role: "Employer · Bangalore",
    avatar: "AK",
    rating: 5,
    text: "Hired 5 workers for our commercial site. Live GPS tracking and Start PIN checks give complete peace of mind.",
    color: "from-blue-400 to-indigo-500",
  },
];

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="overflow-x-hidden bg-[#F7F8FA]">
      {/* ── HERO (Warm, Airy Rapido/Swiggy Style) ────────────── */}
      <section className="relative pt-28 pb-20 lg:pt-36 lg:pb-28 bg-gradient-to-b from-orange-50/80 via-[#FFFBF7] to-[#F7F8FA]">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-24 right-10 w-[500px] h-[500px] bg-orange-200/30 rounded-full blur-3xl" />
          <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-amber-100/40 rounded-full blur-3xl" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left: Text */}
            <div>
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-100/80 border border-orange-200/70 mb-6"
              >
                <Zap size={14} className="text-orange-600 fill-orange-500" />
                <span className="text-xs text-orange-700 font-bold tracking-wide">
                  India's On-Demand Workforce Platform
                </span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="text-4xl sm:text-5xl lg:text-6xl font-black text-slate-900 leading-[1.08] tracking-tight mb-5"
              >
                Hire Verified{" "}
                <span className="text-orange-500">Workers</span>
                <br />
                in 60 Seconds.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="text-base sm:text-lg text-slate-600 mb-8 max-w-lg leading-relaxed"
              >
                Book KYC-verified electricians, plumbers, carpenters, and helpers near you.
                Instant alerts, live GPS tracking, and safe escrow payouts — all in one smooth app.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
                className="flex flex-col sm:flex-row gap-3.5"
              >
                <Button
                  size="lg"
                  className="shadow-lg shadow-orange-500/20"
                  onClick={() => navigate("/auth/login")}
                >
                  Start Hiring Now <ChevronRight size={18} />
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm"
                  onClick={() => navigate("/auth/login")}
                >
                  <Play size={16} className="text-orange-500" /> Find Work Near Me
                </Button>
              </motion.div>

              {/* Trust badges */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="flex flex-wrap items-center gap-5 mt-8 text-xs font-semibold text-slate-500"
              >
                {["100% KYC Verified", "Instant Booking", "Safe Escrow", "Live Map Tracking"].map((t) => (
                  <span key={t} className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    {t}
                  </span>
                ))}
              </motion.div>
            </div>

            {/* Right: Crisp Light Preview Card */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.25, duration: 0.6 }}
              className="hidden lg:block"
            >
              <div className="bg-white rounded-3xl border border-slate-200/80 p-7 shadow-xl shadow-slate-200/60">
                {/* Mock search bar */}
                <div className="flex items-center gap-3 bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5 mb-5">
                  <Search size={18} className="text-orange-500" />
                  <span className="text-slate-500 text-sm">Electrician near me in Mumbai...</span>
                  <div className="ml-auto bg-orange-500 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white shadow-sm">
                    Search
                  </div>
                </div>

                {/* Mock worker cards */}
                {[
                  { name: "Rajesh Kumar", skill: "Electrician", rating: 4.9, rate: "₹400/hr", time: "1.2 km away", color: "from-orange-400 to-amber-500" },
                  { name: "Amit Sharma", skill: "Plumber", rating: 4.8, rate: "₹350/hr", time: "2.1 km away", color: "from-blue-400 to-indigo-500" },
                ].map((w) => (
                  <motion.div
                    key={w.name}
                    whileHover={{ scale: 1.01 }}
                    className="flex items-center gap-4 bg-white rounded-2xl p-4 mb-3 border border-slate-100 shadow-sm cursor-pointer"
                  >
                    <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${w.color} flex items-center justify-center text-white font-bold text-sm shrink-0`}>
                      {w.name.slice(0, 2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-900 font-bold text-sm">{w.name}</span>
                        <Shield size={13} className="text-emerald-500 fill-emerald-100" />
                      </div>
                      <span className="text-slate-500 text-xs">
                        {w.skill} · <MapPin size={10} className="inline" /> {w.time}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-orange-600 font-black text-sm">{w.rate}</div>
                      <div className="text-amber-500 text-xs font-bold flex items-center gap-0.5 justify-end">
                        <Star size={11} className="fill-current" /> {w.rating}
                      </div>
                    </div>
                  </motion.div>
                ))}

                {/* Quick stats */}
                <div className="grid grid-cols-2 gap-3 mt-4">
                  {STATS.map(({ value, label }) => (
                    <div key={label} className="bg-slate-50 rounded-2xl p-3 text-center border border-slate-100">
                      <div className="text-slate-900 font-black text-lg">{value}</div>
                      <div className="text-slate-500 text-xs mt-0.5">{label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── STATS BAND (Mild Soft White Card Strip) ──────────── */}
      <section className="bg-white border-y border-slate-200/70 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
            {STATS.map(({ icon: Icon, value, label }, i) => (
              <motion.div
                key={label}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="flex flex-col items-center gap-1.5"
              >
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center mb-1">
                  <Icon size={20} />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900">{value}</div>
                <div className="text-xs font-medium text-slate-500">{label}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CATEGORIES ────────────────────────────────────────── */}
      <section className="py-16 bg-white" id="for-workers">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-orange-50 text-orange-600 border border-orange-100 mb-3">
              Skill Categories
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900">
              Find Work in Any Skill
            </h2>
            <p className="mt-2.5 text-slate-500 text-sm sm:text-base max-w-lg mx-auto">
              Browse 50+ everyday categories with verified workers ready near your area.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {CATEGORIES.map((cat, i) => (
              <motion.div
                key={cat.name}
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                whileHover={{ y: -4 }}
                onClick={() => navigate("/auth/login")}
                className="bg-[#FFFDF9] border border-orange-100 rounded-3xl p-6 text-center cursor-pointer hover:border-orange-300 hover:shadow-md transition-all duration-200"
              >
                <div className="text-4xl mb-2.5">{cat.icon}</div>
                <div className="font-bold text-slate-800 text-sm">{cat.name}</div>
                <div className="text-orange-600 text-xs font-semibold mt-1">{cat.count} pros</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS (Calm Soft Slate Canvas) ─────────────── */}
      <section id="how-it-works" className="py-16 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-blue-50 text-blue-600 border border-blue-100 mb-3">
              How It Works
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900">
              Hire in 3 Simple Steps
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {HOW_IT_WORKS.map((step, i) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.step}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className="relative bg-white rounded-3xl p-7 border border-slate-200/70 shadow-sm"
                >
                  <div className="flex items-center justify-between mb-5">
                    <div className={`inline-flex p-3.5 rounded-2xl ${step.color}`}>
                      <Icon size={24} />
                    </div>
                    <span className="text-xs font-black text-slate-300 tracking-widest">
                      STEP {step.step}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">{step.title}</h3>
                  <p className="text-slate-500 text-sm leading-relaxed">{step.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── FOR EMPLOYERS ────────────────────────────────────── */}
      <section className="py-16 bg-white" id="for-employers">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-10 items-center">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
            >
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-blue-50 text-blue-600 mb-3">
                For Employers
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mb-5 leading-tight">
                Hire KYC-Verified Workers In Under 60 Seconds
              </h2>
              <div className="space-y-4">
                {[
                  { title: "100% Aadhaar & KYC Verified", desc: "Every worker profile passes identity verification before going live." },
                  { title: "Escrow Payment Protection", desc: "Funds stay safe and release automatically upon job completion." },
                  { title: "Real-Time Map & Start PIN", desc: "Track worker ETA live on the map and verify arrival with a 4-digit PIN." }
                ].map((item, idx) => (
                  <div key={idx} className="flex gap-3.5">
                    <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-black shrink-0 mt-0.5">✓</div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm sm:text-base">{item.title}</h4>
                      <p className="text-slate-500 text-sm mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="bg-gradient-to-br from-blue-50 via-indigo-50/70 to-white border border-blue-200/70 rounded-3xl p-8 text-slate-900 shadow-sm"
            >
              <div className="space-y-5">
                <span className="inline-block px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold">
                  INSTANT DISPATCH
                </span>
                <h3 className="text-2xl font-black text-slate-900">Hire Instantly</h3>
                <p className="text-slate-600 text-sm leading-relaxed">
                  Search nearby workers by voice or skill, send a work ticket, and watch live arrival telemetry right from your browser.
                </p>
                <div className="p-4 bg-white rounded-2xl border border-blue-100">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-600 mb-2">
                    <span>MATCHING CONFIDENCE</span>
                    <span className="text-blue-600">98%</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 w-[98%] rounded-full" />
                  </div>
                </div>
                <Button className="bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-500/20" onClick={() => navigate("/auth/login")}>
                  Start Hiring Now
                </Button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── TESTIMONIALS ──────────────────────────────────────── */}
      <section className="py-16 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-orange-50 text-orange-600 mb-3">
              Testimonials
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900">
              Loved by Workers &amp; Employers
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t, i) => (
              <motion.div
                key={t.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                whileHover={{ y: -3 }}
                className="bg-white rounded-3xl p-7 shadow-sm border border-slate-200/70"
              >
                <div className="flex items-center gap-1 mb-3.5">
                  {[...Array(t.rating)].map((_, j) => (
                    <Star key={j} size={14} className="text-amber-400 fill-amber-400" />
                  ))}
                </div>
                <p className="text-slate-600 leading-relaxed mb-5 text-sm">"{t.text}"</p>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${t.color} flex items-center justify-center text-white font-bold text-xs`}>
                    {t.avatar}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 text-sm">{t.name}</div>
                    <div className="text-slate-500 text-xs">{t.role}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ─────────────────────────────────────────── */}
      <section className="py-16 bg-white border-t border-slate-100" id="pricing">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-orange-50 text-orange-600 mb-3">
              Pricing Plans
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900">
              Simple, Transparent Pricing
            </h2>
            <p className="mt-2.5 text-slate-500 text-sm max-w-lg mx-auto">
              No hidden fees. Choose the plan that fits your hiring needs.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
            <div className="bg-[#F7F8FA] rounded-3xl p-7 border border-slate-200/70 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 mb-1">Pay Per Hire</h3>
                <p className="text-slate-500 text-xs mb-5">Perfect for occasional needs</p>
                <div className="text-3xl font-black text-slate-900 mb-5">5% <span className="text-sm font-semibold text-slate-500">platform fee</span></div>
                <ul className="space-y-2.5 mb-7">
                  {["Pay only when work is done", "Verified KYC worker matches", "Secure Escrow payments", "Live chat & GPS tracking"].map((p) => (
                    <li key={p} className="text-sm text-slate-600 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500" /> {p}
                    </li>
                  ))}
                </ul>
              </div>
              <Button variant="secondary" fullWidth onClick={() => navigate("/auth/login")}>Get Started</Button>
            </div>

            <div className="bg-white rounded-3xl p-7 border-2 border-orange-400 shadow-md relative flex flex-col justify-between">
              <div className="absolute top-4 right-4 bg-orange-500 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">POPULAR</div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 mb-1">Premium Business</h3>
                <p className="text-slate-500 text-xs mb-5">For active employers and contractors</p>
                <div className="text-3xl font-black text-slate-900 mb-5">₹1,499<span className="text-sm font-semibold text-slate-500">/month</span></div>
                <ul className="space-y-2.5 mb-7">
                  {["0% commission on billing", "Unlimited monthly job postings", "Priority direct worker access", "24/7 dedicated support"].map((p) => (
                    <li key={p} className="text-sm text-slate-600 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500" /> {p}
                    </li>
                  ))}
                </ul>
              </div>
              <Button fullWidth onClick={() => navigate("/auth/login")}>Subscribe Now</Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA BAND ──────────────────────────────────────────── */}
      <section className="py-16 bg-[#F7F8FA]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="bg-gradient-to-br from-orange-50 via-white to-amber-50 border border-orange-200/70 rounded-3xl p-10 shadow-sm">
            <Award size={40} className="text-orange-500 mx-auto mb-4" />
            <h2 className="text-3xl font-black text-slate-900 mb-3">
              Ready to Get Started?
            </h2>
            <p className="text-slate-600 mb-7 text-base">
              Join 2 lakh+ verified workers and 50K+ employers on NexDuty today.
            </p>
            <div className="flex flex-col sm:flex-row gap-3.5 justify-center">
              <Button size="lg" onClick={() => navigate("/auth/login")}>
                Find Work Now <ChevronRight size={18} />
              </Button>
              <Button variant="secondary" size="lg" onClick={() => navigate("/auth/login")}>
                Hire a Worker
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
