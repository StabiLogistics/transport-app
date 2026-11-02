import React, { useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Truck,
  FileText,
  X,
} from "lucide-react";

export default function ShiftCalendarWidget({ shifts = [] }) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [activeModalShift, setActiveModalShift] = useState(null);

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  // FIX: Force dates stored as ~22:00 UTC (or raw ISO strings) onto the intended day
  const getNormalizedDateKey = (dateInput) => {
    if (!dateInput) return null;

    // Parse incoming date
    let dateObj = new Date(dateInput);

    // If parsing fails (e.g. plain "2026-10-20" string), parse directly
    if (isNaN(dateObj.getTime())) {
      const parts = String(dateInput).substring(0, 10).split("-");
      if (parts.length === 3) return `${parts[0]}-${parts[1]}-${parts[2]}`;
      return null;
    }

    // ADD 12 HOURS to bump late-night UTC timestamps (e.g., 19th at 22:00 UTC)
    // cleanly into the intended local day (20th)
    const correctedTime = new Date(dateObj.getTime() + 12 * 60 * 60 * 1000);

    const year = correctedTime.getUTCFullYear();
    const month = String(correctedTime.getUTCMonth() + 1).padStart(2, "0");
    const day = String(correctedTime.getUTCDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  // Build mapping dictionary
  const shiftsByDate = {};
  if (Array.isArray(shifts)) {
    shifts.forEach((item) => {
      if (!item || !item.date) return;
      if (String(item.approval_status || "").toLowerCase() === "rejected")
        return;

      const key = getNormalizedDateKey(item.date);
      if (key) {
        if (!shiftsByDate[key]) shiftsByDate[key] = [];
        shiftsByDate[key].push(item);
      }
    });
  }

  // Month navigation
  const handlePrevMonth = () =>
    setCurrentDate(new Date(currentYear, currentMonth - 1, 1));
  const handleNextMonth = () =>
    setCurrentDate(new Date(currentYear, currentMonth + 1, 1));

  // Calendar math using pure UTC to avoid local clock drift
  const firstDayOfMonthUTC = new Date(Date.UTC(currentYear, currentMonth, 1));
  const startingDayOfWeek = (firstDayOfMonthUTC.getUTCDay() + 6) % 7; // Monday = 0
  const daysInCurrentMonth = new Date(
    Date.UTC(currentYear, currentMonth + 1, 0),
  ).getUTCDate();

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
      {/* Header Controls */}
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
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 transition cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Legend Indicator Bar */}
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

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400 mb-2">
        <span>Mo</span>
        <span>Di</span>
        <span>Mi</span>
        <span>Do</span>
        <span>Fr</span>
        <span>Sa</span>
        <span>So</span>
      </div>

      {/* Days Grid Matrix */}
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
        {/* Empty cells for offset alignment */}
        {Array.from({ length: startingDayOfWeek }).map((_, i) => (
          <div key={`spacer-${i}`} />
        ))}

        {/* Month Days */}
        {Array.from({ length: daysInCurrentMonth }).map((_, index) => {
          const dayNum = index + 1;
          const formattedDay = String(dayNum).padStart(2, "0");
          const formattedMonth = String(currentMonth + 1).padStart(2, "0");
          const dateKey = `${currentYear}-${formattedMonth}-${formattedDay}`;

          const dayEntryList = shiftsByDate[dateKey] || [];
          const shift = dayEntryList[0];

          let style = "bg-slate-800/40 text-slate-400 hover:bg-slate-800";
          let dotColor = null;

          if (shift) {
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
              style =
                "bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold hover:bg-amber-500/30 cursor-pointer";
              dotColor = "bg-amber-400";
            } else if (isSick) {
              style =
                "bg-red-500/20 border border-red-500/40 text-red-300 font-bold hover:bg-red-500/30 cursor-pointer";
              dotColor = "bg-red-400";
            } else {
              style =
                "bg-blue-500/20 border border-blue-500/40 text-blue-300 font-bold hover:bg-blue-500/30 cursor-pointer";
              dotColor = "bg-blue-400";
            }
          }

          return (
            <div
              key={dateKey}
              onClick={() => {
                if (shift) {
                  setActiveModalShift({ ...shift, formattedDate: dateKey });
                }
              }}
              className={`h-9 rounded-xl flex flex-col items-center justify-center transition ${style}`}
            >
              <span>{dayNum}</span>
              {dotColor && (
                <span className={`w-1 h-1 rounded-full mt-0.5 ${dotColor}`} />
              )}
            </div>
          );
        })}
      </div>

      {/* Details Modal */}
      {activeModalShift && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={() => setActiveModalShift(null)}
        >
          <div
            className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl shadow-2xl p-5 text-left text-xs space-y-3 relative text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveModalShift(null)}
              className="absolute top-4 right-4 p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg transition"
            >
              <X size={16} />
            </button>

            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <CalendarIcon size={16} className="text-blue-400" />
              <h4 className="font-bold text-white text-sm">
                Details für {activeModalShift.formattedDate}
              </h4>
            </div>

            <div className="space-y-2 text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Typ:</span>
                <span className="font-bold uppercase bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                  {activeModalShift.shift_type ||
                    activeModalShift.tour ||
                    "Regulär"}
                </span>
              </div>

              {activeModalShift.shift_start &&
                activeModalShift.shift_start !== "00:00" && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Clock size={12} /> Arbeitszeit:
                    </span>
                    <span className="font-semibold text-white">
                      {activeModalShift.shift_start} -{" "}
                      {activeModalShift.shift_end}
                    </span>
                  </div>
                )}

              {activeModalShift.tour && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Truck size={12} /> Tour / KFZ:
                  </span>
                  <span className="font-semibold text-white">
                    {activeModalShift.tour} ({activeModalShift.kfz || "N/A"})
                  </span>
                </div>
              )}

              {activeModalShift.bemerkung && (
                <div className="pt-2 border-t border-slate-800">
                  <span className="text-slate-400 flex items-center gap-1 mb-1">
                    <FileText size={12} /> Bemerkung:
                  </span>
                  <p className="bg-slate-800/80 p-2 rounded-lg text-slate-300 italic border border-slate-700/50">
                    "{activeModalShift.bemerkung}"
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveModalShift(null)}
              className="w-full mt-3 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl transition cursor-pointer"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
