import { useState, useEffect } from "react";
import { User, Star, Briefcase, RefreshCw, Search, Calendar, MessageSquare, Navigation, Eye, BadgeCheck } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import api from "../../api/axios.js";
import Button from "../../components/common/Button.jsx";
import { resolveProfileImageUrl } from "../../utils/imageUrl.js";

export default function HiredTeam() {
  const [workers, setWorkers] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchTeam = async () => {
      try {
        // Fetch all jobs for this employer and include accepted, started, and completed hires
        const res = await api.get("/jobs");
        const jobs = res.data?.data?.jobs || [];
        const hiredJobs = jobs.filter((j) =>
          ["accepted", "started", "completed"].includes(j.status)
        );

        const workerMap = new Map();
        hiredJobs.forEach((job) => {
          const wp =
            job.workerProfile ||
            (typeof job.workerId === "object" ? job.workerId : null);
          const key =
            wp?.id ||
            wp?._id ||
            job.workerUserId ||
            (typeof job.workerId === "string" ? job.workerId : null);
          if (!key) return;

          const actualHiredDate = job.acceptedAt || job.workDate || job.createdAt;
          const profileObj = wp || {
            id: key,
            _id: key,
            userId: job.workerUserId,
            fullName: "Hired Worker",
          };

          if (!workerMap.has(key)) {
            workerMap.set(key, {
              key,
              profile: profileObj,
              lastJobId: job.id || job._id,
              lastJobTitle: job.title || "Work Ticket",
              lastJobStatus: job.status,
              lastJobBudget: job.negotiatedPrice || job.budget || 0,
              hiredDate: actualHiredDate,
              hiredHistory: [
                {
                  jobId: job.id || job._id,
                  title: job.title,
                  date: actualHiredDate,
                  status: job.status,
                  amount: job.negotiatedPrice || job.budget || 0,
                },
              ],
              totalHired: 1,
            });
          } else {
            const entry = workerMap.get(key);
            entry.totalHired += 1;
            entry.hiredHistory.push({
              jobId: job.id || job._id,
              title: job.title,
              date: actualHiredDate,
              status: job.status,
              amount: job.negotiatedPrice || job.budget || 0,
            });
            // Keep the most recent hire date on top
            if (new Date(actualHiredDate) > new Date(entry.hiredDate)) {
              entry.hiredDate = actualHiredDate;
              entry.lastJobId = job.id || job._id;
              entry.lastJobTitle = job.title || "Work Ticket";
              entry.lastJobStatus = job.status;
              entry.lastJobBudget = job.negotiatedPrice || job.budget || 0;
            }
          }
        });

        setWorkers(
          Array.from(workerMap.values()).sort(
            (a, b) => new Date(b.hiredDate) - new Date(a.hiredDate)
          )
        );
      } catch (error) {
        console.error(error);
        toast.error("Failed to load your hired workers");
      } finally {
        setIsLoading(false);
      }
    };
    fetchTeam();
  }, []);

  const handleRehire = (profile) => {
    const workerId = profile?.id || profile?._id;
    navigate("/employer/hire", {
      state: { worker: { ...profile, id: workerId, _id: workerId } },
    });
  };

  const filteredWorkers = workers.filter((w) => {
    const q = searchQuery.toLowerCase();
    return (
      !q ||
      w.profile?.fullName?.toLowerCase().includes(q) ||
      w.profile?.primarySkill?.name?.toLowerCase().includes(q) ||
      w.lastJobTitle?.toLowerCase().includes(q)
    );
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 font-sans">My Hired Workers</h1>
          <p className="text-gray-500 text-sm mt-1">
            All workers you have booked ({workers.length}), with actual hired dates & instant rehire.
          </p>
        </div>
        <Button onClick={() => navigate("/employer/search")} size="sm" className="bg-blue-600 hover:bg-blue-700 shrink-0">
          Find New Worker
        </Button>
      </div>

      {/* Search */}
      {workers.length > 0 && (
        <div className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by worker name, skill, or job title..."
            className="w-full pl-11 pr-4 py-3 bg-white border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-semibold text-gray-800 shadow-sm"
          />
        </div>
      )}

      {filteredWorkers.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-gray-100">
          <div className="text-5xl mb-4">👥</div>
          <h3 className="text-xl font-bold text-gray-900 mb-1">
            {workers.length === 0 ? "No Hired Workers Yet" : "No results found"}
          </h3>
          <p className="text-gray-500 text-sm max-w-xs mx-auto">
            {workers.length === 0
              ? "Once a worker accepts your booking, they appear here with their hired date."
              : "Try a different search term."}
          </p>
          {workers.length === 0 && (
            <Button className="mt-5" onClick={() => navigate("/employer/search")}>
              Find Workers
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredWorkers.map(({ key, profile, lastJobId, lastJobTitle, lastJobStatus, lastJobBudget, hiredDate, totalHired }) => {
            const avatarUrl = resolveProfileImageUrl(profile.photoUrl || profile.photo?.url);
            const profileId = profile.id || profile._id || key;
            const formattedDate = hiredDate
              ? new Date(hiredDate).toLocaleString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "—";

            return (
              <div
                key={key}
                className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  {/* Worker Info */}
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center overflow-hidden text-orange-600 font-black text-xl shrink-0">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={profile.fullName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        profile.fullName?.slice(0, 2)?.toUpperCase() || <User size={24} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="font-bold text-gray-900 truncate text-base">{profile.fullName || "Worker"}</h3>
                          {(profile.verificationStatus === "verified" || profile.badges?.includes("Verified Worker")) && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold shrink-0" title="Admin Verified Worker">
                              <BadgeCheck size={11} /> Verified
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 ${
                            lastJobStatus === "completed"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {lastJobStatus}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-xs text-gray-500">
                        <Star size={12} className="fill-amber-400 text-amber-400" />
                        <span className="font-bold text-gray-700">{(profile.avgRating || 0).toFixed(1)}</span>
                        <span>·</span>
                        <span className="font-semibold text-blue-600 truncate">
                          {profile.primarySkill?.name || "Skilled Worker"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actual Hired Date & Last Work Details */}
                  <div className="bg-gray-50 rounded-2xl p-3.5 space-y-2 border border-gray-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-500 flex items-center gap-1 font-medium">
                        <Calendar size={13} className="text-orange-500" /> Hired On
                      </span>
                      <span className="font-bold text-gray-900">{formattedDate}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-500 flex items-center gap-1 font-medium">
                        <Briefcase size={13} className="text-blue-500" /> Latest Job
                      </span>
                      <span className="font-bold text-gray-800 truncate max-w-[150px]">{lastJobTitle}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-gray-200/70">
                      <span className="text-gray-500">Times Hired: <strong className="text-gray-900">{totalHired}</strong></span>
                      <span className="font-black text-emerald-700">₹{lastJobBudget}</span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <Button
                      fullWidth
                      size="sm"
                      onClick={() => handleRehire(profile)}
                      className="bg-orange-500 hover:bg-orange-600"
                    >
                      <RefreshCw size={14} /> Rehire
                    </Button>
                    {["accepted", "started"].includes(lastJobStatus) ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => navigate(`/employer/jobs/track/${lastJobId}`)}
                        className="border-blue-300 text-blue-600 hover:bg-blue-50 shrink-0"
                      >
                        <Navigation size={14} /> Track
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(`/employer/worker/${profileId}`)}
                        className="border border-gray-200 text-gray-700 shrink-0"
                      >
                        <Eye size={14} /> Profile
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        navigate("/employer/chat", {
                          state: { participantId: profile.userId || key },
                        })
                      }
                      className="p-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-blue-50 hover:text-blue-600 transition-colors shrink-0"
                      title="Chat Worker"
                    >
                      <MessageSquare size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
