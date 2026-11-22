import React, { useState, useMemo } from "react";
import { FileText, X, Clock } from "lucide-react";
import { toCleanDate } from "../../utils/dateUtils";
import {
  isFreeEntry,
  detectShiftCategory,
  calculateShiftHours,
  groupContiguousShifts,
} from "../../utils/shiftUtils";

export default function EmployeeHistoryModal({
  isOpen,
  onClose,
  rawShifts = [],
}) {
  const [historyFilter, setHistoryFilter] = useState("all");
  const [selectedMonth, setSelectedMonth] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(
      2,
      "0",
    )}`,
  );

  const groupedHistoryShifts = useMemo(() => {
    const filtered = rawShifts.filter((s) => {
      if (isFreeEntry(s)) return false;
      const dateStr = toCleanDate(s.date);
      if (!dateStr) return false;
      if (selectedMonth && !dateStr.startsWith(selectedMonth)) return false;

      const cat = detectShiftCategory(s);
      if (historyFilter === "urlaub" && cat !== "urlaub") return false;
      if (historyFilter === "krank" && cat !== "krank") return false;
      if (historyFilter === "regulär" && cat !== "regulär") return false;

      return true;
    });

    return groupContiguousShifts(filtered);
  }, [rawShifts, historyFilter, selectedMonth]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="text-blue-400" size={20} />
            <h3 className="text-base font-bold text-white">
              Eintrags- & Urlaubshistorie
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-800/80 p-3 rounded-xl border border-slate-700/80">
          <div className="flex items-center gap-2">
            {[
              {
                id: "all",
                label: "Alle",
                activeClass: "bg-slate-100 text-slate-950 font-bold",
                idleClass: "bg-slate-900 text-slate-400 hover:text-white",
              },
              {
                id: "regulär",
                label: "Shifts",
                activeClass: "bg-blue-600 text-white font-bold",
                idleClass: "bg-blue-950/60 text-blue-300",
              },
              {
                id: "urlaub",
                label: "Urlaub",
                activeClass: "bg-amber-500 text-slate-950 font-bold",
                idleClass: "bg-amber-950/40 text-amber-300",
              },
              {
                id: "krank",
                label: "Krank",
                activeClass: "bg-red-500 text-white font-bold",
                idleClass: "bg-red-950/40 text-red-300",
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHistoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  historyFilter === tab.id ? tab.activeClass : tab.idleClass
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white outline-none"
          />
        </div>

        <div className="overflow-y-auto flex-1 space-y-3 pr-1">
          {groupedHistoryShifts.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              Keine Einträge für diese Filterkombination gefunden.
            </div>
          ) : (
            groupedHistoryShifts.map((shift, idx) => {
              const cat = detectShiftCategory(shift);
              const isLeave = cat === "urlaub" || cat === "krank";
              const hours = calculateShiftHours(shift);
              const statusLower = (shift.approval_status || "").toLowerCase();

              return (
                <div
                  key={shift.id || idx}
                  className="bg-slate-800/90 border border-slate-700/80 p-4 rounded-xl space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-bold text-blue-300 text-sm">
                        {shift.displayDate}
                      </span>
                      <span className="px-2 py-0.5 bg-slate-900 text-slate-300 border border-slate-700 rounded text-[11px] font-medium">
                        Rolle: {shift.role_played || "Driver"}
                      </span>
                    </div>

                    {!isLeave && (
                      <div className="flex items-center gap-2 text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg">
                        <Clock size={13} />
                        <span>
                          {shift.shift_start || "--:--"} -{" "}
                          {shift.shift_end || "--:--"}
                        </span>
                        <span className="text-slate-400 font-normal">
                          ({hours} Std)
                        </span>
                      </div>
                    )}
                  </div>

                  {!isLeave ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1 text-slate-300 border-t border-slate-700/50 mt-2">
                      <div>
                        <span className="text-slate-500 block text-[10px]">
                          Tour
                        </span>
                        <span className="font-medium text-white">
                          {shift.tour}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">
                          KFZ
                        </span>
                        <span className="font-medium text-white">
                          {shift.kfz}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">
                          KM
                        </span>
                        <span className="font-medium text-white">
                          {shift.drove_km
                            ? `${shift.drove_km} km`
                            : `${shift.abfahrt_km || 0} - ${
                                shift.ankunft_km || 0
                              }`}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">
                          Tanken
                        </span>
                        <span className="font-medium text-white">
                          {Number(shift.liters) > 0
                            ? `${shift.liters} L${
                                Number(shift.fuel_cost) > 0
                                  ? ` (€ ${Number(shift.fuel_cost).toFixed(2)})`
                                  : ""
                              }${
                                Number(shift.tanken_km) > 0
                                  ? ` @ ${shift.tanken_km} km`
                                  : ""
                              }`
                            : "Nein"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-1 text-slate-300 border-t border-slate-700/50 mt-2 flex items-center justify-between">
                      <span className="font-semibold text-amber-300">
                        {shift.tour || shift.shift_type.toUpperCase()}
                      </span>
                      <span className="text-slate-400">
                        Status:{" "}
                        <strong
                          className={
                            statusLower === "approved"
                              ? "text-emerald-400"
                              : statusLower === "rejected"
                                ? "text-red-400"
                                : "text-amber-300"
                          }
                        >
                          {statusLower === "approved"
                            ? "Genehmigt"
                            : statusLower === "rejected"
                              ? "Abgelehnt"
                              : "Ausstehend (Admin-Prüfung)"}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
