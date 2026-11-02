import React, { useState } from "react";
import { X, Gauge, Calendar, Filter, TrendingUp } from "lucide-react";

const formatDate = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

export default function DrivenAnalyticsModal({ driverShifts, onClose }) {
  const [viewMode, setViewMode] = useState("months"); // 'months' | 'custom'
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Helper to get total km and fuel from a list of shifts
  const calculateTotals = (shifts) => {
    const totalKm = shifts.reduce(
      (acc, s) => acc + (s.drove_km || s.ankunft_km - s.abfahrt_km || 0),
      0,
    );
    const totalFuel = shifts.reduce(
      (acc, s) => acc + parseFloat(s.liters || 0),
      0,
    );
    return {
      totalKm,
      totalFuel: totalFuel.toFixed(1),
      count: shifts.length,
      avgConsumption:
        totalKm > 0 ? ((totalFuel / totalKm) * 100).toFixed(1) : 0,
    };
  };

  // Group shifts by Year-Month (e.g. "2026-10" -> "Oktober 2026")
  const monthlyData = driverShifts.reduce((acc, shift) => {
    if (!shift.date) return acc;
    const dateObj = new Date(shift.date);
    const yearMonthKey = `${dateObj.getFullYear()}-${String(
      dateObj.getMonth() + 1,
    ).padStart(2, "0")}`;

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
    const label = `${monthNames[dateObj.getMonth()]} ${dateObj.getFullYear()}`;

    if (!acc[yearMonthKey]) {
      acc[yearMonthKey] = { label, shifts: [] };
    }
    acc[yearMonthKey].shifts.push(shift);
    return acc;
  }, {});

  // Sort months descending (newest first)
  const sortedMonths = Object.keys(monthlyData).sort().reverse();

  // Filtered shifts for custom date range
  const customFilteredShifts = driverShifts.filter((shift) => {
    if (!startDate || !endDate || !shift.date) return true;
    const shiftDate = shift.date.split("T")[0];
    return shiftDate >= startDate && shiftDate <= endDate;
  });

  const customTotals = calculateTotals(customFilteredShifts);

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-blue-600 rounded-xl text-white">
              <Gauge size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">
                Driven Kilometers Analytics
              </h3>
              <p className="text-slate-400 text-xs">
                Inspect company mileage by month, week, or custom date ranges.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Filter Navigation Tabs */}
        <div className="flex border-b border-slate-700 bg-slate-800/90 px-6 py-3 gap-3">
          <button
            onClick={() => setViewMode("months")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === "months"
                ? "bg-blue-600 text-white shadow"
                : "bg-slate-700 text-slate-300 hover:bg-slate-600"
            }`}
          >
            Monthly Breakdown
          </button>
          <button
            onClick={() => setViewMode("custom")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === "custom"
                ? "bg-blue-600 text-white shadow"
                : "bg-slate-700 text-slate-300 hover:bg-slate-600"
            }`}
          >
            Custom Date Range
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {viewMode === "custom" && (
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700 space-y-4">
              <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                <Filter size={16} className="text-blue-400" /> Filter by Date
                Range
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              {startDate && endDate && (
                <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4 flex justify-between items-center text-sm">
                  <div>
                    <span className="text-slate-400 text-xs block">
                      Range Total:
                    </span>
                    <span className="text-white font-bold text-lg">
                      {customTotals.totalKm.toLocaleString()} km
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-xs block">
                      Shifts Count:
                    </span>
                    <span className="text-white font-semibold">
                      {customTotals.count} shifts
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-xs block">
                      Total Fuel:
                    </span>
                    <span className="text-amber-400 font-semibold">
                      {customTotals.totalFuel} L
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Monthly Breakdown Cards */}
          {viewMode === "months" && (
            <div className="space-y-4">
              {sortedMonths.length === 0 ? (
                <p className="text-center text-slate-500 py-6">
                  No shift records available.
                </p>
              ) : (
                sortedMonths.map((key) => {
                  const monthGroup = monthlyData[key];
                  const stats = calculateTotals(monthGroup.shifts);
                  return (
                    <div
                      key={key}
                      className="bg-slate-900 border border-slate-700/80 rounded-xl p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-blue-500/50 transition"
                    >
                      <div className="space-y-1">
                        <h4 className="text-base font-bold text-white flex items-center gap-2">
                          <Calendar size={16} className="text-blue-400" />{" "}
                          {monthGroup.label}
                        </h4>
                        <p className="text-xs text-slate-400">
                          Total Shifts Recorded:{" "}
                          <span className="text-white font-medium">
                            {stats.count}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-4 bg-slate-800 px-4 py-2.5 rounded-xl border border-slate-700 text-sm">
                        <div>
                          <span className="text-slate-400 text-xs block">
                            Driven KM:
                          </span>
                          <span className="font-extrabold text-emerald-400 text-base">
                            +{stats.totalKm.toLocaleString()} km
                          </span>
                        </div>
                        <div className="border-l border-slate-700 pl-4">
                          <span className="text-slate-400 text-xs block">
                            Fuel Consumed:
                          </span>
                          <span className="font-bold text-amber-400">
                            {stats.totalFuel} L
                          </span>
                        </div>
                        <div className="border-l border-slate-700 pl-4 hidden md:block">
                          <span className="text-slate-400 text-xs block">
                            Avg:
                          </span>
                          <span className="font-medium text-slate-200">
                            {stats.avgConsumption} L/100km
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-900 border-t border-slate-700 text-right">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm font-medium transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
