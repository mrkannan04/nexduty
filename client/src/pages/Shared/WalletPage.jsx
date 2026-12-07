import { useState, useEffect } from "react";
import { Wallet as WalletIcon, Plus, ArrowDownLeft, ArrowUpRight, Check, AlertCircle } from "lucide-react";
import { useSelector } from "react-redux";
import { selectActiveRole } from "../../redux/slices/authSlice.js";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import Input from "../../components/common/Input.jsx";

export default function WalletPage() {
  const activeRole = useSelector(selectActiveRole);
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Add Money Modal State
  const [showAddMoney, setShowAddMoney] = useState(false);
  const [addAmount, setAddAmount] = useState("");
  const [isProcessingAdd, setIsProcessingAdd] = useState(false);

  // Withdraw Modal State
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [bankDetails, setBankDetails] = useState({ accountNumber: "", ifsc: "", bankName: "", holder: "" });
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState(false);

  const fetchWalletData = async () => {
    try {
      const response = await api.get("/wallet");
      setWallet(response.data.data.wallet);
      setTransactions(response.data.data.transactions);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load wallet information");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchWalletData();
  }, []);

  // Razorpay Payment Integration
  const handleAddMoneySubmit = async (e) => {
    e.preventDefault();
    if (!addAmount || Number(addAmount) <= 0) return;

    setIsProcessingAdd(true);
    try {
      // 1. Create order on backend
      const orderRes = await api.post("/wallet/order", { amount: Number(addAmount) });
      const { order } = orderRes.data.data;

      // 2. Open Razorpay checkout
      if (!window.Razorpay) {
        toast.info("Razorpay gateway script not loaded in this mode. Please settle payments via Cash or UPI on the ticket.");
        return;
      }

      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID || "rzp_test_fallback",
        amount: order.amount,
        currency: order.currency,
        name: "NexDuty",
        description: "Add Funds to Wallet",
        order_id: order.id,
        handler: async (response) => {
          try {
            // 3. Verify signature on backend
            await api.post("/wallet/verify", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            toast.success("Funds added successfully!");
            setShowAddMoney(false);
            setAddAmount("");
            fetchWalletData();
          } catch (err) {
            console.error(err);
            toast.error("Payment verification failed");
          }
        },
        theme: { color: "#f97316" },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (error) {
      console.error(error);
      toast.error("Failed to initiate payment");
    } finally {
      setIsProcessingAdd(false);
    }
  };

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    if (!withdrawAmount || Number(withdrawAmount) <= 0) return;

    setIsProcessingWithdraw(true);
    try {
      await api.post("/wallet/withdraw", {
        amount: Number(withdrawAmount),
        bankAccount: bankDetails
      });
      toast.success("Withdrawal request submitted successfully!");
      setShowWithdraw(false);
      setWithdrawAmount("");
      fetchWalletData();
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Withdrawal failed");
    } finally {
      setIsProcessingWithdraw(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isWorker = activeRole
    ? activeRole === "ready2work"
    : wallet?.userType === "worker" || wallet?.userType === "ready2work";

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black text-gray-900 font-sans">Digital Wallet</h1>
        <p className="text-gray-500 text-sm mt-1">Manage deposits, earnings, and withdrawal requests.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Wallet Balance Card */}
        <div className="md:col-span-1 bg-white rounded-3xl border border-gray-100 p-6 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="w-12 h-12 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center">
              <WalletIcon size={24} />
            </div>
            <div>
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Available Balance</span>
              <h2 className="text-3xl font-black text-gray-900 mt-1">₹{Number(wallet?.balance || 0).toFixed(2)}</h2>
              <p className="text-xs text-gray-500 mt-2 font-semibold">
                {isWorker ? `Total Earned: ₹${Number(wallet?.totalEarned || 0).toFixed(2)}` : `Total Spent on Work: ₹${Number(wallet?.totalSpent || 0).toFixed(2)}`}
              </p>
            </div>
          </div>

          <div className="space-y-2 mt-8">
            {!isWorker ? (
              <Button fullWidth onClick={() => setShowAddMoney(true)} className="bg-blue-600 hover:bg-blue-700">
                <Plus size={16} /> Add Money
              </Button>
            ) : (
              <Button fullWidth onClick={() => setShowWithdraw(true)} className="bg-orange-500 hover:bg-orange-600">
                Withdraw Funds
              </Button>
            )}
          </div>
        </div>

        {/* Transaction History */}
        <div className="md:col-span-2 bg-white rounded-3xl border border-gray-100 p-6 shadow-sm">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Transaction History</h3>
          
          {transactions.length === 0 ? (
            <div className="text-center py-12 text-gray-500 text-sm">
              No transactions recorded yet.
            </div>
          ) : (
            <div className="space-y-4 max-h-[350px] overflow-y-auto pr-2">
              {transactions.map((tx) => (
                <div key={tx.id || tx._id} className="flex items-center justify-between p-3 border-b border-gray-50">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        tx.type === "credit" || tx.type === "refund"
                          ? "bg-green-50 text-green-600"
                          : "bg-red-50 text-red-600"
                      }`}
                    >
                      {tx.type === "credit" || tx.type === "refund" ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{tx.description}</p>
                      <p className="text-xs text-gray-400">{new Date(tx.createdAt).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`font-black text-sm ${
                        tx.type === "credit" || tx.type === "refund" ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {tx.type === "credit" || tx.type === "refund" ? "+" : "-"} ₹{tx.amount}
                    </span>
                    <span className="block text-[10px] text-gray-400 font-bold uppercase tracking-wider">{tx.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Money Modal */}
      {showAddMoney && (
        <div className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Add Money to Wallet</h3>
            <form onSubmit={handleAddMoneySubmit} className="space-y-4">
              <Input
                label="Amount (INR)"
                type="number"
                value={addAmount}
                onChange={(e) => setAddAmount(e.target.value)}
                placeholder="Enter amount to add"
                required
              />
              <div className="flex gap-2 pt-2">
                <Button variant="ghost" fullWidth type="button" onClick={() => setShowAddMoney(false)}>
                  Cancel
                </Button>
                <Button fullWidth type="submit" isLoading={isProcessingAdd} className="bg-blue-600 hover:bg-blue-700">
                  Proceed to Pay
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Withdraw Modal */}
      {showWithdraw && (
        <div className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Withdraw Funds</h3>
            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              <Input
                label="Amount to Withdraw"
                type="number"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="Enter amount"
                required
              />
              <Input
                label="Bank Name"
                value={bankDetails.bankName}
                onChange={(e) => setBankDetails({ ...bankDetails, bankName: e.target.value })}
                placeholder="e.g. State Bank of India"
                required
              />
              <Input
                label="Account Number"
                value={bankDetails.accountNumber}
                onChange={(e) => setBankDetails({ ...bankDetails, accountNumber: e.target.value })}
                placeholder="Account Number"
                required
              />
              <Input
                label="IFSC Code"
                value={bankDetails.ifsc}
                onChange={(e) => setBankDetails({ ...bankDetails, ifsc: e.target.value })}
                placeholder="IFSC"
                required
              />
              <Input
                label="Account Holder Name"
                value={bankDetails.holder}
                onChange={(e) => setBankDetails({ ...bankDetails, holder: e.target.value })}
                placeholder="Name"
                required
              />
              <div className="flex gap-2 pt-2">
                <Button variant="ghost" fullWidth type="button" onClick={() => setShowWithdraw(false)}>
                  Cancel
                </Button>
                <Button fullWidth type="submit" isLoading={isProcessingWithdraw}>
                  Submit Request
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
