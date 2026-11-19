import React, { useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Truck,
  X,
  Palmtree,
  Stethoscope,
} from "lucide-react";

const isFreeEntry = (item) => {
  if (!item) return false;
  const type = (item.shift_type || "").trim().toLowerCase();
  const tour = (item.tour || "").trim().toLowerCase();
  const remark = (item.bemerkung || "").trim().toLowerCase();

  return (
    type === "frei" ||
    type === "free" ||
    tour === "frei" ||
    tour === "free" ||
    tour === "nicht geplant" ||
    remark === "frei"
  );
};

export default function ShiftCalendarWidget({ shifts = [] }) {
  const [currentDate, setCurrentDate] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [activeModalDay, setActiveModalDay] = useState(null);

  const { year: currentYear, month: currentMonth } = currentDate;

  const getRawDateKey = (dateInput) => {
    if (!dateInput) return null;
    const str = String(dateInput);
    if (str.length >= 10 && str.includes("-")) {
      return str.substring(0, 10);
    }
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  // Build lookup map of shifts by raw date key (excluding rejected & "Frei" entries)
  const shiftsMap = {};
  if (Array.isArray(shifts)) {
    shifts.forEach((item) => {
      if (!item || !item.date || isFreeEntry(item)) return;
      if (String(item.approval_status || "").toLowerCase() === "rejected")
        return;

      const key = getRawDateKey(item.date);
      if (key) {
        if (!shiftsMap[key]) shiftsMap[key] = [];
        shiftsMap[key].push(item);
      }
    });
  }

  const handlePrevMonth = () => {
    setCurrentDate((prev) => {
      if (prev.month === 0) {
        return { year: prev.year - 1, month: 11 };
      }
      return { ...prev, month: prev.month - 1 };
    });
  };

  const handleNextMonth = () => {
    setCurrentDate((prev) => {
      if (prev.month === 11) {
        return { year: prev.year + 1, month: 0 };
      }
      return { ...prev, month: prev.month + 1 };
    });
  };

  const firstDayOfWeek =
    (new Date(currentYear, currentMonth, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const monthNames = [
    "Januar",
    "Februar",
    "März",
    "April",
    "Mai",
    "Juni",
    "Juli",
    "August",
    "September",
    "Oktober",
    "November",
    "Dezember",
  ];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl text-white my-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <CalendarIcon size={18} className="text-blue-400" />
          <h3 className="font-bold text-sm tracking-wide">
            {monthNames[currentMonth]} {currentYear}
          </h3>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 transition cursor-pointer"
            title="Vorheriger Monat"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 transition cursor-pointer"
            title="Nächster Monat"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4 text-[11px] text-slate-400 mb-3 pb-2 border-b border-slate-800 font-medium">
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-blue-500"></span> Schicht
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-500"></span> Urlaub
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-red-500"></span> Krank
        </span>
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400 mb-2">
        <span>Mo</span>
        <span>Di</span>
        <span>Mi</span>
        <span>Do</span>
        <span>Fr</span>
        <span>Sa</span>
        <span>So</span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div key={`spacer-${i}`} />
        ))}

        {Array.from({ length: daysInMonth }).map((_, index) => {
          const dayNum = index + 1;
          const formattedDay = String(dayNum).padStart(2, "0");
          const formattedMonth = String(currentMonth + 1).padStart(2, "0");
          const dateKey = `${currentYear}-${formattedMonth}-${formattedDay}`;

          const dayShifts = shiftsMap[dateKey] || [];
          const hasEntries = dayShifts.length > 0;

          let cellStyle = "bg-slate-800/40 text-slate-400 hover:bg-slate-800";
          let indicatorColor = null;

          if (hasEntries) {
            const shift = dayShifts[0];
            const remark = (shift.bemerkung || "").toLowerCase();
            const tour = (shift.tour || "").toLowerCase();
            const isHoliday =
              shift.shift_type === "urlaub" ||
              tour.includes("urlaub") ||
              remark.includes("urlaub");
            const isSick =
              shift.shift_type === "krank" ||
              tour.includes("krank") ||
              remark.includes("krank");

            if (isHoliday) {
              cellStyle =
                "bg-amber-500/20 border border-amber-500/40 text-amber-200 font-bold hover:bg-amber-500/30 cursor-pointer shadow-sm";
              indicatorColor = "bg-amber-400";
            } else if (isSick) {
              cellStyle =
                "bg-red-500/20 border border-red-500/40 text-red-200 font-bold hover:bg-red-500/30 cursor-pointer shadow-sm";
              indicatorColor = "bg-red-400";
            } else {
              cellStyle =
                "bg-blue-500/20 border border-blue-500/40 text-blue-200 font-bold hover:bg-blue-500/30 cursor-pointer shadow-sm";
              indicatorColor = "bg-blue-400";
            }
          }

          return (
            <div
              key={dateKey}
              onClick={() => {
                if (hasEntries) {
                  setActiveModalDay({ date: dateKey, shifts: dayShifts });
                }
              }}
              className={`h-10 rounded-xl flex flex-col items-center justify-center transition relative ${cellStyle}`}
            >
              <span className="text-xs">{dayNum}</span>
              {indicatorColor && (
                <span
                  className={`w-1.5 h-1.5 rounded-full mt-1 ${indicatorColor}`}
                />
              )}
              {dayShifts.length > 1 && (
                <span className="absolute top-1 right-1 bg-slate-900 text-[9px] font-extrabold px-1 rounded-full text-slate-300">
                  {dayShifts.length}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {activeModalDay && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setActiveModalDay(null)}
        >
          <div
            className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-5 text-left text-xs space-y-4 relative text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveModalDay(null)}
              className="absolute top-4 right-4 p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <CalendarIcon size={16} className="text-blue-400" />
              <h4 className="font-bold text-white text-sm">
                Einträge für den{" "}
                {activeModalDay.date.split("-").reverse().join(".")}
              </h4>
            </div>

            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {activeModalDay.shifts.map((s, idx) => {
                const remark = (s.bemerkung || "").toLowerCase();
                const tour = (s.tour || "").toLowerCase();
                const isHoliday =
                  s.shift_type === "urlaub" ||
                  tour.includes("urlaub") ||
                  remark.includes("urlaub");
                const isSick =
                  s.shift_type === "krank" ||
                  tour.includes("krank") ||
                  remark.includes("krank");
                const statusLower = (s.approval_status || "").toLowerCase();

                return (
                  <div
                    key={s.id || idx}
                    className="bg-slate-800/80 border border-slate-700 rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-white flex items-center gap-1.5">
                        {isHoliday ? (
                          <span className="text-amber-400 flex items-center gap-1">
                            <Palmtree size={14} /> Urlaub
                          </span>
                        ) : isSick ? (
                          <span className="text-red-400 flex items-center gap-1">
                            <Stethoscope size={14} /> Krankmeldung
                          </span>
                        ) : (
                          <span className="text-blue-400 flex items-center gap-1">
                            <Truck size={14} /> {s.tour || "Schicht"}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(isHoliday || isSick) && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                              statusLower === "approved"
                                ? "bg-emerald-500/20 text-emerald-400"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {statusLower === "approved"
                              ? "Genehmigt"
                              : "Ausstehend"}
                          </span>
                        )}
                        <span className="text-[10px] bg-slate-900 px-2 py-0.5 rounded text-slate-400 font-mono">
                          {s.role_played || "driver"}
                        </span>
                      </div>
                    </div>

                    {!isHoliday &&
                      !isSick &&
                      s.shift_start &&
                      s.shift_start !== "00:00" && (
                        <div className="flex items-center gap-1.5 text-slate-300 font-medium">
                          <Clock size={13} className="text-slate-400" />
                          <span>
                            {s.shift_start} - {s.shift_end} ({s.kfz || "N/A"})
                          </span>
                        </div>
                      )}

                    {s.bemerkung && (
                      <p className="bg-slate-900/60 p-2 rounded-lg italic text-slate-300 border border-slate-800">
                        "{s.bemerkung}"
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setActiveModalDay(null)}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl transition cursor-pointer"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
