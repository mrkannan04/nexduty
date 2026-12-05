import { useState } from "react";
import { Banknote, Smartphone, CheckCircle2, ShieldCheck, IndianRupee } from "lucide-react";
import { toast } from "sonner";
import Button from "./Button.jsx";
import { acknowledgeJobPayment } from "../../api/job.js";

export default function PaymentSettlementCard({ job, onAcknowledged }) {
  const [paymentMethod, setPaymentMethod] = useState(job?.paymentMethod || "upi");
  const [paymentReference, setPaymentReference] = useState(job?.paymentReference || "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!job || job.status !== "completed") return null;

  const totalAmount = Number(job.negotiatedPrice || job.budget || 2500);
  const platformFee = Number(job.platformFee ?? Math.round(totalAmount * 0.05));
  const workerPayout = Number(job.workerPayout ?? totalAmount - platformFee);
  const isSettled = Boolean(job.paymentAcknowledged || job.paymentStatus === "paid");

  const handleAcknowledge = async () => {
    setIsSubmitting(true);
    try {
      const res = await acknowledgeJobPayment(job.id || job._id, {
        paymentMethod,
        paymentReference: paymentReference.trim() || undefined,
      });
      const updated = res.data?.data?.job || {
        ...job,
        paymentMethod,
        paymentReference: paymentReference.trim() || null,
        paymentAcknowledged: true,
        paymentStatus: "paid",
      };
      onAcknowledged?.(updated);
      toast.success(
        `Payment acknowledged via ${paymentMethod === "cash" ? "Cash" : "UPI"}!`
      );
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to acknowledge payment");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSettled) {
    return (
      <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
            <div>
              <p className="font-black text-emerald-950 text-sm sm:text-base">
                Payment Acknowledged & Settled
              </p>
              <p className="text-xs text-emerald-700 font-medium">
                Method:{" "}
                <span className="font-bold uppercase">
                  {job.paymentMethod === "cash" ? "By Cash" : "By UPI"}
                </span>
                {job.paymentReference ? ` • Ref: ${job.paymentReference}` : ""}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
            PAID
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 bg-white/80 rounded-xl p-3 border border-emerald-100 text-center">
          <div>
            <p className="text-[10px] text-gray-500 font-bold uppercase">Total</p>
            <p className="text-sm font-black text-gray-900">₹{totalAmount}</p>
          </div>
          <div>
            <p className="text-[10px] text-gray-500 font-bold uppercase">5% Fee</p>
            <p className="text-sm font-black text-gray-600">₹{platformFee}</p>
          </div>
          <div>
            <p className="text-[10px] text-emerald-700 font-bold uppercase">Net Worker</p>
            <p className="text-sm font-black text-emerald-700">₹{workerPayout}</p>
          </div>
        </div>

        {job.paymentAcknowledgedBy && (
          <p className="text-[11px] text-emerald-700 flex items-center gap-1 font-medium">
            <ShieldCheck size={13} />
            Confirmed by {job.paymentAcknowledgedBy}
            {job.paymentAcknowledgedAt
              ? ` on ${new Date(job.paymentAcknowledgedAt).toLocaleString("en-IN")}`
              : ""}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider mb-1">
            <IndianRupee size={10} /> Payment Settlement
          </span>
          <h4 className="font-black text-gray-900 text-base">
            Select Payment Method & Acknowledge
          </h4>
          <p className="text-xs text-gray-600 mt-0.5">
            Work ticket finished. Choose By Cash or By UPI to settle ₹{totalAmount} (Worker receives ₹{workerPayout}).
          </p>
        </div>
      </div>

      {/* Cash vs UPI Selector */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setPaymentMethod("cash")}
          className={`flex items-center gap-3 p-3.5 rounded-2xl border-2 text-left transition-all ${
            paymentMethod === "cash"
              ? "border-emerald-500 bg-white shadow-sm ring-2 ring-emerald-500/15"
              : "border-gray-200 bg-white/70 hover:border-gray-300"
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              paymentMethod === "cash"
                ? "bg-emerald-100 text-emerald-700"
                : "bg-gray-100 text-gray-500"
            }`}
          >
            <Banknote size={20} />
          </div>
          <div>
            <p className="text-sm font-black text-gray-900">By Cash</p>
            <p className="text-[11px] text-gray-500">Handover directly</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPaymentMethod("upi")}
          className={`flex items-center gap-3 p-3.5 rounded-2xl border-2 text-left transition-all ${
            paymentMethod === "upi"
              ? "border-blue-500 bg-white shadow-sm ring-2 ring-blue-500/15"
              : "border-gray-200 bg-white/70 hover:border-gray-300"
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              paymentMethod === "upi"
                ? "bg-blue-100 text-blue-700"
                : "bg-gray-100 text-gray-500"
            }`}
          >
            <Smartphone size={20} />
          </div>
          <div>
            <p className="text-sm font-black text-gray-900">By UPI</p>
            <p className="text-[11px] text-gray-500">GPay / PhonePe / Paytm</p>
          </div>
        </button>
      </div>

      {paymentMethod === "upi" && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
            UPI Transaction Ref / UTR (Optional)
          </label>
          <input
            type="text"
            value={paymentReference}
            onChange={(e) => setPaymentReference(e.target.value)}
            placeholder="e.g. UTR 412398765432 or @upi note"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-200 text-sm text-gray-900 placeholder-gray-400 outline-none focus:border-blue-500"
          />
        </div>
      )}

      <Button
        fullWidth
        isLoading={isSubmitting}
        onClick={handleAcknowledge}
        className={
          paymentMethod === "cash"
            ? "bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-500/20"
            : "bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-500/20"
        }
      >
        <CheckCircle2 size={16} /> Acknowledge {paymentMethod === "cash" ? "Cash" : "UPI"} Payment (₹{totalAmount})
      </Button>
    </div>
  );
}
