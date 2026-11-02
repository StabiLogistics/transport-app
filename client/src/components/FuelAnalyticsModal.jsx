import React, { useState } from "react";
import {
  X,
  Fuel,
  Truck,
  Users,
  Calendar,
  Filter,
  PieChart,
} from "lucide-react";

const DEFAULT_FUEL_PRICE_PER_LITER = 1.75;

export default function FuelAnalyticsModal({ driverShifts, onClose }) {
  const [activeTab, setActiveTab] = useState("vehicles"); // 'vehicles' | 'drivers'
  const [viewMode, setViewMode] = useState("comparison"); // 'comparison' | 'breakdown'
  const [selectedMonth, setSelectedMonth] = useState("all");

  const fuelShifts = driverShifts.filter((s) => parseFloat(s.liters || 0) > 0);

  // Helper to get current and last month keys (YYYY-MM)
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthKey = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, "0")}`;

  // Available months for dropdown
  const availableMonths = Array.from(
    new Set(
      fuelShifts
        .map((s) => (s.date ? s.date.slice(0, 7) : null))
        .filter(Boolean),
    ),
  )
    .sort()
    .reverse();

  // Filtered shifts based on dropdown
  const filteredShifts = fuelShifts.filter((s) => {
    if (selectedMonth === "all") return true;
    return s.date && s.date.startsWith(selectedMonth);
  });

  // Last month vs This month shifts for comparison charts
  const thisMonthShifts = fuelShifts.filter(
    (s) => s.date && s.date.startsWith(currentMonthKey),
  );
  const lastMonthShifts = fuelShifts.filter(
    (s) => s.date && s.date.startsWith(lastMonthKey),
  );

  // Helper to aggregate data by key (vehicle or driver)
  const aggregateData = (shiftsList) => {
    return shiftsList.reduce((acc, s) => {
      const key =
        activeTab === "vehicles"
          ? s.kfz || "Unknown KFZ"
          : s.driver_name || s.users?.name || `Driver ID: ${s.driver_id}`;
      const liters = parseFloat(s.liters || 0);
      const cost = s.fuel_cost
        ? parseFloat(s.fuel_cost)
        : liters * DEFAULT_FUEL_PRICE_PER_LITER;

      if (!acc[key]) acc[key] = { name: key, liters: 0, cost: 0, count: 0 };
      acc[key].liters += liters;
      acc[key].cost += cost;
      acc[key].count += 1;
      return acc;
    }, {});
  };

  const currentStats = aggregateData(thisMonthShifts);
  const lastStats = aggregateData(lastMonthShifts);
  const filteredStats = aggregateData(filteredShifts);

  const totalThisMonth = thisMonthShifts.reduce(
    (sum, s) => sum + parseFloat(s.liters || 0),
    0,
  );
  const totalLastMonth = lastMonthShifts.reduce(
    (sum, s) => sum + parseFloat(s.liters || 0),
    0,
  );

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-amber-600 rounded-xl text-white">
              <Fuel size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">
                Fuel Consumption Analytics & Comparison
              </h3>
              <p className="text-slate-400 text-xs">
                Compare monthly fuel efficiency and expenditure per vehicle or
                driver.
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

        {/* View Mode & Tab Controls */}
        <div className="p-4 bg-slate-900/60 border-b border-slate-700 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("vehicles")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "vehicles"
                  ? "bg-amber-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Truck size={14} /> Pro Vehicle
            </button>
            <button
              onClick={() => setActiveTab("drivers")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "drivers"
                  ? "bg-amber-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Users size={14} /> Pro Driver
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex bg-slate-800 rounded-lg p-1 border border-slate-700">
              <button
                onClick={() => setViewMode("comparison")}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                  viewMode === "comparison"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Last vs. This Month Diagrams
              </button>
              <button
                onClick={() => setViewMode("breakdown")}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                  viewMode === "breakdown"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Filtered Period Breakdown
              </button>
            </div>

            {viewMode === "breakdown" && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="all">All Time Records</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Modal Body Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {viewMode === "comparison" ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Last Month Circle / Card Diagram */}
                <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
                  <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                    <h4 className="font-bold text-white text-sm flex items-center gap-2">
                      <Calendar size={16} className="text-blue-400" /> Last
                      Month ({lastMonthKey})
                    </h4>
                    <span className="text-amber-400 font-extrabold text-base">
                      {totalLastMonth.toFixed(1)} L
                    </span>
                  </div>

                  <div className="py-4 space-y-3">
                    {Object.keys(lastStats).length === 0 ? (
                      <p className="text-slate-500 text-xs text-center py-4">
                        No records for last month.
                      </p>
                    ) : (
                      Object.values(lastStats).map((item) => {
                        const pct =
                          totalLastMonth > 0
                            ? (item.liters / totalLastMonth) * 100
                            : 0;
                        return (
                          <div key={item.name} className="space-y-1">
                            <div className="flex justify-between text-xs text-slate-300">
                              <span>{item.name}</span>
                              <span className="font-semibold text-amber-400">
                                {item.liters.toFixed(1)} L ({pct.toFixed(0)}%)
                              </span>
                            </div>
                            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                              <div
                                className="bg-blue-500 h-2 rounded-full"
                                style={{ width: `${pct}%` }}
                              ></div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* This Month Circle / Card Diagram */}
                <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
                  <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                    <h4 className="font-bold text-white text-sm flex items-center gap-2">
                      <Calendar size={16} className="text-amber-400" /> This
                      Month ({currentMonthKey})
                    </h4>
                    <span className="text-amber-400 font-extrabold text-base">
                      {totalThisMonth.toFixed(1)} L
                    </span>
                  </div>

                  <div className="py-4 space-y-3">
                    {Object.keys(currentStats).length === 0 ? (
                      <p className="text-slate-500 text-xs text-center py-4">
                        No records for this month.
                      </p>
                    ) : (
                      Object.values(currentStats).map((item) => {
                        const pct =
                          totalThisMonth > 0
                            ? (item.liters / totalThisMonth) * 100
                            : 0;
                        return (
                          <div key={item.name} className="space-y-1">
                            <div className="flex justify-between text-xs text-slate-300">
                              <span>{item.name}</span>
                              <span className="font-semibold text-amber-400">
                                {item.liters.toFixed(1)} L ({pct.toFixed(0)}%)
                              </span>
                            </div>
                            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                              <div
                                className="bg-amber-500 h-2 rounded-full"
                                style={{ width: `${pct}%` }}
                              ></div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.values(filteredStats).length === 0 ? (
                <p className="text-slate-500 text-center col-span-2 py-6">
                  No records found for selected period.
                </p>
              ) : (
                Object.values(filteredStats).map((item) => (
                  <div
                    key={item.name}
                    className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col justify-between"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="text-sm font-bold text-white">
                        {item.name}
                      </h4>
                      <span className="text-xs text-amber-400 font-medium">
                        {item.count} logs
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 bg-slate-800 p-2.5 rounded-lg text-center">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase block">
                          Liters
                        </span>
                        <span className="text-sm font-bold text-amber-400">
                          {item.liters.toFixed(1)} L
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase block">
                          Est. Cost
                        </span>
                        <span className="text-sm font-bold text-emerald-400">
                          €{item.cost.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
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
