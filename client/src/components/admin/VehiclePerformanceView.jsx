import React, { useState, useMemo } from "react";
import { Truck, Search, Activity, Fuel, Euro, Award } from "lucide-react";
import { FLEET_VEHICLES, normalizeKfz } from "../../utils/vehicles";

const formatDate = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const getEmployeeName = (s) => {
  return (
    s.employee_name ||
    s.driver_name ||
    s.codriver_name ||
    s.name ||
    (s.employee_id ? `ID: ${s.employee_id}` : "Mitarbeiter")
  );
};

const isWithinTimeFilter = (
  dateVal,
  timeFilter,
  selectedMonth,
  selectedYear,
) => {
  if (!dateVal) return false;
  const dateStr = String(dateVal).substring(0, 10);

  if (timeFilter === "monthly") {
    return dateStr.startsWith(selectedMonth);
  }
  if (timeFilter === "yearly") {
    return dateStr.startsWith(selectedYear);
  }
  if (timeFilter === "weekly") {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

    const firstDayOfWeek = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + diffToMonday,
      0,
      0,
      0,
      0,
    );
    const lastDayOfWeek = new Date(firstDayOfWeek);
    lastDayOfWeek.setDate(lastDayOfWeek.getDate() + 6);
    lastDayOfWeek.setHours(23, 59, 59, 999);

    const shiftDate = new Date(dateStr);
    return shiftDate >= firstDayOfWeek && shiftDate <= lastDayOfWeek;
  }
  return true;
};

