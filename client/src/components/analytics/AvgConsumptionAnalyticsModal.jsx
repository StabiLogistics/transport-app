import React, { useState, useMemo } from "react";
import { X, TrendingUp, Truck, Users, Calendar } from "lucide-react";
import { FLEET_VEHICLES, normalizeKfz } from "../../utils/vehicles";
import { toCleanDate } from "../../utils/dateUtils";

export default function AvgConsumptionAnalyticsModal({
  driverShifts = [],
  vehicles = [],
  onClose,
}) {
  const [activeTab, setActiveTab] = useState("vehicles");
  const [viewMode, setViewMode] = useState("comparison");
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [selectedKfz, setSelectedKfz] = useState("all");

  // Combine DB KFZ vehicles with static FLEET_VEHICLES fallback
  const availableVehicles = useMemo(() => {
    const dbPlates = (vehicles || [])
      .map((v) => normalizeKfz(v.kennzeichen || v))
      .filter(Boolean);
    const shiftPlates = (driverShifts || [])
      .map((s) => normalizeKfz(s.kfz))
      .filter(Boolean);
    const merged = new Set([
      ...dbPlates,
      ...(FLEET_VEHICLES || []).map((v) => normalizeKfz(v)).filter(Boolean),
      ...shiftPlates,
    ]);
    return Array.from(merged).sort();
  }, [vehicles, driverShifts]);

  // Include shifts that have driven km OR refueling entries (from driver or co-driver)
  const validShifts = useMemo(
    () =>
      driverShifts
        .map((s) => ({ ...s, date: toCleanDate(s.date) }))
        .filter((s) => {
          const drove = s.drove_km || s.ankunft_km - s.abfahrt_km || 0;
          const liters = parseFloat(s.liters || 0);
          if (drove <= 0 && liters <= 0) return false;
          if (selectedKfz !== "all" && normalizeKfz(s.kfz) !== selectedKfz) {
            return false;
          }
          return true;
        }),
    [driverShifts, selectedKfz],
  );

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(
    now.getMonth() + 1,
  ).padStart(2, "0")}`;

  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthKey = `${lastMonthDate.getFullYear()}-${String(
    lastMonthDate.getMonth() + 1,
  ).padStart(2, "0")}`;

  const availableMonths = Array.from(
    new Set(
      validShifts
        .map((s) => (s.date ? String(s.date).slice(0, 7) : null))
        .filter(Boolean),
    ),
  )
    .sort()
    .reverse();

  const filteredShifts = validShifts.filter((s) => {
    if (selectedMonth === "all") return true;
    return s.date && String(s.date).startsWith(selectedMonth);
  });

  const thisMonthShifts = validShifts.filter(
    (s) => s.date && String(s.date).startsWith(currentMonthKey),
  );
  const lastMonthShifts = validShifts.filter(
    (s) => s.date && String(s.date).startsWith(lastMonthKey),
  );

  const aggregateConsumption = (shiftsList) => {
    const acc = {};
    if (activeTab === "vehicles") {
      const list = selectedKfz === "all" ? availableVehicles : [selectedKfz];
      list.forEach((plate) => {
        acc[plate] = {
          name: plate,
          totalKm: 0,
          totalLiters: 0,
          totalCost: 0,
          count: 0,
        };
      });
    }

    shiftsList.forEach((s) => {
      const key =
        activeTab === "vehicles"
          ? normalizeKfz(s.kfz) || "Unknown KFZ"
          : s.employee_name ||
            s.driver_name ||
            s.users?.name ||
            `Employee ID: ${s.employee_id}`;
      const drove = parseFloat(s.drove_km || s.ankunft_km - s.abfahrt_km || 0);
      const liters = parseFloat(s.liters || 0);
      const fuelCost = parseFloat(s.fuel_cost || 0);

      if (!acc[key])
        acc[key] = {
          name: key,
          totalKm: 0,
          totalLiters: 0,
          totalCost: 0,
          count: 0,
        };
      acc[key].totalKm += drove;
      acc[key].totalLiters += liters;
      acc[key].totalCost += fuelCost;
      acc[key].count += 1;
    });

    return acc;
  };

  const currentStats = aggregateConsumption(thisMonthShifts);
  const lastStats = aggregateConsumption(lastMonthShifts);
  const filteredStats = aggregateConsumption(filteredShifts);

  const calculateOverallAvg = (shifts) => {
    const totalKm = shifts.reduce(
      (acc, s) => acc + (s.drove_km || s.ankunft_km - s.abfahrt_km || 0),
      0,
    );
    const totalFuel = shifts.reduce(
      (acc, s) => acc + parseFloat(s.liters || 0),
      0,
    );
    return totalKm > 0 ? ((totalFuel / totalKm) * 100).toFixed(1) : "0.0";
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-emerald-600 rounded-xl text-white">
              <TrendingUp size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">
                Average Fuel Efficiency Analytics (L/100km & €/L)
              </h3>
              <p className="text-slate-400 text-xs">
                Kraftstoffverbrauch und Literpreise nach Fahrzeug oder
                Mitarbeiter (Fahrer & Beifahrer).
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

        <div className="p-4 bg-slate-900/60 border-b border-slate-700 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveTab("vehicles")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "vehicles"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Truck size={14} /> Pro Vehicle
            </button>
            <button
              onClick={() => setActiveTab("drivers")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "drivers"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Users size={14} /> Pro Employee
            </button>
            <select
              value={selectedKfz}
              onChange={(e) => setSelectedKfz(e.target.value)}
              className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="all">
                Alle Fahrzeuge ({availableVehicles.length})
              </option>
              {availableVehicles.map((plate) => (
                <option key={plate} value={plate}>
                  {plate}
                </option>
              ))}
            </select>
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
                Last vs. This Month
              </button>
              <button
                onClick={() => setViewMode("breakdown")}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                  viewMode === "breakdown"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Filtered Breakdown
              </button>
            </div>

            {viewMode === "breakdown" && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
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

        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {viewMode === "comparison" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <h4 className="font-bold text-white text-sm flex items-center gap-2">
                    <Calendar size={16} className="text-blue-400" /> Last Month
                    ({lastMonthKey})
                  </h4>
                  <span className="text-emerald-400 font-extrabold text-base">
                    {calculateOverallAvg(lastMonthShifts)} L/100km
                  </span>
                </div>

                <div className="py-4 space-y-4">
                  {Object.keys(lastStats).length === 0 ? (
                    <p className="text-slate-500 text-xs text-center py-4">
                      No data for last month.
                    </p>
                  ) : (
                    Object.values(lastStats).map((item) => {
                      const avg =
                        item.totalKm > 0
                          ? ((item.totalLiters / item.totalKm) * 100).toFixed(1)
                          : "0.0";
                      const pct = Math.min((parseFloat(avg) / 40) * 100, 100);
                      const pricePerL =
                        item.totalLiters > 0 && item.totalCost > 0
                          ? ` • €${(item.totalCost / item.totalLiters).toFixed(2)}/L`
                          : "";

                      return (
                        <div key={item.name} className="space-y-1">
                          <div className="flex justify-between text-xs text-slate-300">
                            <span>{item.name}</span>
                            <span className="font-semibold text-emerald-400">
                              {avg} L/100km{pricePerL}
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

              <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <h4 className="font-bold text-white text-sm flex items-center gap-2">
                    <Calendar size={16} className="text-emerald-400" /> This
                    Month ({currentMonthKey})
                  </h4>
                  <span className="text-emerald-400 font-extrabold text-base">
                    {calculateOverallAvg(thisMonthShifts)} L/100km
                  </span>
                </div>

                <div className="py-4 space-y-4">
                  {Object.keys(currentStats).length === 0 ? (
                    <p className="text-slate-500 text-xs text-center py-4">
                      No data for this month.
                    </p>
                  ) : (
                    Object.values(currentStats).map((item) => {
                      const avg =
                        item.totalKm > 0
                          ? ((item.totalLiters / item.totalKm) * 100).toFixed(1)
                          : "0.0";
                      const pct = Math.min((parseFloat(avg) / 40) * 100, 100);
                      const pricePerL =
                        item.totalLiters > 0 && item.totalCost > 0
                          ? ` • €${(item.totalCost / item.totalLiters).toFixed(2)}/L`
                          : "";

                      return (
                        <div key={item.name} className="space-y-1">
                          <div className="flex justify-between text-xs text-slate-300">
                            <span>{item.name}</span>
                            <span className="font-semibold text-emerald-400">
                              {avg} L/100km{pricePerL}
                            </span>
                          </div>
                          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-emerald-500 h-2 rounded-full"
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
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.values(filteredStats).length === 0 ? (
                <p className="text-slate-500 text-center col-span-2 py-6">
                  No consumption records found.
                </p>
              ) : (
                Object.values(filteredStats).map((item) => {
                  const avg =
                    item.totalKm > 0
                      ? ((item.totalLiters / item.totalKm) * 100).toFixed(1)
                      : "0.0";
                  const avgPricePerL =
                    item.totalLiters > 0 && item.totalCost > 0
                      ? (item.totalCost / item.totalLiters).toFixed(3)
                      : "0.000";

                  return (
                    <div
                      key={item.name}
                      className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col justify-between"
                    >
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="text-sm font-bold text-white">
                          {item.name}
                        </h4>
                        <span className="text-xs text-emerald-400 font-medium">
                          {item.count} shifts
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 bg-slate-800 p-2.5 rounded-lg text-center border border-slate-700">
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">
                            Total KM
                          </span>
                          <span className="text-xs font-bold text-white">
                            +{item.totalKm.toLocaleString()} km
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">
                            Total Fuel
                          </span>
                          <span className="text-xs font-bold text-amber-400">
                            {item.totalLiters.toFixed(1)} L
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">
                            Avg Rate
                          </span>
                          <span className="text-xs font-bold text-emerald-400">
                            {avg} L/100km
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">
                            Avg €/Liter
                          </span>
                          <span className="text-xs font-bold text-blue-300">
                            €{avgPricePerL}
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
