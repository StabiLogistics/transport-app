import React from "react";
import { AlertTriangle } from "lucide-react";
import { formatDate } from "../../utils/dateUtils";

export default function DuplicateShiftModal({
  isOpen,
  duplicates = [],
  onCancel,
  onConfirm,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-amber-500/50 w-full max-w-lg rounded-2xl shadow-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
            <AlertTriangle size={22} />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">
              Eintrag für dieses Datum bereits vorhanden!
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Du hast für dieses Datum bereits eine Schicht, einen Urlaub oder
              eine Krankmeldung eingetragen. Bist du sicher, dass du trotzdem
              einen weiteren Eintrag speichern möchtest?
            </p>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 space-y-2 max-h-48 overflow-y-auto">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
            Bereits erfasste Einträge ({duplicates.length}):
          </span>
          {duplicates.map((item, idx) => {
            const isHoliday = item.shift_type === "urlaub";
            const isSick = item.shift_type === "krank";
            return (
              <div
                key={item.id || idx}
                className="flex items-center justify-between text-xs bg-slate-800/90 border border-slate-700/70 px-3 py-2 rounded-lg"
              >
                <div>
                  <span className="font-bold text-white">
                    {formatDate(item.date)}
                  </span>
                  <span className="text-slate-400 ml-2">
                    {isHoliday
                      ? "Urlaub"
                      : isSick
                        ? "Krankmeldung"
                        : `${item.tour || "Schicht"} (${
                            item.role_played || "driver"
                          })`}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-amber-300">
                  {!isHoliday && !isSick && item.shift_start
                    ? `${item.shift_start} - ${item.shift_end}`
                    : item.approval_status || "Ausstehend"}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-700">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-extrabold transition cursor-pointer shadow"
          >
            Ja, ich bin sicher (Trotzdem speichern)
          </button>
        </div>
      </div>
    </div>
  );
}
