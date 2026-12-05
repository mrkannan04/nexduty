import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { ArrowLeft, Clock, MapPin, Shield, User, Wallet, AlertTriangle, Star } from "lucide-react";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import PaymentSettlementCard from "../../components/common/PaymentSettlementCard.jsx";
import ReviewForm from "../../components/common/ReviewForm.jsx";
import { useSelector } from "react-redux";

export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [job, setJob] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showReviewForm, setShowReviewForm] = useState(false);

  const fetchJob = async () => {
    try {
      const response = await api.get(`/jobs/${id}`);
      setJob(response.data.data.job);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load job details");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchJob();
  }, [id]);

  const handleReviewSuccess = () => {
    setShowReviewForm(false);
    // Ideally we would hide the review button after success, 
    // we can rely on backend returning an error if already reviewed for now
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 gap-4">
        <AlertTriangle size={48} className="text-red-500" />
        <h2 className="text-xl font-bold">Job Not Found</h2>
        <Button onClick={() => navigate(-1)}>Go Back</Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-gray-900">
        <ArrowLeft size={16} /> Back
      </button>

      <div className="bg-white rounded-3xl border border-gray-100 p-6 sm:p-8 shadow-sm space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-gray-50 pb-6">
          <div>
            <span className="text-xs font-black tracking-widest text-orange-500 uppercase">{job.jobId}</span>
            <h1 className="text-2xl font-black text-gray-900 mt-1">{job.title}</h1>
          </div>
          <span
            className={`text-xs font-bold px-3 py-1.5 rounded-full uppercase tracking-wider ${
              job.status === "pending"
                ? "bg-amber-50 text-amber-600"
                : ["accepted", "started"].includes(job.status)
                ? "bg-blue-50 text-blue-600"
                : job.status === "completed"
                ? "bg-green-50 text-green-600"
                : "bg-red-50 text-red-600"
            }`}
          >
            {job.status}
          </span>
        </div>

        {/* Description */}
        <div className="space-y-2">
          <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wider">Description</h3>
          <p className="text-gray-600 text-sm leading-relaxed">{job.description || "No description provided."}</p>
        </div>

        {/* Details grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-gray-50">
          <div className="flex items-start gap-3">
            <Clock className="text-gray-400 mt-0.5" size={18} />
            <div>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Date & Time</h4>
              <p className="text-sm font-semibold text-gray-800 mt-0.5">
                {new Date(job.workDate).toLocaleDateString()} at {job.startTime}
              </p>
              <p className="text-xs text-gray-500">Duration: {job.duration}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MapPin className="text-gray-400 mt-0.5" size={18} />
            <div>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Location</h4>
              <p className="text-sm font-semibold text-gray-800 mt-0.5">{job.location?.address}</p>
            </div>
          </div>
        </div>

        {/* Counterpart Info */}
        <div className="pt-6 border-t border-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wider mb-3">Contact Information</h3>
            {job.workerId && (
              <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-2xl">
                <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-orange-600">
                  <User size={20} />
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Assigned Worker</p>
                  <p className="text-sm font-semibold text-gray-800">{job.workerId.fullName || job.workerId.userId?.phone}</p>
                </div>
              </div>
            )}
          </div>
          
          {user?.role === "give2work" && job.status === "completed" && (
            <div className="shrink-0 self-start sm:self-center">
              <Button 
                onClick={() => setShowReviewForm(true)}
                className="bg-amber-400 hover:bg-amber-500 text-amber-950 font-bold shadow-lg shadow-amber-500/20"
              >
                <Star size={16} className="fill-amber-950" /> Rate Worker
              </Button>
            </div>
          )}
        </div>

        {/* Financial info */}
        <div className="pt-6 border-t border-gray-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center text-green-500">
              <Wallet size={24} />
            </div>
            <div>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Payment</h4>
              <p className="text-xs text-gray-500 mt-0.5 capitalize">
                Status: {job.paymentStatus?.replace(/_/g, " ") || "pending"}
                {job.paymentMethod ? ` (${job.paymentMethod.toUpperCase()})` : ""}
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-2xl font-black text-gray-900">₹{job.negotiatedPrice || job.budget}</span>
          </div>
        </div>

        {job.status === "completed" && (
          <PaymentSettlementCard
            job={job}
            onAcknowledged={(updated) => setJob((prev) => ({ ...prev, ...updated }))}
          />
        )}
      </div>

      {showReviewForm && (
        <ReviewForm
          jobId={job._id}
          workerName={job.workerId?.fullName || "Worker"}
          onClose={() => setShowReviewForm(false)}
          onSuccess={handleReviewSuccess}
        />
      )}
    </div>
  );
}
