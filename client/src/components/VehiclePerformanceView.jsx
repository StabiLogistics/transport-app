import React, { useState, useMemo } from "react";
import { Truck, Search, Activity } from "lucide-react";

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

export default function VehiclePerformanceView({ shifts = [], damages = [] }) {
  const [selectedKfz, setSelectedKfz] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [timeFilter, setTimeFilter] = useState("all");
  const [selectedMonth, setSelectedMonth] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`,
  );
  const [selectedYear, setSelectedYear] = useState(
    String(new Date().getFullYear()),
  );

  const filteredShiftsByTime = useMemo(() => {
    const now = new Date();
    return shifts.filter((s) => {
      if (!s.date) return false;
      const dateStr = String(s.date).substring(0, 10);

      if (timeFilter === "monthly") {
        return dateStr.startsWith(selectedMonth);
      }
      if (timeFilter === "yearly") {
        return dateStr.startsWith(selectedYear);
      }
      if (timeFilter === "weekly") {
        const shiftDate = new Date(s.date);
        const firstDayOfWeek = new Date(
          now.setDate(now.getDate() - now.getDay() + 1),
        );
        const lastDayOfWeek = new Date(firstDayOfWeek);
        lastDayOfWeek.setDate(lastDayOfWeek.getDate() + 6);
        return shiftDate >= firstDayOfWeek && shiftDate <= lastDayOfWeek;
      }
      return true;
    });
  }, [shifts, timeFilter, selectedMonth, selectedYear]);

  const vehicleStats = useMemo(() => {
    const map = {};

    filteredShiftsByTime.forEach((s) => {
      if (
        !s.kfz ||
        String(s.kfz).trim() === "" ||
        String(s.kfz).toUpperCase() === "N/A" ||
        s.kfz === "Wochenbericht"
      ) {
        return;
      }

      const kfzKey = String(s.kfz).trim().toUpperCase();

      if (!map[kfzKey]) {
        map[kfzKey] = {
          kfz: kfzKey,
          totalKm: 0,
          totalFuel: 0,
          shiftCount: 0,
          failedInspections: 0,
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

        map[kfzKey].totalKm += km;
        map[kfzKey].totalFuel += fuel;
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

    damages.forEach((d) => {
      if (!d.kfz || String(d.kfz).toUpperCase() === "N/A") return;
      const kfzKey = String(d.kfz).trim().toUpperCase();
      if (map[kfzKey]) {
        map[kfzKey].photoDamagesCount =
          (map[kfzKey].photoDamagesCount || 0) + 1;
      }
    });

    return Object.values(map).map((item) => {
      const avgConsumption =
        item.totalKm > 0
          ? ((item.totalFuel / item.totalKm) * 100).toFixed(1)
          : "0.0";
      const healthScore = Math.max(
        0,
        100 - item.failedInspections * 15 - (item.photoDamagesCount || 0) * 20,
      );

      return { ...item, avgConsumption, healthScore };
    });
  }, [filteredShiftsByTime, damages]);

  const filteredVehicles = useMemo(() => {
    return vehicleStats.filter((v) =>
      v.kfz.toLowerCase().includes(searchTerm.toLowerCase()),
    );
  }, [vehicleStats, searchTerm]);

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl space-y-6 text-white">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-700 pb-4">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Truck className="text-blue-400" size={22} />
            Fahrzeug-Performance & Flottenhistorie
          </h3>
          <p className="text-xs text-slate-400">
            Detaillierte Einblicke in Fahrleistung, Kraftstoffverbrauch und
            Mängel je Fahrzeug.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-700">
            <button
              onClick={() => setTimeFilter("all")}
              className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer ${
                timeFilter === "all"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Alle
            </button>
            <button
              onClick={() => setTimeFilter("weekly")}
              className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer ${
                timeFilter === "weekly"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Wöchentlich
            </button>
            <button
              onClick={() => setTimeFilter("monthly")}
              className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer ${
                timeFilter === "monthly"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Monatlich
            </button>
            <button
              onClick={() => setTimeFilter("yearly")}
              className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer ${
                timeFilter === "yearly"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Jährlich
            </button>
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

      <div className="flex items-center gap-3 bg-slate-900 p-3 rounded-xl border border-slate-700">
        <Search size={18} className="text-slate-400 ml-1" />
        <input
          type="text"
          placeholder="Nach KFZ-Kennzeichen filtern (z.B. B-AB-1234)..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="bg-transparent border-none outline-none text-xs text-white w-full placeholder-slate-500"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredVehicles.length === 0 ? (
          <div className="col-span-full p-8 text-center text-slate-500 text-xs">
            Keine Fahrzeuge mit Kennzeichen für diesen Zeitraum gefunden.
          </div>
        ) : (
          filteredVehicles.map((v) => (
            <div
              key={v.kfz}
              onClick={() => setSelectedKfz(v)}
              className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition shadow-lg hover:border-blue-500 ${
                selectedKfz?.kfz === v.kfz
                  ? "border-blue-500 bg-slate-850"
                  : "border-slate-700/80"
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
                <span className="font-extrabold text-blue-400 text-sm">
                  {v.kfz}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    v.healthScore >= 80
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                      : v.healthScore >= 50
                        ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                        : "bg-red-500/20 text-red-400 border border-red-500/30"
                  }`}
                >
                  Score: {v.healthScore}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700/50">
                  <span className="text-slate-500 block text-[10px]">
                    Fahrstrecke
                  </span>
                  <span className="font-bold text-white">
                    {v.totalKm.toLocaleString()} km
                  </span>
                </div>
                <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700/50">
                  <span className="text-slate-500 block text-[10px]">
                    Durchschnitt
                  </span>
                  <span className="font-bold text-amber-300">
                    {v.avgConsumption} L/100km
                  </span>
                </div>
                <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700/50">
                  <span className="text-slate-500 block text-[10px]">
                    Einsätze
                  </span>
                  <span className="font-bold text-emerald-300">
                    {v.shiftCount} Schichten
                  </span>
                </div>
                <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700/50">
                  <span className="text-slate-500 block text-[10px]">
                    Mängel
                  </span>
                  <span className="font-bold text-red-400">
                    {v.failedInspections} Mängel
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {selectedKfz && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h4 className="font-bold text-sm text-white flex items-center gap-2">
              <Activity size={16} className="text-blue-400" />
              Fahrzeughistorie für:{" "}
              <span className="text-blue-300">{selectedKfz.kfz}</span>
            </h4>
            <button
              onClick={() => setSelectedKfz(null)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Schließen
            </button>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {selectedKfz.shiftsList.map((s, idx) => {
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
                    {s.liters && (
                      <span className="text-[10px] text-amber-300 block">
                        {s.liters} L getankt
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
