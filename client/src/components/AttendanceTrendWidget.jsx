import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  BarChart3,
  Palmtree,
  Stethoscope,
  Users,
  Calendar,
  Gauge,
  Fuel,
  Euro,
  TrendingUp,
  Clock,
} from "lucide-react";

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

const FUEL_PRICE_PER_LITER = 1.75; // Average estimated fuel cost in € per liter

export default function AttendanceTrendWidget() {
  const [loading, setLoading] = useState(false);
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState("all"); // 'all' or 0-11
  const [activeView, setActiveView] = useState("attendance"); // 'attendance' | 'kilometers' | 'fuel' | 'cost'

  const [monthlyStats, setMonthlyStats] = useState([]);
  const [yearlyTotals, setYearlyTotals] = useState({
    holidays: 0,
    sickDays: 0,
    shifts: 0,
    kilometers: 0,
    liters: 0,
    cost: 0,
  });

  // Generate dynamic year list (current year down to 4 years prior)
  const availableYears = Array.from({ length: 5 }, (_, i) => currentYear - i);

  const fetchYearlyTrends = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(
        "http://localhost:5001/api/admin/attendance-summary",
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (res.data.success) {
        const users = res.data.users || [];

        // Initialize 12 months array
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
            if (!s.date) return;
            const [y, m] = s.date.split("-");
            if (parseInt(y, 10) === parseInt(selectedYear, 10)) {
              const mIdx = parseInt(m, 10) - 1;
              if (mIdx >= 0 && mIdx < 12) {
                const remark = (s.bemerkung || "").toLowerCase();
                const isHoliday =
                  s.tour === "Urlaub" ||
                  remark.includes("urlaub") ||
                  remark.includes("holiday");
                const isSick =
                  s.tour === "Krankmeldung" ||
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
                const cost = liters * FUEL_PRICE_PER_LITER;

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
  }, [selectedYear]);

  useEffect(() => {
    fetchYearlyTrends();
  }, [fetchYearlyTrends]);

  // Determine active totals based on whether a single month or whole year is selected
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

  // Calculate dynamic max value for chart normalization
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
    <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl space-y-6">
      {/* Widget Header & Selectors (Year & Month) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-700 pb-4">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-teal-500/10 text-teal-400 border border-teal-500/20 rounded-xl">
            <BarChart3 size={24} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">
              Fleet Operations & Attendance Analytics
            </h3>
            <p className="text-slate-400 text-xs">
              {selectedMonth === "all"
                ? `Full year breakdown for ${selectedYear}.`
                : `Showing specific metrics for ${MONTH_NAMES[selectedMonth]} ${selectedYear}.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Month Selector */}
          <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-300">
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

          {/* Year Selector */}
          <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-300">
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

      {/* Interactive KPI Clickable Cards (Updates based on Month or Year filter) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Shifts KPI */}
        <div
          onClick={() => setActiveView("attendance")}
          className={`bg-slate-900/80 border rounded-xl p-4 flex items-center gap-3 cursor-pointer transition ${
            activeView === "attendance"
              ? "border-teal-500 ring-2 ring-teal-500/30 bg-slate-900"
              : "border-slate-700/80 hover:border-slate-600"
          }`}
        >
          <div className="p-2.5 bg-blue-500/10 text-blue-400 rounded-lg">
            <Users size={20} />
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

        {/* Kilometers KPI */}
        <div
          onClick={() => setActiveView("kilometers")}
          className={`bg-slate-900/80 border rounded-xl p-4 flex items-center gap-3 cursor-pointer transition ${
            activeView === "kilometers"
              ? "border-teal-500 ring-2 ring-teal-500/30 bg-slate-900"
              : "border-slate-700/80 hover:border-slate-600"
          }`}
        >
          <div className="p-2.5 bg-teal-500/10 text-teal-400 rounded-lg">
            <Gauge size={20} />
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

        {/* Fuel Used KPI */}
        <div
          onClick={() => setActiveView("fuel")}
          className={`bg-slate-900/80 border rounded-xl p-4 flex items-center gap-3 cursor-pointer transition ${
            activeView === "fuel"
              ? "border-teal-500 ring-2 ring-teal-500/30 bg-slate-900"
              : "border-slate-700/80 hover:border-slate-600"
          }`}
        >
          <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-lg">
            <Fuel size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium">Fuel Consumed</p>
            <h4 className="text-xl font-extrabold text-amber-400">
              {(displayTotals.liters || 0).toLocaleString()} L
            </h4>
          </div>
        </div>

        {/* Estimated Cost KPI */}
        <div
          onClick={() => setActiveView("cost")}
          className={`bg-slate-900/80 border rounded-xl p-4 flex items-center gap-3 cursor-pointer transition ${
            activeView === "cost"
              ? "border-teal-500 ring-2 ring-teal-500/30 bg-slate-900"
              : "border-slate-700/80 hover:border-slate-600"
          }`}
        >
          <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-lg">
            <Euro size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium">Est. Fuel Cost</p>
            <h4 className="text-xl font-extrabold text-emerald-400">
              € {(displayTotals.cost || 0).toLocaleString()}
            </h4>
          </div>
        </div>
      </div>

      {/* Interactive Visual Bar Chart */}
      <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-5">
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
                <span className="w-2.5 h-2.5 bg-blue-500 rounded-sm"></span>{" "}
                Shifts
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-amber-500 rounded-sm"></span>{" "}
                Urlaub
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-red-500 rounded-sm"></span>{" "}
                Krank
              </span>
            </div>
          ) : (
            <div className="text-xs text-teal-400 font-medium bg-teal-500/10 px-2.5 py-1 rounded border border-teal-500/20">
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
                className={`flex-1 flex flex-col items-center h-full justify-end group relative cursor-pointer transition p-1 rounded ${
                  isSelectedMonth
                    ? "bg-teal-500/10 border border-teal-500/30"
                    : "hover:bg-slate-800/40"
                }`}
                title={`Click to filter by ${m.monthName}`}
              >
                {/* Tooltip on Hover */}
                <div className="absolute -top-14 bg-slate-800 text-white text-[10px] rounded-lg px-2.5 py-1.5 opacity-0 group-hover:opacity-100 transition pointer-events-none shadow-xl border border-slate-700 z-10 whitespace-nowrap">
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
                      {/* Shift Bar */}
                      <div
                        style={{
                          height: `${Math.max(
                            Math.round((m.shifts / maxVal) * 100),
                            4,
                          )}%`,
                        }}
                        className="w-1.5 sm:w-2 bg-blue-500/80 hover:bg-blue-400 rounded-t transition"
                      ></div>
                      {/* Holiday Bar */}
                      <div
                        style={{
                          height: `${Math.max(
                            Math.round((m.holidays / maxVal) * 100),
                            m.holidays > 0 ? 6 : 0,
                          )}%`,
                        }}
                        className="w-1.5 sm:w-2 bg-amber-500 hover:bg-amber-400 rounded-t transition"
                      ></div>
                      {/* Sick Bar */}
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
                      className="w-full sm:w-3.5 bg-teal-500 hover:bg-teal-400 rounded-t transition shadow-sm"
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
                      className="w-full sm:w-3.5 bg-amber-500 hover:bg-amber-400 rounded-t transition shadow-sm"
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
                      className="w-full sm:w-3.5 bg-emerald-500 hover:bg-emerald-400 rounded-t transition shadow-sm"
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