export default function VehiclePerformanceView({ shifts = [], damages = [] }) {
  const [selectedKfz, setSelectedKfz] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [timeFilter, setTimeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("score"); // "score" | "km" | "consumption" | "cost"
  const [selectedMonth, setSelectedMonth] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`,
  );
  const [selectedYear, setSelectedYear] = useState(
    String(new Date().getFullYear()),
  );

  const filteredShiftsByTime = useMemo(() => {
    return shifts.filter((s) =>
      isWithinTimeFilter(s.date, timeFilter, selectedMonth, selectedYear),
    );
  }, [shifts, timeFilter, selectedMonth, selectedYear]);

  const filteredDamagesByTime = useMemo(() => {
    return damages.filter((d) =>
      isWithinTimeFilter(d.date, timeFilter, selectedMonth, selectedYear),
    );
  }, [damages, timeFilter, selectedMonth, selectedYear]);

  const { vehicleStats, fleetBenchmarks } = useMemo(() => {
    const map = {};

    // Always include all 4 fleet vehicles even if they have 0 shifts in the selected period
    FLEET_VEHICLES.forEach((plate) => {
      map[plate] = {
        kfz: plate,
        totalKm: 0,
        totalFuel: 0,
        totalFuelCost: 0,
        shiftCount: 0,
        failedInspections: 0,
        photoDamagesCount: 0,
        shiftsList: [],
      };
    });

    filteredShiftsByTime.forEach((s) => {
      if (
        !s.kfz ||
        String(s.kfz).trim() === "" ||
        String(s.kfz).toUpperCase() === "N/A" ||
        s.kfz === "Wochenbericht"
      ) {
        return;
      }

      const kfzKey = normalizeKfz(s.kfz);

      if (!map[kfzKey]) {
        map[kfzKey] = {
          kfz: kfzKey,
          totalKm: 0,
          totalFuel: 0,
          totalFuelCost: 0,
          shiftCount: 0,
          failedInspections: 0,
          photoDamagesCount: 0,
          shiftsList: [],
        };
      }

      const tourStr = (s.tour || "").toLowerCase();
      const remark = (s.bemerkung || "").toLowerCase();
      const isHoliday =
        s.shift_type === "urlaub" ||
        tourStr.includes("urlaub") ||
        remark.includes("urlaub");
      const isSick =
        s.shift_type === "krank" ||
        tourStr.includes("krank") ||
        remark.includes("krank");

      if (!isHoliday && !isSick) {
        const km =
          Number(s.drove_km) ||
          (Number(s.ankunft_km) > Number(s.abfahrt_km)
            ? Number(s.ankunft_km) - Number(s.abfahrt_km)
            : 0);
        const fuel = parseFloat(s.liters || 0);
        const parsedCost = parseFloat(s.fuel_cost || 0);
        const cost = parsedCost > 0 ? parsedCost : fuel * 1.75;

        map[kfzKey].totalKm += km;
        map[kfzKey].totalFuel += fuel;
        map[kfzKey].totalFuelCost += cost;
        map[kfzKey].shiftCount += 1;
      }

      map[kfzKey].shiftsList.push(s);

      const insp = s.inspection_data || s;
      if (
        insp &&
        (insp.cleanliness_ok === false ||
          insp.cleanliness_ok === "false" ||
          insp.cleanliness === false ||
          insp.fluids_ok === false ||
          insp.fluids_ok === "false" ||
          insp.fluids === false ||
          insp.lights_ok === false ||
          insp.lights_ok === "false" ||
          insp.lights === false ||
          insp.tires_ok === false ||
          insp.tires_ok === "false" ||
          insp.tires === false ||
          insp.has_damage === true)
      ) {
        map[kfzKey].failedInspections += 1;
      }
    });

    filteredDamagesByTime.forEach((d) => {
      if (!d.kfz || String(d.kfz).toUpperCase() === "N/A") return;
      const kfzKey = normalizeKfz(d.kfz);
      if (map[kfzKey]) {
        map[kfzKey].photoDamagesCount += 1;
      }
    });

    const rawVehicles = Object.values(map);

    // Fleet-wide benchmarks for relative scoring
    const activeFuelVehicles = rawVehicles.filter(
      (v) => v.totalKm > 0 && v.totalFuel > 0,
    );
    const fleetTotalKm = activeFuelVehicles.reduce(
      (acc, v) => acc + v.totalKm,
      0,
    );
    const fleetTotalFuel = activeFuelVehicles.reduce(
      (acc, v) => acc + v.totalFuel,
      0,
    );
    const fleetAvgConsumption =
      fleetTotalKm > 0 ? (fleetTotalFuel / fleetTotalKm) * 100 : 12.0;

    const avgShiftsPerVehicle =
      rawVehicles.length > 0
        ? rawVehicles.reduce((acc, v) => acc + v.shiftCount, 0) /
          rawVehicles.length
        : 1;

    const fleetTotalCost = activeFuelVehicles.reduce(
      (acc, v) => acc + v.totalFuelCost,
      0,
    );
    const fleetAvgCostPerKm =
      fleetTotalKm > 0 ? fleetTotalCost / fleetTotalKm : 0.22;

    const scoredVehicles = rawVehicles.map((item) => {
      const avgConsumptionNum =
        item.totalKm > 0 ? (item.totalFuel / item.totalKm) * 100 : 0;
      const costPerKmNum =
        item.totalKm > 0 ? item.totalFuelCost / item.totalKm : 0;

      // 1. Safety & Inspection Score (Max 40 pts)
      const totalIssues = item.failedInspections + item.photoDamagesCount * 1.5;
      const issueRate =
        item.shiftCount > 0 ? totalIssues / item.shiftCount : totalIssues;
      const safetyScore = Math.max(
        0,
        Math.round(40 * (1 - Math.min(1, issueRate * 1.8))),
      );

      // 2. Fuel Efficiency Score (Max 30 pts)
      let efficiencyScore = 24;
      if (item.totalKm > 0 && avgConsumptionNum > 0) {
        const ratio = fleetAvgConsumption / avgConsumptionNum;
        efficiencyScore = Math.min(30, Math.max(0, Math.round(ratio * 24)));
      }

      // 3. Utilization & Reliability Score (Max 20 pts)
      const utilizationRatio =
        avgShiftsPerVehicle > 0 ? item.shiftCount / avgShiftsPerVehicle : 0;
      const utilizationScore = Math.min(
        20,
        Math.max(0, Math.round(utilizationRatio * 15)),
      );

      // 4. Cost Efficiency Score (Max 10 pts)
      let costScore = 8;
      if (item.totalKm > 0 && costPerKmNum > 0) {
        const costRatio = fleetAvgCostPerKm / costPerKmNum;
        costScore = Math.min(10, Math.max(0, Math.round(costRatio * 8)));
      }

      const performanceScore = Math.min(
        100,
        safetyScore + efficiencyScore + utilizationScore + costScore,
      );

      let grade = "C";
      if (performanceScore >= 90) grade = "A+";
      else if (performanceScore >= 80) grade = "A";
      else if (performanceScore >= 65) grade = "B";
      else if (performanceScore >= 50) grade = "C";
      else grade = "D";

      return {
        ...item,
        avgConsumption: avgConsumptionNum.toFixed(1),
        costPerKm: costPerKmNum.toFixed(2),
        totalFuelCostRounded: item.totalFuelCost.toFixed(2),
        performanceScore,
        grade,
        breakdown: {
          safetyScore,
          efficiencyScore,
          utilizationScore,
          costScore,
        },
      };
    });

    return {
      vehicleStats: scoredVehicles,
      fleetBenchmarks: {
        avgConsumption: fleetAvgConsumption.toFixed(1),
        avgCostPerKm: fleetAvgCostPerKm.toFixed(2),
        totalVehicles: scoredVehicles.length,
        avgScore:
          scoredVehicles.length > 0
            ? Math.round(
                scoredVehicles.reduce((a, b) => a + b.performanceScore, 0) /
                  scoredVehicles.length,
              )
            : 0,
      },
    };
  }, [filteredShiftsByTime, filteredDamagesByTime]);

  const filteredVehicles = useMemo(() => {
    const searched = vehicleStats.filter((v) =>
      v.kfz.toLowerCase().includes(searchTerm.toLowerCase()),
    );

    return [...searched].sort((a, b) => {
      if (sortBy === "km") return b.totalKm - a.totalKm;
      if (sortBy === "consumption")
        return parseFloat(a.avgConsumption) - parseFloat(b.avgConsumption);
      if (sortBy === "cost")
        return (
          parseFloat(b.totalFuelCostRounded) -
          parseFloat(a.totalFuelCostRounded)
        );
      return b.performanceScore - a.performanceScore;
    });
  }, [vehicleStats, searchTerm, sortBy]);

  return (
    <div className="bg-slate-800 border border-slate-700/80 rounded-2xl p-6 shadow-2xl space-y-6 text-white">
      {/* Header & Time Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-700 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 flex items-center justify-center bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full">
            <Truck size={22} />
          </div>
          <div>
            <h3 className="text-lg font-bold">
              Fahrzeug-Performance & Flottenbewertung
            </h3>
            <p className="text-xs text-slate-400">
              Ganzheitlicher Performance-Index: Sicherheit (40%), Verbrauch
              (30%), Auslastung (20%) & Kosten (10%).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-700">
            {[
              { id: "all", label: "Alle" },
              { id: "weekly", label: "Wöchentlich" },
              { id: "monthly", label: "Monatlich" },
              { id: "yearly", label: "Jährlich" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setTimeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  timeFilter === tab.id
                    ? "bg-blue-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {timeFilter === "monthly" && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
            />
          )}

          {timeFilter === "yearly" && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
            >
              {Array.from(
                { length: 6 },
                (_, i) => new Date().getFullYear() - i,
              ).map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Fleet Benchmark Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center border border-blue-500/20">
            <Truck size={18} />
          </div>
          <div>
            <span className="text-[11px] text-slate-400 block">
              Aktive Fahrzeuge
            </span>
            <span className="text-base font-extrabold text-white">
              {fleetBenchmarks.totalVehicles} KFZ
            </span>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20">
            <Award size={18} />
          </div>
          <div>
            <span className="text-[11px] text-slate-400 block">
              Ø Flotten-Score
            </span>
            <span className="text-base font-extrabold text-emerald-400">
              {fleetBenchmarks.avgScore} / 100
            </span>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/20">
            <Fuel size={18} />
          </div>
          <div>
            <span className="text-[11px] text-slate-400 block">
              Flotten-Ø Verbrauch
            </span>
            <span className="text-base font-extrabold text-amber-400">
              {fleetBenchmarks.avgConsumption} L/100km
            </span>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-teal-500/10 text-teal-400 flex items-center justify-center border border-teal-500/20">
            <Euro size={18} />
          </div>
          <div>
            <span className="text-[11px] text-slate-400 block">
              Flotten-Ø Kosten/km
            </span>
            <span className="text-base font-extrabold text-teal-400">
              € {fleetBenchmarks.avgCostPerKm} / km
            </span>
          </div>
        </div>
      </div>

      {/* Search & Sort Controls */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex items-center gap-3 bg-slate-900 p-3 rounded-xl border border-slate-700">
          <Search size={18} className="text-slate-400 ml-1" />
          <input
            type="text"
            placeholder="Nach KFZ-Kennzeichen filtern (z.B. B - CW 8201)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-transparent border-none outline-none text-xs text-white w-full placeholder-slate-500"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-200 outline-none cursor-pointer"
        >
          <option value="score">Sortieren: Höchster Score</option>
          <option value="km">Sortieren: Meiste Kilometer</option>
          <option value="consumption">Sortieren: Sparsamster Verbrauch</option>
          <option value="cost">Sortieren: Höchste Kraftstoffkosten</option>
        </select>
      </div>

      {/* Vehicle Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredVehicles.length === 0 ? (
          <div className="col-span-full p-8 text-center text-slate-500 text-xs">
            Keine Fahrzeuge mit Kennzeichen für diesen Zeitraum gefunden.
          </div>
        ) : (
          filteredVehicles.map((v) => {
            const scoreColor =
              v.performanceScore >= 80
                ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10"
                : v.performanceScore >= 60
                  ? "text-amber-400 border-amber-500/40 bg-amber-500/10"
                  : "text-red-400 border-red-500/40 bg-red-500/10";

            return (
              <div
                key={v.kfz}
                onClick={() => setSelectedKfz(v)}
                className={`bg-slate-900 border rounded-2xl p-5 cursor-pointer transition shadow-lg hover:border-blue-500 space-y-4 ${
                  selectedKfz?.kfz === v.kfz
                    ? "border-blue-500 ring-2 ring-blue-500/20"
                    : "border-slate-700/80"
                }`}
              >
                {/* Top Card Header with Circular Score Badge */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="font-extrabold text-blue-400 text-base tracking-wide block">
                      {v.kfz}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {v.shiftCount} Einsätze • Note{" "}
                      <strong className="text-white">{v.grade}</strong>
                    </span>
                  </div>

                  <div
                    className={`w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center font-extrabold ${scoreColor}`}
                  >
                    <span className="text-sm leading-none">
                      {v.performanceScore}
                    </span>
                    <span className="text-[9px] uppercase opacity-80 mt-0.5">
                      Punkte
                    </span>
                  </div>
                </div>

                {/* 4-Factor Score Breakdown Mini Bars */}
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between text-slate-400">
                    <span>Sicherheit & Checkliste</span>
                    <span className="text-slate-200 font-semibold">
                      {v.breakdown.safetyScore} / 40
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      style={{
                        width: `${(v.breakdown.safetyScore / 40) * 100}%`,
                      }}
                      className="h-full bg-emerald-500 rounded-full"
                    />
                  </div>

                  <div className="flex justify-between text-slate-400 pt-1">
                    <span>Kraftstoffeffizienz</span>
                    <span className="text-slate-200 font-semibold">
                      {v.breakdown.efficiencyScore} / 30
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      style={{
                        width: `${(v.breakdown.efficiencyScore / 30) * 100}%`,
                      }}
                      className="h-full bg-amber-500 rounded-full"
                    />
                  </div>

                  <div className="flex justify-between text-slate-400 pt-1">
                    <span>Auslastung & Kosten</span>
                    <span className="text-slate-200 font-semibold">
                      {v.breakdown.utilizationScore + v.breakdown.costScore} /
                      30
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      style={{
                        width: `${((v.breakdown.utilizationScore + v.breakdown.costScore) / 30) * 100}%`,
                      }}
                      className="h-full bg-blue-500 rounded-full"
                    />
                  </div>
                </div>

                {/* Operational Metrics Grid */}
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/50">
                    <span className="text-slate-500 block text-[10px]">
                      Fahrstrecke
                    </span>
                    <span className="font-bold text-white">
                      {v.totalKm.toLocaleString()} km
                    </span>
                  </div>
                  <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/50">
                    <span className="text-slate-500 block text-[10px]">
                      Ø Verbrauch
                    </span>
                    <span className="font-bold text-amber-300">
                      {v.avgConsumption} L/100km
                    </span>
                  </div>
                  <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/50">
                    <span className="text-slate-500 block text-[10px]">
                      Kraftstoffkosten
                    </span>
                    <span className="font-bold text-teal-300">
                      € {Number(v.totalFuelCostRounded).toLocaleString()} (€{" "}
                      {v.costPerKm}/km)
                    </span>
                  </div>
                  <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/50">
                    <span className="text-slate-500 block text-[10px]">
                      Mängel / Schäden
                    </span>
                    <span
                      className={`font-bold ${
                        v.failedInspections + v.photoDamagesCount > 0
                          ? "text-red-400"
                          : "text-emerald-400"
                      }`}
                    >
                      {v.failedInspections} Check / {v.photoDamagesCount} Foto
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Selected Vehicle History Drawer */}
      {selectedKfz && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h4 className="font-bold text-sm text-white flex items-center gap-2">
              <Activity size={16} className="text-blue-400" />
              Fahrzeughistorie für:{" "}
              <span className="text-blue-300">{selectedKfz.kfz}</span>
              <span className="ml-2 px-2.5 py-0.5 text-[11px] rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30">
                Gesamt-Score: {selectedKfz.performanceScore}/100 (
                {selectedKfz.grade})
              </span>
            </h4>
            <button
              onClick={() => setSelectedKfz(null)}
              className="px-3 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              Schließen
            </button>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {selectedKfz.shiftsList.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">
                Noch keine Einsätze für dieses Fahrzeug im gewählten Zeitraum.
              </p>
            ) : (
              selectedKfz.shiftsList.map((s, idx) => {
                const tourStr = (s.tour || "").toLowerCase();
                const remark = (s.bemerkung || "").toLowerCase();
                const isHoliday =
                  s.shift_type === "urlaub" ||
                  tourStr.includes("urlaub") ||
                  remark.includes("urlaub");
                const isSick =
                  s.shift_type === "krank" ||
                  tourStr.includes("krank") ||
                  remark.includes("krank");
                const empName = getEmployeeName(s);
                const shiftFuelCost =
                  parseFloat(s.fuel_cost || 0) > 0
                    ? parseFloat(s.fuel_cost).toFixed(2)
                    : s.liters
                      ? (parseFloat(s.liters) * 1.75).toFixed(2)
                      : null;

                return (
                  <div
                    key={s.id || idx}
                    className="bg-slate-800 border border-slate-700/60 p-3 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-white block">
                        {formatDate(s.date)}
                      </span>
                      <span className="text-slate-400 text-[11px]">
                        {empName} —{" "}
                        <strong className="text-slate-200">
                          {isHoliday
                            ? "Urlaub"
                            : isSick
                              ? "Krankmeldung"
                              : `Tour: ${s.tour}`}
                        </strong>
                      </span>
                    </div>
                    <div className="text-right">
                      {!isHoliday && !isSick ? (
                        <span className="font-semibold text-blue-300 block">
                          {s.drove_km
                            ? `${s.drove_km} km`
                            : `${s.abfahrt_km || 0} - ${s.ankunft_km || 0} km`}
                        </span>
                      ) : (
                        <span className="text-amber-400 font-semibold">
                          Abwesend
                        </span>
                      )}
                      {Number(s.liters) > 0 && (
                        <span className="text-[10px] text-amber-300 block">
                          {s.liters} L (€ {shiftFuelCost})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
