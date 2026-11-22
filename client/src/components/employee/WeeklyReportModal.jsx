import React, { useState, useMemo, useEffect } from "react";
import { CalendarCheck, X, Info } from "lucide-react";
import { formatDate, toCleanDate } from "../../utils/dateUtils";
import { isFreeEntry, detectShiftCategory } from "../../utils/shiftUtils";

export default function WeeklyReportModal({
  isOpen,
  onClose,
  workWeekDays = [],
  rawShifts = [],
  loading,
  onSubmitReport,
}) {
  const [alreadySentQuestion, setAlreadySentQuestion] = useState(null);
  const [confirmEmptyStep, setConfirmEmptyStep] = useState(false);
  const [statusMap, setStatusMap] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    setAlreadySentQuestion(null);
    setConfirmEmptyStep(false);

    const initialMap = {};
    workWeekDays.forEach((dateStr) => {
      const existing = rawShifts.find(
        (s) =>
          !isFreeEntry(s) &&
          toCleanDate(s.date) === dateStr &&
          String(s.approval_status || "").toLowerCase() !== "rejected",
      );

      if (existing) {
        const cat = detectShiftCategory(existing);
        const isHoliday = cat === "urlaub";
        const isSick = cat === "krank";
        const isPending =
          (isHoliday || isSick) &&
          (!existing.approval_status ||
            String(existing.approval_status).toLowerCase() === "pending");

        initialMap[dateStr] = {
          status: isHoliday ? "urlaub" : isSick ? "krank" : "shift",
          data: existing,
          isPending,
          appliedLabel: isHoliday
            ? isPending
              ? "Urlaub beantragt (Ausstehend)"
              : "Urlaub genehmigt"
            : isSick
              ? isPending
                ? "Krankmeldung eingereicht (Ausstehend)"
                : "Krankmeldung genehmigt"
              : "Schicht erfasst",
        };
      } else {
        initialMap[dateStr] = {
          status: "",
          data: null,
          isPending: false,
          appliedLabel: "Nicht eingetragen (Leer)",
        };
      }
    });
    setStatusMap(initialMap);
  }, [isOpen, workWeekDays, rawShifts]);

  const unassignedWeekDays = useMemo(() => {
    return workWeekDays.filter((dateStr) => {
      const item = statusMap[dateStr];
      return !item?.data && !item?.status;
    });
  }, [workWeekDays, statusMap]);

  if (!isOpen) return null;

  const handleAttemptSubmit = () => {
    if (unassignedWeekDays.length > 0 && !confirmEmptyStep) {
      setConfirmEmptyStep(true);
      return;
    }
    onSubmitReport(statusMap);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="text-emerald-400" size={20} />
            <h3 className="text-base font-bold text-white">
              Wochenübersicht (Montag bis Freitag)
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {alreadySentQuestion === null ? (
          <div className="space-y-4 py-4 text-center">
            <p className="text-sm font-semibold text-white">
              Hast du die Schichtdetails für diese Woche bereits vollständig
              gesendet?
            </p>
            <div className="flex justify-center gap-4 pt-2">
              <button
                onClick={() => setAlreadySentQuestion("yes")}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Ja, bereits gesendet
              </button>
              <button
                onClick={() => setAlreadySentQuestion("no")}
                className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Nein / Jetzt prüfen
              </button>
            </div>
          </div>
        ) : alreadySentQuestion === "yes" ? (
          <div className="space-y-4 py-4 text-center">
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs">
              Vielen Dank! Deine Angaben für diesen Montag bis Freitag sind
              bereits erfasst.
            </div>
            <button
              onClick={onClose}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
            >
              Schließen
            </button>
          </div>
        ) : confirmEmptyStep ? (
          <div className="space-y-4 py-2">
            <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-xl space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-amber-300 text-sm">
                <Info size={18} />
                <span>Hinweis zu nicht eingetragenen Tagen</span>
              </div>
              <p className="text-slate-200 leading-relaxed">
                Folgende Tage sind noch <strong>nicht eingetragen</strong> und
                werden <strong>nicht an das Backend gesendet</strong>:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {unassignedWeekDays.map((d) => (
                  <span
                    key={d}
                    className="px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-lg font-bold text-amber-200"
                  >
                    {formatDate(d)}
                  </span>
                ))}
              </div>
              <p className="text-slate-300 pt-2 leading-relaxed">
                Diese leeren Tage werden{" "}
                <strong>
                  nicht als Schicht oder Arbeitsstunden für die Woche berechnet
                </strong>
                . Falls du an einem dieser Tage gearbeitet hast oder einen
                Eintrag ergänzen möchtest, füge ihn bitte direkt über das{" "}
                <strong>Schichterfassungsformular</strong> hinzu.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Zum Formular wechseln (Schicht nachtragen)
              </button>
              <button
                type="button"
                onClick={() => onSubmitReport(statusMap)}
                disabled={loading}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
              >
                {loading
                  ? "Wird gesendet..."
                  : "Verstanden, ohne diese Tage fortfahren"}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-400">
              Übersicht der Arbeitstage (Montag bis Freitag). Urlaubs- und
              Krankmeldungen werden als <strong>Anfrage (Ausstehend)</strong> an
              den Admin gesendet; leere Tage werden nicht als Schicht gezählt:
            </p>
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {workWeekDays.map((dateStr) => {
                const item = statusMap[dateStr] || {};
                return (
                  <div
                    key={dateStr}
                    className="bg-slate-800 border border-slate-700 p-3 rounded-xl flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-200">
                      {formatDate(dateStr)}
                    </span>
                    {item.data ? (
                      <span
                        className={`px-2.5 py-1 rounded font-semibold text-[11px] ${
                          item.isPending
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                            : "bg-emerald-500/20 text-emerald-400"
                        }`}
                      >
                        {item.appliedLabel}
                      </span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 text-[11px]">
                          Aktion:
                        </span>
                        <select
                          value={item.status || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStatusMap((prev) => ({
                              ...prev,
                              [dateStr]: { ...prev[dateStr], status: val },
                            }));
                          }}
                          className="bg-slate-900 border border-slate-700 text-xs text-white rounded-lg p-1.5 outline-none"
                        >
                          <option value="">
                            Nicht eingetragen (Leer lassen)
                          </option>
                          <option value="urlaub">
                            Urlaub beantragen (Admin-Anfrage)
                          </option>
                          <option value="krank">
                            Krankmeldung einreichen (Admin-Anfrage)
                          </option>
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              onClick={handleAttemptSubmit}
              disabled={loading}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
            >
              {loading
                ? "Sende Anfrage..."
                : "Wochenübersicht prüfen & Anfrage senden"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
