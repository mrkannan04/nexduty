import { useState, useEffect, useCallback } from "react";
import { TrendingUp, Wallet, Calendar, ArrowUpRight, Banknote } from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import { useSocket } from "../../hooks/useSocket.js";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function Earnings() {
  const socket = useSocket();
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [upiId, setUpiId] = useState("");
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const res = await api.get("/wallet");
      setWallet(res.data?.data?.wallet || { balance: 0, totalEarned: 0 });
      setTransactions(res.data?.data?.transactions || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load earnings data");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!socket) return;
    const onStatus = ({ status }) => {
      if (status === "completed") fetchData();
    };
    socket.on("job:status-changed", onStatus);
    return () => socket.off("job:status-changed", onStatus);
  }, [socket, fetchData]);

  const handleWithdraw = async (e) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!amt || amt <= 0) {
      toast.error("Enter a valid withdrawal amount");
      return;
    }
    if (amt > (wallet?.balance || 0)) {
      toast.error("Insufficient wallet balance");
      return;
    }
    if (!upiId.trim()) {
      toast.error("Please enter your UPI ID (e.g. name@upi)");
      return;
    }

    setIsWithdrawing(true);
    try {
      await api.post("/wallet/withdraw", { amount: amt, upiId: upiId.trim() });
      toast.success(`₹${amt} withdrawal request submitted!`);
      setWithdrawAmount("");
      setUpiId("");
      setShowWithdraw(false);
      await fetchData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Withdrawal failed");
    } finally {
      setIsWithdrawing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Build chart data from last 7 transactions
  const chartAmounts = Array(7).fill(0);
  transactions.slice(0, 7).forEach((t, idx) => {
    if (t.type === "credit") chartAmounts[6 - idx] = t.amount;
  });
  const maxAmount = Math.max(...chartAmounts, 1);

  const creditTransactions = transactions.filter((t) => t.type === "credit");
  const weeklyTotal = creditTransactions
    .filter((t) => {
      const txDate = new Date(t.createdAt);
      const oneWeekAgo = new Date();
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
      return txDate >= oneWeekAgo;
    })
    .reduce((sum, t) => sum + t.amount, 0);

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 font-sans">My Earnings</h1>
          <p className="text-gray-500 text-sm mt-1">Track your income from completed jobs.</p>
        </div>
        <Button
          size="sm"
          onClick={() => setShowWithdraw((s) => !s)}
          className="bg-emerald-600 hover:bg-emerald-700 shrink-0"
        >
          <Banknote size={16} /> {showWithdraw ? "Close" : "Withdraw"}
        </Button>
      </div>

      {showWithdraw && (
        <form
          onSubmit={handleWithdraw}
          className="bg-white rounded-3xl border border-emerald-200 p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-gray-900 text-sm">Withdraw to UPI</h3>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              Available: ₹{wallet?.balance?.toFixed(0) || 0}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="number"
              min="1"
              placeholder="Amount (₹)"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              className="h-11 px-4 bg-gray-50 border border-gray-200 rounded-2xl text-sm outline-none focus:bg-white focus:border-emerald-500"
            />
            <input
              type="text"
              placeholder="UPI ID (e.g. name@okaxis)"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="h-11 px-4 bg-gray-50 border border-gray-200 rounded-2xl text-sm outline-none focus:bg-white focus:border-emerald-500"
            />
          </div>
          <Button type="submit" fullWidth isLoading={isWithdrawing} className="bg-emerald-600 hover:bg-emerald-700">
            Confirm Withdrawal
          </Button>
        </form>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-3xl p-5 text-white shadow-lg shadow-green-500/20">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center mb-3">
            <Wallet size={20} className="text-white" />
          </div>
          <p className="text-green-100 text-xs font-bold uppercase tracking-wider">Wallet Balance</p>
          <h3 className="text-2xl font-black mt-1">₹{wallet?.balance?.toFixed(0) || 0}</h3>
        </div>

        <div className="bg-gradient-to-br from-orange-500 to-amber-500 rounded-3xl p-5 text-white shadow-lg shadow-orange-500/20">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center mb-3">
            <TrendingUp size={20} className="text-white" />
          </div>
          <p className="text-orange-100 text-xs font-bold uppercase tracking-wider">Total Earned</p>
          <h3 className="text-2xl font-black mt-1">₹{wallet?.totalEarned?.toFixed(0) || 0}</h3>
        </div>

        <div className="col-span-2 bg-white rounded-3xl border border-gray-100 shadow-sm p-5 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-gray-500 text-xs font-bold uppercase tracking-wider mb-1">
              <Calendar size={14} className="text-orange-400" />
              This Week
            </div>
            <h3 className="text-3xl font-black text-gray-900">₹{weeklyTotal.toFixed(0)}</h3>
          </div>
          <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-orange-500">
            <ArrowUpRight size={24} />
          </div>
        </div>
      </div>

      {/* Earnings Bar Chart */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5">
        <h3 className="font-bold text-gray-900 text-base mb-5">Last 7 Transactions</h3>
        <div className="flex items-end justify-between gap-2 h-28">
          {chartAmounts.map((amount, idx) => (
            <div key={idx} className="flex-1 flex flex-col items-center gap-1.5">
              <div className="w-full rounded-t-xl bg-orange-100 relative overflow-hidden" style={{ height: `${(amount / maxAmount) * 100}%`, minHeight: "8px" }}>
                <div
                  className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-orange-500 to-amber-400 rounded-t-xl transition-all"
                  style={{ height: amount > 0 ? "100%" : "0%" }}
                />
              </div>
              <span className="text-[10px] font-bold text-gray-400">{DAY_LABELS[idx]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Transactions List */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 space-y-4">
        <h3 className="font-bold text-gray-900 text-base">Transaction History</h3>

        {transactions.length === 0 ? (
          <div className="text-center py-8">
            <div className="text-4xl mb-2">💸</div>
            <p className="text-gray-500 text-sm font-semibold">No transactions yet</p>
            <p className="text-gray-400 text-xs mt-1">Complete jobs to start earning!</p>
          </div>
        ) : (
          <div className="space-y-2">
            {transactions.map((tx, idx) => (
              <div key={tx.id || tx._id || idx} className="flex items-center justify-between py-3 border-b border-gray-50 last:border-0">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-sm ${
                    tx.type === "credit" ? "bg-green-100 text-green-600" : "bg-red-100 text-red-500"
                  }`}>
                    {tx.type === "credit" ? "↓" : "↑"}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-gray-900 capitalize">{tx.description || tx.type}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">
                      {new Date(tx.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                </div>
                <span className={`text-sm font-black ${tx.type === "credit" ? "text-green-600" : "text-red-500"}`}>
                  {tx.type === "credit" ? "+" : "-"}₹{tx.amount}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
