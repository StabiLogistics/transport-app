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

const formatShortDate = (ymd) => {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(y, m - 1, d).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const formatDateRangeLabel = (dates) => {
  if (!dates || dates.length === 0) return "Unbekanntes Datum";
  const sorted = [...new Set(dates.filter(Boolean))].sort();
  if (sorted.length === 1) return formatShortDate(sorted[0]);
  return `${formatShortDate(sorted[0])} – ${formatShortDate(
    sorted[sorted.length - 1],
  )}`;
};

export default function PendingLeaveKpiCard({ onRefreshSummary }) {
  const [pendingRequests, setPendingRequests] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [actionLoadingKey, setActionLoadingKey] = useState(null);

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

  // Group individual leave days into cohesive requests (same user + role + type + submission/request group)
  const groupedRequests = useMemo(() => {
    const groupsMap = new Map();

    pendingRequests.forEach((req) => {
      const requestDate =
        toCleanDate(req.created_at || req.requested_at) || "same-request";
      const leaveDate = toCleanDate(req.date);
      const userKey =
        req.employee_id || req.user_id || req.userName || "unknown";
      const roleKey = (req.role || "").toLowerCase();
      const typeKey = (req.shift_type || "urlaub").toLowerCase();
      const groupKey = `${userKey}__${roleKey}__${typeKey}__${requestDate}`;

      const itemIds =
        Array.isArray(req.ids) && req.ids.length > 0 ? req.ids : [req.id];

      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, {
          groupKey,
          primaryId: req.id,
          ids: [...itemIds],
          dates: leaveDate ? [leaveDate] : [],
          userName: req.userName,
          role: req.role,
          shift_type: req.shift_type,
          bemerkung: req.bemerkung || "",
          requestDate: requestDate !== "same-request" ? requestDate : null,
        });
      } else {
        const existing = groupsMap.get(groupKey);
        itemIds.forEach((id) => {
          if (!existing.ids.includes(id)) existing.ids.push(id);
        });
        if (leaveDate && !existing.dates.includes(leaveDate)) {
          existing.dates.push(leaveDate);
        }
        if (!existing.bemerkung && req.bemerkung) {
          existing.bemerkung = req.bemerkung;
        }
      }
    });

    return Array.from(groupsMap.values())
      .map((g) => ({
        ...g,
        dates: g.dates.sort(),
      }))
      .sort((a, b) => {
        const aDate = a.requestDate || a.dates[0] || "";
        const bDate = b.requestDate || b.dates[0] || "";
        return bDate.localeCompare(aDate);
      });
  }, [pendingRequests]);

  const handleAction = async (group, status) => {
    setActionLoadingKey(group.groupKey);
    try {
      const data = await approveLeave({
        shiftId: group.primaryId,
        ids: group.ids,
        role: group.role,
        status,
        table: group.shift_type === "krank" ? "sick_leaves" : "vacations",
      });

      if (data.success) {
        const idSet = new Set(group.ids);
        setPendingRequests((prev) =>
          prev.filter((item) => {
            if (idSet.has(item.id)) return false;
            if (
              Array.isArray(item.ids) &&
              item.ids.some((id) => idSet.has(id))
            ) {
              return false;
            }
            return true;
          }),
        );
        fetchPendingLeaves();
        if (typeof onRefreshSummary === "function") {
          onRefreshSummary();
        }
      }
    } catch (err) {
      console.error("Error updating approval status:", err);
    } finally {
      setActionLoadingKey(null);
    }
  };

  const requestCount = groupedRequests.length;

  return (
    <>
      <div
        onClick={() => setIsModalOpen(true)}
        className="bg-slate-800 border border-slate-700 hover:border-amber-500/50 rounded-2xl p-6 shadow-xl transition cursor-pointer flex items-center justify-between group"
      >
        <div className="flex items-center space-x-4">
          <div className="p-3.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-xl group-hover:scale-105 transition">
            <Clock
              size={28}
              className={requestCount > 0 ? "animate-pulse" : ""}
            />
          </div>
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
              Pending Leaves
            </p>
            <h3 className="text-3xl font-extrabold text-white mt-1">
              {requestCount}
            </h3>
            <p className="text-xs text-amber-400/90 font-medium mt-0.5">
              {requestCount === 1
                ? "1 request needs review"
                : `${requestCount} requests need review`}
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
                    Pending Leave Approvals
                  </h3>
                  <p className="text-slate-400 text-xs">
                    Review and approve or reject entire holiday or sick leave
                    requests at once.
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

            <div className="p-6 overflow-y-auto space-y-3 flex-1">
              {groupedRequests.length === 0 ? (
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
                groupedRequests.map((group) => {
                  const dayCount = group.dates.length;
                  const isLoading = actionLoadingKey === group.groupKey;

                  return (
                    <div
                      key={group.groupKey}
                      className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white text-sm">
                            {group.userName}
                          </span>
                          <span className="px-2 py-0.5 bg-slate-800 text-slate-400 rounded text-[10px] font-semibold border border-slate-700">
                            {group.role}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              group.shift_type === "urlaub"
                                ? "bg-amber-500/20 text-amber-400"
                                : "bg-red-500/20 text-red-400"
                            }`}
                          >
                            {group.shift_type === "urlaub" ? "Urlaub" : "Krank"}
                          </span>
                          <span className="px-2 py-0.5 bg-blue-500/15 text-blue-300 border border-blue-500/30 rounded text-[10px] font-semibold">
                            {dayCount} {dayCount === 1 ? "day" : "days"}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-200 font-medium pt-0.5">
                          <Calendar size={13} className="text-blue-400" />
                          <span>{formatDateRangeLabel(group.dates)}</span>
                        </div>

                        {group.requestDate && (
                          <p className="text-[11px] text-slate-500">
                            Requested on: {formatShortDate(group.requestDate)}
                          </p>
                        )}

                        {group.bemerkung && (
                          <p className="text-xs italic text-slate-400 pt-0.5">
                            "{group.bemerkung}"
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                        <button
                          onClick={() => handleAction(group, "approved")}
                          disabled={isLoading}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 shadow"
                        >
                          <CheckCircle2 size={14} />
                          <span>Approve All</span>
                        </button>
                        <button
                          onClick={() => handleAction(group, "rejected")}
                          disabled={isLoading}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 shadow"
                        >
                          <XCircle size={14} />
                          <span>Reject All</span>
                        </button>
                      </div>
                    </div>
                  );
                })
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
