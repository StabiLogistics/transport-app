import React, { useState, useMemo } from "react";
import {
  X,
  Gauge,
  Users,
  Truck,
  CalendarDays,
  CalendarRange,
} from "lucide-react";
import { FLEET_VEHICLES, normalizeKfz } from "../../utils/vehicles";
import { toCleanDate } from "../../utils/dateUtils";

const getISOWeekInfo = (dateObj) => {
  const target = new Date(
    Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()),
  );
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
  return { year: target.getUTCFullYear(), week: weekNo };
};

const getDriverName = (s) =>
  s.employee_name ||
  s.driver_name ||
  s.codriver_name ||
  s.users?.name ||
  (s.employee_id ? `Mitarbeiter #${s.employee_id}` : "Unbekannt");

export default function DrivenAnalyticsModal({
  driverShifts = [],
  vehicles = [],
  onClose,
}) {
  const [viewMode, setViewMode] = useState("months");
  const [selectedDriver, setSelectedDriver] = useState("all");
  const [selectedKfz, setSelectedKfz] = useState("all");
  const [groupByDriver, setGroupByDriver] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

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

  const validWorkingShifts = useMemo(() => {
    return driverShifts
      .map((s) => ({ ...s, date: toCleanDate(s.date) }))
      .filter((s) => {
        if (!s.date) return false;
        const tourStr = (s.tour || "").toLowerCase();
        const remark = (s.bemerkung || "").toLowerCase();
        const isLeave =
          s.shift_type === "urlaub" ||
          s.shift_type === "krank" ||
          tourStr.includes("urlaub") ||
          tourStr.includes("krank") ||
          remark.includes("urlaub") ||
          remark.includes("krank");
        if (isLeave) return false;

        if (selectedDriver !== "all" && getDriverName(s) !== selectedDriver) {
          return false;
        }
        if (selectedKfz !== "all" && normalizeKfz(s.kfz) !== selectedKfz) {
          return false;
        }
        return true;
      });
  }, [driverShifts, selectedDriver, selectedKfz]);

  const driverOptions = useMemo(() => {
    const names = new Set();
    driverShifts.forEach((s) => {
      const name = getDriverName(s);
      if (name) names.add(name);
    });
    return Array.from(names).sort();
  }, [driverShifts]);

  const calculateTotals = (shifts) => {
    const totalKm = shifts.reduce((acc, s) => {
      const drove =
        Number(s.drove_km) ||
        (Number(s.ankunft_km) > Number(s.abfahrt_km)
          ? Number(s.ankunft_km) - Number(s.abfahrt_km)
          : 0);
      return acc + drove;
    }, 0);

    const totalFuel = shifts.reduce(
      (acc, s) => acc + parseFloat(s.liters || 0),
      0,
    );

    return {
      totalKm,
      totalFuel: totalFuel.toFixed(1),
      count: shifts.length,
      avgConsumption:
        totalKm > 0 ? ((totalFuel / totalKm) * 100).toFixed(1) : "0.0",
    };
  };

  const groupedPeriodData = useMemo(() => {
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

    const grouped = validWorkingShifts.reduce((acc, shift) => {
      const cleanDateStr = toCleanDate(shift.date);
      const [y, m, d] = cleanDateStr.split("-").map(Number);
      const dateObj = new Date(y, (m || 1) - 1, d || 1);

      let key = "";
      let label = "";

      if (viewMode === "daily") {
        key = cleanDateStr;
        label = dateObj.toLocaleDateString("de-DE", {
          weekday: "short",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
      } else if (viewMode === "weekly") {
        const { year, week } = getISOWeekInfo(dateObj);
        key = `${year}-W${String(week).padStart(2, "0")}`;
        label = `KW ${week} (${year})`;
      } else if (viewMode === "yearly") {
        key = String(y);
        label = `Jahr ${y}`;
      } else {
        key = `${y}-${String(m).padStart(2, "0")}`;
        label = `${monthNames[(m || 1) - 1]} ${y}`;
      }

      if (!acc[key]) {
        acc[key] = { label, shifts: [] };
      }
      acc[key].shifts.push(shift);
      return acc;
    }, {});

    return grouped;
  }, [validWorkingShifts, viewMode]);

  const sortedPeriodKeys = useMemo(
    () => Object.keys(groupedPeriodData).sort().reverse(),
    [groupedPeriodData],
  );

  const perDriverSummary = useMemo(() => {
    const relevantShifts =
      viewMode === "custom" && startDate && endDate
        ? validWorkingShifts.filter((s) => {
            const d = toCleanDate(s.date);
            return d >= startDate && d <= endDate;
          })
        : validWorkingShifts;

    const map = {};
    relevantShifts.forEach((s) => {
      const name = getDriverName(s);
      if (!map[name]) map[name] = { name, shifts: [] };
      map[name].shifts.push(s);
    });

    return Object.values(map)
      .map((entry) => ({
        name: entry.name,
        ...calculateTotals(entry.shifts),
      }))
      .sort((a, b) => b.totalKm - a.totalKm);
  }, [validWorkingShifts, viewMode, startDate, endDate]);

  const customFilteredShifts = useMemo(() => {
    return validWorkingShifts.filter((shift) => {
      if (!startDate || !endDate) return true;
      const shiftDate = toCleanDate(shift.date);
      return shiftDate >= startDate && shiftDate <= endDate;
    });
  }, [validWorkingShifts, startDate, endDate]);

  const customTotals = calculateTotals(customFilteredShifts);
  const overallTotals = calculateTotals(validWorkingShifts);

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-blue-600 rounded-xl text-white shadow-lg shadow-blue-600/20">
              <Gauge size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">
                Driven Kilometers Analytics
              </h3>
              <p className="text-slate-400 text-xs">
                Kilometerleistung nach Tag, Woche, Monat, Jahr, Fahrer oder
                Fahrzeug auswerten.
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

        <div className="border-b border-slate-700 bg-slate-800/95 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-700">
            {[
              { id: "daily", label: "Täglich" },
              { id: "weekly", label: "Wöchentlich" },
              { id: "months", label: "Monatlich" },
              { id: "yearly", label: "Jährlich" },
              { id: "custom", label: "Zeitraum" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  viewMode === tab.id
                    ? "bg-blue-600 text-white shadow"
                    : "text-slate-400 hover:text-white hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <Truck size={14} className="text-emerald-400" />
              <select
                value={selectedKfz}
                onChange={(e) => setSelectedKfz(e.target.value)}
                className="bg-transparent text-xs text-white font-semibold outline-none cursor-pointer"
              >
                <option value="all" className="bg-slate-900">
                  Alle Fahrzeuge ({availableVehicles.length})
                </option>
                {availableVehicles.map((plate) => (
                  <option key={plate} value={plate} className="bg-slate-900">
                    {plate}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <Users size={14} className="text-blue-400" />
              <select
                value={selectedDriver}
                onChange={(e) => setSelectedDriver(e.target.value)}
                className="bg-transparent text-xs text-white font-semibold outline-none cursor-pointer"
              >
                <option value="all" className="bg-slate-900">
                  Alle Fahrer ({driverOptions.length})
                </option>
                {driverOptions.map((name) => (
                  <option key={name} value={name} className="bg-slate-900">
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setGroupByDriver((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                groupByDriver
                  ? "bg-emerald-600/25 border-emerald-500/50 text-emerald-300"
                  : "bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
              }`}
            >
              <Users size={14} />
              <span>Pro Fahrer Ansicht</span>
            </button>
          </div>
        </div>

        <div className="px-6 pt-4 grid grid-cols-3 gap-3">
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Gesamtstrecke (Auswahl)
            </span>
            <span className="text-base font-extrabold text-emerald-400">
              {overallTotals.totalKm.toLocaleString()} km
            </span>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Erfasste Schichten
            </span>
            <span className="text-base font-extrabold text-white">
              {overallTotals.count} Einsätze
            </span>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Kraftstoff / Ø Verbrauch
            </span>
            <span className="text-base font-extrabold text-amber-400">
              {overallTotals.totalFuel} L ({overallTotals.avgConsumption}{" "}
              L/100km)
            </span>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {viewMode === "custom" && (
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700 space-y-4">
              <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                <CalendarRange size={16} className="text-blue-400" /> Zeitraum
                filtern
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Startdatum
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
                    Enddatum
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
                <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 flex flex-wrap justify-between items-center gap-4 text-sm">
                  <div>
                    <span className="text-slate-400 text-xs block">
                      Gesamt im Zeitraum:
                    </span>
                    <span className="text-emerald-400 font-extrabold text-lg">
                      +{customTotals.totalKm.toLocaleString()} km
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-xs block">
                      Kraftstoffverbrauch:
                    </span>
                    <span className="text-amber-300 font-bold">
                      {customTotals.totalFuel} L ({customTotals.avgConsumption}{" "}
                      L/100km)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-xs block">
                      Schichten:
                    </span>
                    <span className="text-white font-semibold">
                      {customTotals.count} Einsätze
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {groupByDriver ? (
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Users size={14} className="text-emerald-400" /> Auswertung pro
                Fahrer ({perDriverSummary.length})
              </h4>
              {perDriverSummary.length === 0 ? (
                <p className="text-center text-slate-500 py-6 text-xs">
                  Keine Fahrerdaten für diesen Filter gefunden.
                </p>
              ) : (
                perDriverSummary.map((drv) => (
                  <div
                    key={drv.name}
                    className="bg-slate-900 border border-slate-700/80 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-emerald-500/40 transition"
                  >
                    <div>
                      <h5 className="text-sm font-bold text-white">
                        {drv.name}
                      </h5>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {drv.count} Schichten • {drv.totalFuel} L getankt (Ø{" "}
                        {drv.avgConsumption} L/100km)
                      </p>
                    </div>
                    <div className="bg-slate-800 px-4 py-2 rounded-xl border border-slate-700 text-right">
                      <span className="text-[10px] text-slate-400 uppercase block">
                        Gefahrene KM
                      </span>
                      <span className="font-extrabold text-emerald-400 text-base">
                        +{drv.totalKm.toLocaleString()} km
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            viewMode !== "custom" && (
              <div className="space-y-3">
                {sortedPeriodKeys.length === 0 ? (
                  <p className="text-center text-slate-500 py-6 text-xs">
                    Keine Schichtdaten für diesen Filter verfügbar.
                  </p>
                ) : (
                  sortedPeriodKeys.map((key) => {
                    const group = groupedPeriodData[key];
                    const stats = calculateTotals(group.shifts);
                    return (
                      <div
                        key={key}
                        className="bg-slate-900 border border-slate-700/80 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-blue-500/50 transition"
                      >
                        <div className="space-y-1">
                          <h4 className="text-sm font-bold text-white flex items-center gap-2">
                            <CalendarDays size={16} className="text-blue-400" />
                            {group.label}
                          </h4>
                          <p className="text-xs text-slate-400">
                            Schichten:{" "}
                            <span className="text-white font-semibold">
                              {stats.count}
                            </span>{" "}
                            • Kraftstoff:{" "}
                            <span className="text-amber-300 font-semibold">
                              {stats.totalFuel} L
                            </span>{" "}
                            ({stats.avgConsumption} L/100km)
                          </p>
                        </div>

                        <div className="flex items-center gap-4 bg-slate-800 px-4 py-2 rounded-xl border border-slate-700 text-sm">
                          <div>
                            <span className="text-slate-400 text-[10px] uppercase block">
                              Gefahrene KM
                            </span>
                            <span className="font-extrabold text-emerald-400 text-base">
                              +{stats.totalKm.toLocaleString()} km
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )
          )}
        </div>

        <div className="p-4 bg-slate-900 border-t border-slate-700 text-right">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
