import React, { useState } from "react";
import { Download, X, Calendar, List, Clock, MapPin } from "lucide-react";
import ShiftCalendarWidget from "../widgets/ShiftCalendarWidget";
import {
  isFreeEntry,
  detectShiftCategory,
  calculateShiftHours,
  groupContiguousShifts,
} from "../../utils/shiftUtils";

export default function UserShiftDetailModal({
  selectedUserDetail,
  onClose,
  onExportUserCSV,
  onApprovalAction,
  updatingStatusId,
}) {
  const [inspectModalTab, setInspectModalTab] = useState("calendar");

  if (!selectedUserDetail) return null;

  const { user, stats } = selectedUserDetail;
  const cleanShifts = (stats.periodShifts || []).filter((s) => !isFreeEntry(s));

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-white">
        <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold flex items-center gap-2">
              {user.name}
            </h3>
            <p className="text-slate-400 text-xs mt-0.5">
              Rolle: {user.role} | Monatsstunden:{" "}
              <strong className="text-blue-400">
                {stats.monthlyHours} Std.
              </strong>{" "}
              | Resturlaub:{" "}
              <span className="text-emerald-400 font-bold">
                {stats.remainingYearly} Tage
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onExportUserCSV(user, stats)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition cursor-pointer shadow"
              title="Einzelnen Mitarbeiter-Export herunterladen"
            >
              <Download size={14} />
              <span>CSV Export</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="p-4 bg-slate-900/60 border-b border-slate-700 flex items-center justify-start gap-2 text-xs">
          <button
            type="button"
            onClick={() => setInspectModalTab("calendar")}
            className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
              inspectModalTab === "calendar"
                ? "bg-blue-600 text-white shadow-md"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
            }`}
          >
            <Calendar size={15} /> Visueller Kalender
          </button>
          <button
            type="button"
            onClick={() => setInspectModalTab("list")}
            className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
              inspectModalTab === "list"
                ? "bg-blue-600 text-white shadow-md"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
            }`}
          >
            <List size={15} /> Listenansicht (Gruppiert)
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-3 flex-1">
          {inspectModalTab === "calendar" ? (
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700/60">
              <h4 className="text-xs font-bold text-slate-400 mb-2 uppercase tracking-wider">
                Anwesenheitsübersicht (Klick auf ein Datum für Details)
              </h4>
              <ShiftCalendarWidget shifts={cleanShifts} />
            </div>
          ) : cleanShifts.length === 0 ? (
            <p className="text-slate-500 text-center py-8 text-xs">
              Keine Einträge für diesen Zeitraum gefunden.
            </p>
          ) : (
            groupContiguousShifts(cleanShifts).map((s, idx) => {
              const cat = detectShiftCategory(s);
              const isHoliday = cat === "urlaub";
              const isSick = cat === "krank";
              const statusLower = (s.approval_status || "").toLowerCase();
              const isPending =
                (isHoliday || isSick) &&
                (!statusLower || statusLower === "pending");
              const shiftHours = calculateShiftHours(s);
              const groupIds = s.isGroup
                ? (s.groupItems || []).map((g) => g.id).filter(Boolean)
                : [s.id];

              const handleGroupApproval = (status) => {
                groupIds.forEach((id) =>
                  onApprovalAction(id, user.role, status),
                );
              };

              return (
                <div
                  key={`${s.id || idx}-${s.date || idx}`}
                  className={`p-4 rounded-xl border text-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${
                    isHoliday
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                      : isSick
                        ? "bg-red-500/10 border-red-500/30 text-red-300"
                        : "bg-slate-900 border-slate-700 text-slate-200"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-white flex items-center gap-1 text-xs">
                        <Calendar size={13} /> {s.displayDate}
                      </span>
                      {isHoliday && (
                        <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded text-[10px] font-bold">
                          URLAUB
                        </span>
                      )}
                      {isSick && (
                        <span className="px-2 py-0.5 bg-red-500/20 text-red-400 rounded text-[10px] font-bold">
                          KRANKMELDUNG
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          statusLower === "approved"
                            ? "bg-emerald-500/20 text-emerald-400"
                            : statusLower === "rejected"
                              ? "bg-red-500/20 text-red-400"
                              : "bg-yellow-500/20 text-yellow-400 animate-pulse"
                        }`}
                      >
                        {statusLower === "approved"
                          ? "Approved"
                          : statusLower === "rejected"
                            ? "Rejected"
                            : isHoliday || isSick
                              ? "Pending"
                              : "Approved"}
                      </span>
                    </div>

                    {!isHoliday && !isSick && (
                      <div className="text-xs text-slate-400 flex items-center gap-3 pt-1">
                        <span className="flex items-center gap-1 font-medium text-blue-300">
                          <Clock size={12} /> {s.shift_start} - {s.shift_end} (
                          {shiftHours} Std.)
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin size={12} /> Tour: {s.tour}
                        </span>
                      </div>
                    )}

                    {s.bemerkung && (
                      <p className="text-xs italic text-slate-300 pt-1">
                        "{s.bemerkung}"
                      </p>
                    )}
                  </div>

                  {isPending && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleGroupApproval("approved")}
                        disabled={groupIds.includes(updatingStatusId)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        Genehmigen
                      </button>
                      <button
                        onClick={() => handleGroupApproval("rejected")}
                        disabled={groupIds.includes(updatingStatusId)}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        Ablehnen
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="p-4 bg-slate-900 border-t border-slate-700 text-right">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm font-medium transition cursor-pointer"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
