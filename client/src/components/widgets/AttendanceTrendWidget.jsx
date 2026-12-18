import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  BarChart3,
  Users,
  Calendar,
  Gauge,
  Fuel,
  Euro,
  TrendingUp,
  Clock,
  Truck,
} from "lucide-react";
import { FLEET_VEHICLES, normalizeKfz } from "../../utils/vehicles";
import { toCleanDate } from "../../utils/dateUtils";

const MONTH_NAMES = [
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

const FUEL_PRICE_PER_LITER = 1.75;

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5001/api";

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

export default function AttendanceTrendWidget({ vehicles = [] }) {
  const [loading, setLoading] = useState(false);
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [selectedKfz, setSelectedKfz] = useState("all");
  const [activeView, setActiveView] = useState("attendance");
  const [availableYears, setAvailableYears] = useState(() =>
    Array.from({ length: 6 }, (_, i) => currentYear + 1 - i),
  );
  const [vehicleList, setVehicleList] = useState(FLEET_VEHICLES);

  const [monthlyStats, setMonthlyStats] = useState([]);
  const [yearlyTotals, setYearlyTotals] = useState({
    holidays: 0,
    sickDays: 0,
    shifts: 0,
    kilometers: 0,
    liters: 0,
    cost: 0,
  });

  useEffect(() => {
    if (vehicles && vehicles.length > 0) {
      const plates = vehicles.map((v) =>
        typeof v === "string" ? v : v.kennzeichen,
      );
      setVehicleList(
        Array.from(new Set([...plates, ...FLEET_VEHICLES])).sort(),
      );
    }
  }, [vehicles]);

  const fetchYearlyTrends = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const [res, kfzRes] = await Promise.all([
        axios.get(`${API_BASE}/admin/attendance-summary`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios
          .get(`${API_BASE}/admin/kfz`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          .catch(() => null),
      ]);

      if (kfzRes?.data?.vehicles?.length > 0) {
        const dbPlates = kfzRes.data.vehicles.map((v) => v.kennzeichen);
        setVehicleList(
          Array.from(new Set([...dbPlates, ...FLEET_VEHICLES])).sort(),
        );
      }

      if (res.data.success) {
        const users = res.data.users || [];

        const yearSet = new Set(
          Array.from({ length: 6 }, (_, i) => currentYear + 1 - i),
        );

        const statsMap = Array.from({ length: 12 }, (_, i) => ({
          monthIndex: i,
          monthName: MONTH_NAMES[i],
          holidays: 0,
          sickDays: 0,
          shifts: 0,
          kilometers: 0,
          liters: 0,
          cost: 0,
        }));

        let totalH = 0;
        let totalS = 0;
        let totalSh = 0;
        let totalKm = 0;
        let totalL = 0;
        let totalC = 0;

        users.forEach((user) => {
          const shifts = user.allShifts || [];
          shifts.forEach((s) => {
            if (!s.date || isFreeEntry(s)) return;
            const cleanDate = toCleanDate(s.date);
            if (!cleanDate) return;

            const [yStr, mStr] = cleanDate.split("-");
            const yNum = parseInt(yStr, 10);
            if (!Number.isNaN(yNum)) {
              yearSet.add(yNum);
            }

            if (selectedKfz !== "all" && normalizeKfz(s.kfz) !== selectedKfz) {
              return;
            }

            if (yNum === parseInt(selectedYear, 10)) {
              const mIdx = parseInt(mStr, 10) - 1;
              if (mIdx >= 0 && mIdx < 12) {
                const remark = (s.bemerkung || "").toLowerCase();
                const tourStr = (s.tour || "").toLowerCase();
                const isHoliday =
                  s.shift_type === "urlaub" ||
                  tourStr.includes("urlaub") ||
                  remark.includes("urlaub") ||
                  remark.includes("holiday");
                const isSick =
                  s.shift_type === "krank" ||
                  tourStr.includes("krank") ||
                  remark.includes("krank") ||
                  remark.includes("sick");

                const km =
                  parseFloat(s.drove_km) ||
                  (s.ankunft_km && s.abfahrt_km
                    ? Math.max(
                        0,
                        parseFloat(s.ankunft_km) - parseFloat(s.abfahrt_km),
                      )
                    : 0);
                const liters = parseFloat(s.liters) || 0;
                const cost =
                  parseFloat(s.fuel_cost) > 0
                    ? parseFloat(s.fuel_cost)
                    : liters * FUEL_PRICE_PER_LITER;

                if (isHoliday) {
                  statsMap[mIdx].holidays += 1;
                  totalH += 1;
                } else if (isSick) {
                  statsMap[mIdx].sickDays += 1;
                  totalS += 1;
                } else {
                  statsMap[mIdx].shifts += 1;
                  totalSh += 1;
                }

                statsMap[mIdx].kilometers += km;
                statsMap[mIdx].liters += liters;
                statsMap[mIdx].cost += cost;

                totalKm += km;
                totalL += liters;
                totalC += cost;
              }
            }
          });
        });

        setAvailableYears(Array.from(yearSet).sort((a, b) => b - a));
        setMonthlyStats(statsMap);
        setYearlyTotals({
          holidays: totalH,
          sickDays: totalS,
          shifts: totalSh,
          kilometers: Math.round(totalKm),
          liters: Math.round(totalL),
          cost: Math.round(totalC),
        });
      }
    } catch (err) {
      console.error("Error loading attendance trends:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedYear, selectedKfz, currentYear]);

  useEffect(() => {
    fetchYearlyTrends();
  }, [fetchYearlyTrends]);

  const displayTotals =
    selectedMonth === "all"
      ? yearlyTotals
      : monthlyStats[selectedMonth] || {
          holidays: 0,
          sickDays: 0,
          shifts: 0,
          kilometers: 0,
          liters: 0,
          cost: 0,
        };

  const getMaxVal = () => {
    if (monthlyStats.length === 0) return 10;
    if (activeView === "attendance") {
      return Math.max(
        ...monthlyStats.map((m) => Math.max(m.holidays, m.sickDays, m.shifts)),
        10,
      );
    } else if (activeView === "kilometers") {
      return Math.max(...monthlyStats.map((m) => m.kilometers), 100);
    } else if (activeView === "fuel") {
      return Math.max(...monthlyStats.map((m) => m.liters), 50);
    } else {
      return Math.max(...monthlyStats.map((m) => m.cost), 100);
    }
  };

  const maxVal = getMaxVal();

  return (
    <div className="bg-slate-800 border border-slate-700/80 rounded-2xl p-6 shadow-2xl space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-700 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-12 h-12 flex items-center justify-center bg-teal-500/10 text-teal-400 border border-teal-500/20 rounded-full shadow-inner">
            <BarChart3 size={24} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white tracking-wide">
              Fuhrparkmanagement
            </h3>
            <p className="text-slate-400 text-xs">
              {selectedMonth === "all"
                ? `Aufschlüsselung für das Gesamtjahr ${selectedYear}.`
                : `Anzeige spezifischer Kennzahlen für ${MONTH_NAMES[selectedMonth]} ${selectedYear}.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 shadow-sm">
            <Truck size={14} className="text-teal-400" />
            <select
              value={selectedKfz}
              onChange={(e) => setSelectedKfz(e.target.value)}
              className="bg-transparent text-white focus:outline-none cursor-pointer font-semibold"
            >
              <option value="all" className="bg-slate-900">
                Alle Fahrzeuge ({vehicleList.length})
              </option>
              {vehicleList.map((plate) => (
                <option key={plate} value={plate} className="bg-slate-900">
                  {plate}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 shadow-sm">
            <Clock size={14} className="text-teal-400" />
            <select
              value={selectedMonth}
              onChange={(e) =>
                setSelectedMonth(
                  e.target.value === "all"
                    ? "all"
                    : parseInt(e.target.value, 10),
                )
              }
              className="bg-transparent text-white focus:outline-none cursor-pointer font-semibold"
            >
              <option value="all" className="bg-slate-900">
                Gesamtes Jahr (All Year)
              </option>
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx} className="bg-slate-900">
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 shadow-sm">
            <Calendar size={14} className="text-teal-400" />
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="bg-transparent text-white focus:outline-none cursor-pointer font-semibold"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr} className="bg-slate-900">
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => setActiveView("attendance")}
          className={`bg-slate-900/90 border rounded-2xl p-4 flex items-center gap-4 cursor-pointer transition shadow-lg ${
            activeView === "attendance"
              ? "border-teal-500 ring-2 ring-teal-500/30 bg-slate-900 shadow-teal-500/10"
              : "border-slate-700/80 hover:border-slate-600"
          }`}
        >
          <div className="w-12 h-12 flex items-center justify-center bg-blue-500/10 text-blue-400 rounded-full border border-blue-500/20 shadow-inner">
            <Users size={22} />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium">
              {selectedMonth === "all"
                ? `Shifts (${selectedYear})`
                : `Shifts (${MONTH_NAMES[selectedMonth]})`}
            </p>
            <h4 className="text-xl font-extrabold text-white">
              {displayTotals.shifts}
            </h4>
          </div>
        </div>

        <div
          onClick={() => setActiveView("kilometers")}
          className={`bg-slate-900/90 border rounded-2xl p-4 flex items-center gap-4 cursor-pointer transition shadow-lg ${
            activeView === "kilometers"
              ? "border-teal-500 ring-2 ring-teal-500/30 bg-slate-900 shadow-teal-500/10"
              : "border-slate-700/80 hover:border-slate-600"
          }`}
        >
          <div className="w-12 h-12 flex items-center justify-center bg-teal-500/10 text-teal-400 rounded-full border border-teal-500/20 shadow-inner">
            <Gauge size={22} />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium">
              Total Kilometers
            </p>
            <h4 className="text-xl font-extrabold text-teal-400">
              {(displayTotals.kilometers || 0).toLocaleString()} km
            </h4>
          </div>
        </div>

        <div
          onClick={() => setActiveView("fuel")}
          className={`bg-slate-900/90 border rounded-2xl p-4 flex items-center gap-4 cursor-pointer transition shadow-lg ${
            activeView === "fuel"
              ? "border-teal-500 ring-2 ring-teal-500/30 bg-slate-900 shadow-teal-500/10"
              : "border-slate-700/80 hover:border-slate-600"
          }`}
        >
          <div className="w-12 h-12 flex items-center justify-center bg-amber-500/10 text-amber-400 rounded-full border border-amber-500/20 shadow-inner">
            <Fuel size={22} />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium">Fuel Consumed</p>
            <h4 className="text-xl font-extrabold text-amber-400">
              {(displayTotals.liters || 0).toLocaleString()} L
            </h4>
          </div>
        </div>

        <div
          onClick={() => setActiveView("cost")}
          className={`bg-slate-900/90 border rounded-2xl p-4 flex items-center gap-4 cursor-pointer transition shadow-lg ${
            activeView === "cost"
              ? "border-teal-500 ring-2 ring-teal-500/30 bg-slate-900 shadow-teal-500/10"
              : "border-slate-700/80 hover:border-slate-600"
          }`}
        >
          <div className="w-12 h-12 flex items-center justify-center bg-emerald-500/10 text-emerald-400 rounded-full border border-emerald-500/20 shadow-inner">
            <Euro size={22} />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium">Est. Fuel Cost</p>
            <h4 className="text-xl font-extrabold text-emerald-400">
              € {(displayTotals.cost || 0).toLocaleString()}
            </h4>
          </div>
        </div>
      </div>

      <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-5 shadow-inner">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-teal-400" />
            <span className="font-semibold text-slate-200 text-sm capitalize">
              {activeView === "attendance" &&
                "Monthly Shifts & Leave Breakdown"}
              {activeView === "kilometers" && "Monthly Total Kilometers Driven"}
              {activeView === "fuel" && "Monthly Fuel Consumption (Liters)"}
              {activeView === "cost" && "Monthly Estimated Fuel Cost (€)"}
            </span>
          </div>

          {activeView === "attendance" ? (
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-blue-500 rounded-full"></span>{" "}
                Shifts
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-amber-500 rounded-full"></span>{" "}
                Urlaub
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-red-500 rounded-full"></span>{" "}
                Krank
              </span>
            </div>
          ) : (
            <div className="text-xs text-teal-400 font-medium bg-teal-500/10 px-3 py-1 rounded-full border border-teal-500/20 shadow-sm">
              Click KPI cards above to switch metric views
            </div>
          )}
        </div>

        <div className="h-48 flex items-end justify-between gap-2 pt-6 border-b border-slate-800 pb-2">
          {monthlyStats.map((m, idx) => {
            const isSelectedMonth =
              selectedMonth !== "all" && selectedMonth === idx;

            return (
              <div
                key={m.monthName}
                onClick={() => setSelectedMonth(idx)}
                className={`flex-1 flex flex-col items-center h-full justify-end group relative cursor-pointer transition p-1 rounded-xl ${
                  isSelectedMonth
                    ? "bg-teal-500/10 border border-teal-500/30"
                    : "hover:bg-slate-800/40"
                }`}
                title={`Click to filter by ${m.monthName}`}
              >
                <div className="absolute -top-14 bg-slate-800 text-white text-[10px] rounded-xl px-3 py-1.5 opacity-0 group-hover:opacity-100 transition pointer-events-none shadow-2xl border border-slate-700 z-10 whitespace-nowrap">
                  <strong>
                    {m.monthName} {selectedYear}
                  </strong>{" "}
                  (Click to view)
                  <br />
                  {activeView === "attendance" &&
                    `${m.shifts} Shifts | ${m.holidays} Urlaub | ${m.sickDays} Krank`}
                  {activeView === "kilometers" &&
                    `${m.kilometers.toLocaleString()} km`}
                  {activeView === "fuel" &&
                    `${m.liters.toLocaleString()} Liters`}
                  {activeView === "cost" && `€ ${m.cost.toLocaleString()}`}
                </div>

                <div className="w-full flex items-end justify-center gap-0.5 h-full">
                  {activeView === "attendance" && (
                    <>
                      <div
                        style={{
                          height: `${Math.max(
                            Math.round((m.shifts / maxVal) * 100),
                            m.shifts > 0 ? 4 : 0,
                          )}%`,
                        }}
                        className="w-1.5 sm:w-2 bg-blue-500/80 hover:bg-blue-400 rounded-t transition"
                      ></div>
                      <div
                        style={{
                          height: `${Math.max(
                            Math.round((m.holidays / maxVal) * 100),
                            m.holidays > 0 ? 6 : 0,
                          )}%`,
                        }}
                        className="w-1.5 sm:w-2 bg-amber-500 hover:bg-amber-400 rounded-t transition"
                      ></div>
                      <div
                        style={{
                          height: `${Math.max(
                            Math.round((m.sickDays / maxVal) * 100),
                            m.sickDays > 0 ? 6 : 0,
                          )}%`,
                        }}
                        className="w-1.5 sm:w-2 bg-red-500 hover:bg-red-400 rounded-t transition"
                      ></div>
                    </>
                  )}

                  {activeView === "kilometers" && (
                    <div
                      style={{
                        height: `${Math.max(
                          Math.round((m.kilometers / maxVal) * 100),
                          m.kilometers > 0 ? 6 : 0,
                        )}%`,
                      }}
                      className="w-full sm:w-3.5 bg-teal-500 hover:bg-teal-400 rounded-t-full transition shadow-sm"
                    ></div>
                  )}

                  {activeView === "fuel" && (
                    <div
                      style={{
                        height: `${Math.max(
                          Math.round((m.liters / maxVal) * 100),
                          m.liters > 0 ? 6 : 0,
                        )}%`,
                      }}
                      className="w-full sm:w-3.5 bg-amber-500 hover:bg-amber-400 rounded-t-full transition shadow-sm"
                    ></div>
                  )}

                  {activeView === "cost" && (
                    <div
                      style={{
                        height: `${Math.max(
                          Math.round((m.cost / maxVal) * 100),
                          m.cost > 0 ? 6 : 0,
                        )}%`,
                      }}
                      className="w-full sm:w-3.5 bg-emerald-500 hover:bg-emerald-400 rounded-t-full transition shadow-sm"
                    ></div>
                  )}
                </div>

                <span
                  className={`text-[11px] font-medium mt-2 ${
                    isSelectedMonth
                      ? "text-teal-400 font-bold"
                      : "text-slate-400"
                  }`}
                >
                  {m.monthName.slice(0, 3)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
