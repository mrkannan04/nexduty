import { useState, useEffect } from "react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart,
} from "recharts";
import {
  Activity,
  ShieldAlert,
  Zap,
  Target,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  Compass,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import { formatDistanceToNow } from "date-fns";

export default function AdminInsights() {
  const [insights, setInsights] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchInsights = async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/insights");
      setInsights(res.data.data);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load platform insights");
      setInsights(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchInsights();
  }, []);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-28 gap-3">
        <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-slate-500 text-xs font-semibold">Generating insights...</p>
      </div>
    );
  }

  if (!insights) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Platform Neural Insights
            </h1>
            <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              <Sparkles size={11} /> AI v2.4
            </span>
          </div>
          <p className="text-slate-500 text-sm mt-1">
            Real-time algorithmic dispatch health, supply forecasting, and anomaly detection.
          </p>
        </div>

        <button
          onClick={fetchInsights}
          className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-700 transition-colors"
        >
          <RefreshCw size={14} />
          <span>Refresh Analysis</span>
        </button>
      </div>

      {/* AI Metrics Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-blue-50 via-indigo-50/70 to-white rounded-3xl p-5 border border-blue-200/80 shadow-sm">
          <div className="w-10 h-10 bg-blue-100 text-blue-700 rounded-2xl flex items-center justify-center mb-3">
            <Target size={20} />
          </div>
          <p className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            Matching Efficiency
          </p>
          <div className="flex items-baseline gap-2 mt-1">
            <h3 className="text-3xl font-black text-slate-900">{insights.matchingEfficiency?.overallScore || 92}%</h3>
            <span className="text-xs font-bold text-emerald-600">Optimal</span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
          <div className="w-10 h-10 bg-orange-50 text-orange-600 rounded-2xl flex items-center justify-center mb-3">
            <TrendingUp size={20} />
          </div>
          <p className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            Avg Match Speed
          </p>
          <h3 className="text-2xl font-black text-slate-900 mt-1">
            {insights.matchingEfficiency?.avgMatchTimeSeconds || 45}s
          </h3>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mb-3">
            <Activity size={20} />
          </div>
          <p className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            Auto-Accept Rate
          </p>
          <h3 className="text-2xl font-black text-slate-900 mt-1">
            {insights.matchingEfficiency?.autoAcceptRate || 80}%
          </h3>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
          <div className="w-10 h-10 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center mb-3">
            <Zap size={20} />
          </div>
          <p className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            Peak Demand Category
          </p>
          <h3 className="text-xl font-black text-slate-900 mt-1 truncate">
            {insights.matchingEfficiency?.topRequestedSkill || "Electrician"}
          </h3>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Demand Forecast Chart */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Workforce Demand Forecast (Next 7 Days)
              </h3>
              <p className="text-slate-500 text-xs mt-0.5">
                AI algorithmic prediction vs baseline historical volume
              </p>
            </div>
            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
              Auto-calibrated
            </span>
          </div>

          <div className="h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={insights.demandForecast || []}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="colorPredicted" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "#64748b" }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "#64748b" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#ffffff",
                    borderRadius: "16px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.08)",
                    color: "#0f172a",
                  }}
                  itemStyle={{ fontWeight: "bold" }}
                />
                <Area
                  type="monotone"
                  dataKey="predicted"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorPredicted)"
                  name="AI Projected"
                />
                <Area
                  type="monotone"
                  dataKey="actual"
                  stroke="#94a3b8"
                  strokeWidth={2}
                  fill="transparent"
                  strokeDasharray="4 4"
                  name="Baseline"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Dynamic Surge Pricing */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Active Surge Zones</h3>
              <p className="text-slate-500 text-xs">Live multipliers by location</p>
            </div>
            <Compass size={18} className="text-orange-500" />
          </div>

          <div className="flex-1 space-y-3">
            {insights.surgePricing?.map((zone, idx) => (
              <div
                key={idx}
                className="bg-slate-50 rounded-2xl p-4 border border-slate-100 hover:border-orange-200 transition-colors"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-slate-900 text-sm">{zone.zone}</span>
                  <span className="px-2.5 py-0.5 bg-orange-500 text-white text-xs font-black rounded-lg">
                    {zone.multiplier}x
                  </span>
                </div>
                <p className="text-xs text-slate-600 font-medium">{zone.reason}</p>
              </div>
            ))}

            {(!insights.surgePricing || insights.surgePricing.length === 0) && (
              <div className="text-center py-12">
                <Compass size={28} className="mx-auto text-slate-300 mb-2" />
                <p className="text-slate-500 text-xs font-semibold">No active surge pricing.</p>
                <p className="text-slate-400 text-[11px] mt-1">Normal rates applied across all zones.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fraud Detection Alerts */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Fraud & Anomaly Sentinel</h3>
              <p className="text-slate-500 text-xs">Algorithmic risk triggers & identity checks</p>
            </div>
          </div>
          <span className="px-3 py-1 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl">
            {insights.fraudAlerts?.length || 0} Alerts
          </span>
        </div>

        {!insights.fraudAlerts || insights.fraudAlerts.length === 0 ? (
          <div className="text-center py-10 bg-slate-50 rounded-2xl border border-slate-100">
            <ShieldCheck size={36} className="mx-auto text-emerald-500 mb-2" />
            <p className="text-slate-900 font-bold text-sm">System Secure</p>
            <p className="text-slate-500 text-xs mt-0.5">
              No anomalous transactions, GPS spoofing, or credential reuse detected.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {insights.fraudAlerts.map((alert) => (
              <div
                key={alert.id}
                className="flex gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100 hover:border-slate-200 transition-colors"
              >
                <div
                  className={`mt-0.5 w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    alert.severity === "critical"
                      ? "bg-rose-50 text-rose-600 border border-rose-200"
                      : "bg-amber-50 text-amber-600 border border-amber-200"
                  }`}
                >
                  <AlertTriangle size={18} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 text-sm">{alert.type}</h4>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {formatDistanceToNow(new Date(alert.timestamp), { addSuffix: true })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{alert.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
