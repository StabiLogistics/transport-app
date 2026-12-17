import React, { useState, useEffect, useMemo } from "react";
import {
  Clock,
  CheckCircle2,
  XCircle,
  Calendar,
  ChevronRight,
  X,
} from "lucide-react";
import { getPendingLeaves, approveLeave } from "../../api/adminApi";
import { toCleanDate } from "../../utils/dateUtils";

const formatGroupDateLabel = (ymd) => {
  if (!ymd) return "Unbekanntes Datum";
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(y, m - 1, d).toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

export default function PendingLeaveKpiCard({ onRefreshSummary }) {
  const [pendingRequests, setPendingRequests] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const fetchPendingLeaves = async () => {
    try {
      const data = await getPendingLeaves();
      if (data.success) {
        setPendingRequests(data.pendingRequests || []);
      }
    } catch (err) {
      console.error("Error fetching pending leaves:", err);
    }
  };

  useEffect(() => {
    fetchPendingLeaves();
  }, []);

  const handleAction = async (req, status) => {
    setActionLoadingId(req.id);
    try {
      const data = await approveLeave({
        shiftId: req.id,
        ids: req.ids || [req.id],
        role: req.role,
        status,
        table: req.shift_type === "krank" ? "sick_leaves" : "vacations",
      });

      if (data.success) {
        setPendingRequests((prev) => prev.filter((item) => item.id !== req.id));
        fetchPendingLeaves();
        if (typeof onRefreshSummary === "function") {
          onRefreshSummary();
        }
      }
    } catch (err) {
      console.error("Error updating approval status:", err);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Group pending leave requests by request date (created_at -> fallback to date)
  const groupedByRequestDate = useMemo(() => {
    const groupsMap = new Map();

    pendingRequests.forEach((req) => {
      const rawRequestDate = req.created_at || req.requested_at || req.date;
      const cleanReqDate = toCleanDate(rawRequestDate) || "unknown";

      if (!groupsMap.has(cleanReqDate)) {
        groupsMap.set(cleanReqDate, {
          dateKey: cleanReqDate,
          label: formatGroupDateLabel(cleanReqDate),
          items: [],
        });
      }
      groupsMap.get(cleanReqDate).items.push(req);
    });

    return Array.from(groupsMap.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey),
    );
  }, [pendingRequests]);

  const count = pendingRequests.length;

  return (
    <>
      <div
        onClick={() => setIsModalOpen(true)}
        className="bg-slate-800 border border-slate-700 hover:border-amber-500/50 rounded-2xl p-6 shadow-xl transition cursor-pointer flex items-center justify-between group"
      >
        <div className="flex items-center space-x-4">
          <div className="p-3.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-xl group-hover:scale-105 transition">
            <Clock size={28} className={count > 0 ? "animate-pulse" : ""} />
          </div>
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
              Pending Leaves
            </p>
            <h3 className="text-3xl font-extrabold text-white mt-1">{count}</h3>
            <p className="text-xs text-amber-400/90 font-medium mt-0.5">
              {count === 1
                ? "1 request needs review"
                : `${count} requests need review`}
            </p>
          </div>
        </div>

        <div className="p-2 bg-slate-900/60 rounded-xl text-slate-400 group-hover:text-white group-hover:bg-slate-700 transition">
          <ChevronRight size={20} />
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg">
                  <Clock size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Pending Leave Approvals (Grouped by Request Date)
                  </h3>
                  <p className="text-slate-400 text-xs">
                    Review and authorize staff holiday or sick leave requests.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {groupedByRequestDate.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
                  <CheckCircle2
                    size={40}
                    className="text-emerald-500/50 mb-2"
                  />
                  <p className="text-sm font-medium text-slate-400">
                    All caught up!
                  </p>
                  <p className="text-xs text-slate-500">
                    No pending leave requests at the moment.
                  </p>
                </div>
              ) : (
                groupedByRequestDate.map((group) => (
                  <div key={group.dateKey} className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-700/80 pb-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                        <Calendar size={13} />
                        Request Date: {group.label}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400 bg-slate-900 px-2.5 py-0.5 rounded-full border border-slate-700">
                        {group.items.length}{" "}
                        {group.items.length === 1 ? "request" : "requests"}
                      </span>
                    </div>

                    {group.items.map((req) => (
                      <div
                        key={`${req.shift_type}-${req.id}`}
                        className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-white text-sm">
                              {req.userName}
                            </span>
                            <span className="px-2 py-0.5 bg-slate-800 text-slate-400 rounded text-[10px] font-semibold border border-slate-700">
                              {req.role}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                req.shift_type === "urlaub"
                                  ? "bg-amber-500/20 text-amber-400"
                                  : "bg-red-500/20 text-red-400"
                              }`}
                            >
                              {req.shift_type === "urlaub" ? "Urlaub" : "Krank"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-slate-300 font-medium pt-1">
                            <Calendar size={13} className="text-blue-400" />
                            <span>
                              Leave Date:{" "}
                              {formatGroupDateLabel(toCleanDate(req.date))}
                            </span>
                          </div>

                          {req.bemerkung && (
                            <p className="text-xs italic text-slate-400 pt-0.5">
                              "{req.bemerkung}"
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                          <button
                            onClick={() => handleAction(req, "approved")}
                            disabled={actionLoadingId === req.id}
                            className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 shadow"
                          >
                            <CheckCircle2 size={14} />
                            <span>Approve</span>
                          </button>
                          <button
                            onClick={() => handleAction(req, "rejected")}
                            disabled={actionLoadingId === req.id}
                            className="flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 shadow"
                          >
                            <XCircle size={14} />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 bg-slate-900 border-t border-slate-700 text-right">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm font-medium transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
