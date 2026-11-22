import React, { useState } from "react";
import {
  X,
  Users,
  Truck,
  UserCheck,
  Calendar,
  Filter,
  Search,
  Palmtree,
  Stethoscope,
  Clock,
  MapPin,
} from "lucide-react";
import formatDate from "../../utils/dateUtils";
import isFreeEntry from "../../utils/shiftUtils";

/*const formatDate = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};*/

/*const isFreeEntry = (item) => {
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
};*/

export default function ShiftLogsAnalyticsModal({
  driverShifts = [],
  coDriverShifts = [],
  onClose,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("current");

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(
    now.getMonth() + 1,
  ).padStart(2, "0")}`;

  const cleanDriverShifts = driverShifts.filter((s) => !isFreeEntry(s));
  const cleanCoDriverShifts = coDriverShifts.filter((s) => !isFreeEntry(s));

  const allDates = [
    ...cleanDriverShifts.map((s) => s.date),
    ...cleanCoDriverShifts.map((s) => s.date),
  ].filter(Boolean);

  const availableMonths = Array.from(
    new Set(allDates.map((d) => d.slice(0, 7))),
  )
    .sort()
    .reverse();

  const filterByMonth = (list) => {
    return list.filter((s) => {
      if (!s.date || isFreeEntry(s)) return false;
      if (selectedMonth === "current")
        return s.date.startsWith(currentMonthKey);
      if (selectedMonth === "all") return true;
      return s.date.startsWith(selectedMonth);
    });
  };

  const filteredDrivers = filterByMonth(cleanDriverShifts);
  const filteredCoDrivers = filterByMonth(cleanCoDriverShifts);

  const groupByUser = (shifts, roleName) => {
    return shifts.reduce((acc, s) => {
      if (isFreeEntry(s)) return acc;
      const name =
        s.driver_name ||
        s.codriver_name ||
        s.users?.name ||
        `User ID: ${s.driver_id || s.codriver_id}`;

      if (!acc[name]) {
        acc[name] = {
          name,
          role: roleName,
          shifts: [],
          regularShifts: 0,
          holidays: 0,
          sickLeaves: 0,
        };
      }

      const remark = (s.bemerkung || "").toLowerCase();
      const tourStr = (s.tour || "").toLowerCase();
      if (
        s.shift_type === "urlaub" ||
        tourStr === "urlaub" ||
        tourStr.includes("urlaub") ||
        remark.includes("urlaub") ||
        remark.includes("holiday")
      ) {
        acc[name].holidays += 1;
      } else if (
        s.shift_type === "krank" ||
        tourStr === "krankmeldung" ||
        tourStr.includes("krank") ||
        remark.includes("krank") ||
        remark.includes("sick")
      ) {
        acc[name].sickLeaves += 1;
      } else {
        acc[name].regularShifts += 1;
      }

      acc[name].shifts.push(s);
      return acc;
    }, {});
  };

  const driverUserMap = groupByUser(filteredDrivers, "Fahrer");
  const coDriverUserMap = groupByUser(filteredCoDrivers, "Beifahrer");

  const combinedUserList = [
    ...Object.values(driverUserMap),
    ...Object.values(coDriverUserMap),
  ].filter((u) => {
    const q = searchQuery.toLowerCase();
    return u.name.toLowerCase().includes(q) || u.role.toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-teal-600 rounded-xl text-white">
              <Users size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">
                Staff Attendance & Shift Inspector
              </h3>
              <p className="text-slate-400 text-xs">
                Inspect worked shifts, holidays (Urlaub), and sick leaves per
                user.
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
          <div className="flex items-center gap-6 text-sm">
            <div>
              <span className="text-slate-400 text-xs block">
                Driver Shifts:
              </span>
              <span className="text-blue-400 font-extrabold text-base">
                {filteredDrivers.length}
              </span>
            </div>
            <div className="border-l border-slate-700 pl-6">
              <span className="text-slate-400 text-xs block">
                Co-Driver Shifts:
              </span>
              <span className="text-teal-400 font-extrabold text-base">
                {filteredCoDrivers.length}
              </span>
            </div>
            <div className="border-l border-slate-700 pl-6">
              <span className="text-slate-400 text-xs block">
                Active Staff:
              </span>
              <span className="text-white font-extrabold text-base">
                {combinedUserList.length} Users
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Filter size={16} className="text-slate-400" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500"
            >
              <option value="current">This Month ({currentMonthKey})</option>
              <option value="all">All Records</option>
              {availableMonths
                .filter((m) => m !== currentMonthKey)
                .map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="p-4 bg-slate-800/80 border-b border-slate-700">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Search driver or co-driver by name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {combinedUserList.length === 0 ? (
            <p className="text-slate-500 text-center py-8 text-sm">
              No staff records found matching filter or query.
            </p>
          ) : (
            combinedUserList.map((user) => (
              <div
                key={user.name}
                className="bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <h4 className="text-base font-bold text-white flex items-center gap-2">
                      {user.role === "Fahrer" ? (
                        <Truck size={18} className="text-blue-400" />
                      ) : (
                        <UserCheck size={18} className="text-teal-400" />
                      )}
                      {user.name}
                    </h4>
                    <span className="text-xs text-slate-400">
                      Role: <span className="text-slate-200">{user.role}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-lg text-xs font-medium">
                      {user.regularShifts} Shifts
                    </span>
                    {user.holidays > 0 && (
                      <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-medium flex items-center gap-1">
                        <Palmtree size={12} /> {user.holidays} Holiday
                      </span>
                    )}
                    {user.sickLeaves > 0 && (
                      <span className="px-2.5 py-1 bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg text-xs font-medium flex items-center gap-1">
                        <Stethoscope size={12} /> {user.sickLeaves} Sick
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {user.shifts.map((s, idx) => {
                    const remark = (s.bemerkung || "").toLowerCase();
                    const tourStr = (s.tour || "").toLowerCase();
                    const isHoliday =
                      s.shift_type === "urlaub" ||
                      tourStr === "urlaub" ||
                      tourStr.includes("urlaub") ||
                      remark.includes("urlaub") ||
                      remark.includes("holiday");
                    const isSick =
                      s.shift_type === "krank" ||
                      tourStr === "krankmeldung" ||
                      tourStr.includes("krank") ||
                      remark.includes("krank") ||
                      remark.includes("sick");

                    return (
                      <div
                        key={s.id || idx}
                        className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 ${
                          isHoliday
                            ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                            : isSick
                              ? "bg-red-500/10 border-red-500/30 text-red-300"
                              : "bg-slate-800/80 border-slate-700/60 text-slate-300"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-white flex items-center gap-1">
                            <Calendar size={12} className="text-slate-400" />
                            {formatDate(s.date)}
                          </span>
                          <span className="flex items-center gap-1 text-slate-400">
                            <Clock size={12} /> {s.shift_start} - {s.shift_end}
                          </span>
                          <span className="flex items-center gap-1 text-slate-400">
                            <MapPin size={12} /> Tour: {s.tour} ({s.kfz})
                          </span>
                        </div>

                        <div>
                          {s.bemerkung ? (
                            <span className="italic text-slate-300">
                              "{s.bemerkung}"
                            </span>
                          ) : (
                            <span className="text-slate-500">-</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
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
