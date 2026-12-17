import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Users,
  Truck,
  Search,
  Palmtree,
  Stethoscope,
  Clock,
  ChevronRight,
  ArrowLeft,
  RefreshCw,
  Download,
  FileText,
  Mail,
} from "lucide-react";

import { getAttendanceSummary, approveLeave } from "../api/adminApi";
import { formatDate, toCleanDate } from "../utils/dateUtils";
import {
  isFreeEntry,
  detectShiftCategory,
  calculateShiftHours,
  downloadCSVFile,
} from "../utils/shiftUtils";

import ShareReportEmailModal from "../components/admin/ShareReportEmailModal";
import UserShiftDetailModal from "../components/admin/UserShiftDetailModal";

export default function ShiftLogsPage({ onBack }) {
  const [loading, setLoading] = useState(false);
  const [usersData, setUsersData] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [timeFilter, setTimeFilter] = useState("month");
  const [selectedMonth, setSelectedMonth] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(
      2,
      "0",
    )}`,
  );
  const [selectedYear, setSelectedYear] = useState(
    String(new Date().getFullYear()),
  );

  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const fetchAttendanceSummary = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAttendanceSummary();
      if (data.success) {
        setUsersData(data.users || []);
      }
    } catch (err) {
      console.error("Error loading attendance summary:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAttendanceSummary();
  }, [fetchAttendanceSummary]);

  const filteredUsers = useMemo(() => {
    return usersData.filter((u) => {
      const roleLower = (u.role || "").toLowerCase();
      const isAdmin = roleLower === "admin" || roleLower === "administrator";
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        (u.name || "").toLowerCase().includes(q) || roleLower.includes(q);
      return !isAdmin && matchesSearch;
    });
  }, [usersData, searchQuery]);

  const getUserStatsForPeriod = useCallback(
    (user) => {
      const shifts = (user.allShifts || [])
        .filter((s) => !isFreeEntry(s))
        .map((s) => ({ ...s, date: toCleanDate(s.date) }));

      const periodShifts = shifts.filter((s) => {
        if (!s.date) return false;
        if (timeFilter === "month") return s.date.startsWith(selectedMonth);
        if (timeFilter === "year") return s.date.startsWith(selectedYear);
        return true;
      });

      let monthlyHours = 0;
      let yearlyHours = 0;
      let totalWorkedDays = 0;

      shifts.forEach((s) => {
        if (detectShiftCategory(s) !== "regulär") return;
        const hrs = calculateShiftHours(s);
        const shiftDateStr = s.date || "";

        if (shiftDateStr.startsWith(selectedMonth)) {
          monthlyHours += hrs;
          totalWorkedDays += 1;
        }
        if (shiftDateStr.startsWith(selectedYear)) {
          yearlyHours += hrs;
        }
      });

      const avgDailyHours =
        totalWorkedDays > 0
          ? (monthlyHours / totalWorkedDays).toFixed(2)
          : "0.00";

      const periodHolidaysPending = periodShifts.filter(
        (s) =>
          detectShiftCategory(s) === "urlaub" &&
          (!s.approval_status ||
            String(s.approval_status).toLowerCase() === "pending"),
      ).length;

      const periodHolidaysApproved = periodShifts.filter(
        (s) =>
          detectShiftCategory(s) === "urlaub" &&
          String(s.approval_status || "").toLowerCase() === "approved",
      ).length;

      const yearlyApprovedHolidays = shifts.filter((s) => {
        if (!s.date) return false;
        return (
          s.date.startsWith(selectedYear) &&
          detectShiftCategory(s) === "urlaub" &&
          String(s.approval_status || "").toLowerCase() === "approved"
        );
      }).length;

      const periodSickDays = periodShifts.filter(
        (s) =>
          detectShiftCategory(s) === "krank" &&
          String(s.approval_status || "").toLowerCase() === "approved",
      ).length;

      const regularShifts = periodShifts.filter(
        (s) => detectShiftCategory(s) === "regulär",
      ).length;

      const totalAllowance = user.annualAllowance || 30;
      const remainingYearly = Math.max(
        0,
        totalAllowance - yearlyApprovedHolidays,
      );

      return {
        periodShifts,
        regularShifts,
        periodHolidays: periodHolidaysApproved,
        periodHolidaysPending,
        periodSickDays,
        totalAllowance,
        takenYearly: yearlyApprovedHolidays,
        remainingYearly,
        dailyAvgHours: avgDailyHours,
        monthlyHours: monthlyHours.toFixed(2),
        yearlyHours: yearlyHours.toFixed(2),
        workedDaysCount: totalWorkedDays,
      };
    },
    [timeFilter, selectedMonth, selectedYear],
  );

  const exportToCSV = () => {
    const headers = [
      "Staff Name",
      "Role",
      "Worked Shifts",
      "Daily Avg Hours",
      "Monthly Hours",
      "Yearly Hours",
      "Holiday Allowance",
      `Taken Holidays (${timeFilter})`,
      "Taken Yearly Holidays",
      "Remaining Holidays",
      `Sick Days (${timeFilter})`,
    ];

    const rows = filteredUsers.map((user) => {
      const stats = getUserStatsForPeriod(user);
      return [
        `"${user.name}"`,
        `"${user.role}"`,
        stats.regularShifts,
        stats.dailyAvgHours,
        stats.monthlyHours,
        stats.yearlyHours,
        stats.totalAllowance,
        stats.periodHolidays,
        stats.takenYearly,
        stats.remainingYearly,
        stats.periodSickDays,
      ].join(",");
    });

    downloadCSVFile(
      `stabi_staff_attendance_${timeFilter}_${selectedMonth}.csv`,
      [headers.join(","), ...rows],
    );
  };

  const exportSingleUserCSV = (user, stats) => {
    const headers = ["Date", "Tour", "Start", "End", "Hours", "Status", "Note"];
    const rows = (stats.periodShifts || [])
      .filter((s) => !isFreeEntry(s))
      .map((s) =>
        [
          `"${formatDate(s.date)}"`,
          `"${s.tour || "Standard"}"`,
          `"${s.shift_start || "-"}"`,
          `"${s.shift_end || "-"}"`,
          `"${calculateShiftHours(s)}"`,
          `"${s.approval_status || "Pending"}"`,
          `"${s.bemerkung || ""}"`,
        ].join(","),
      );

    downloadCSVFile(
      `stabi_log_${user.name.replace(/\s+/g, "_")}_${selectedMonth}.csv`,
      [
        `"Mitarbeiter Log: ${user.name}"`,
        `"Monatliche Std: ${stats.monthlyHours} hrs | Jährliche Std: ${stats.yearlyHours} hrs"`,
        "",
        headers.join(","),
        ...rows,
      ],
    );
  };

  const summaryPayload = useMemo(
    () =>
      filteredUsers.map((user) => {
        const stats = getUserStatsForPeriod(user);
        return {
          name: user.name,
          role: user.role,
          shifts: stats.regularShifts,
          monthlyHours: stats.monthlyHours,
          yearlyHours: stats.yearlyHours,
          takenHolidays: stats.periodHolidays,
          yearlyTaken: stats.takenYearly,
          remainingHolidays: stats.remainingYearly,
          sickDays: stats.periodSickDays,
        };
      }),
    [filteredUsers, getUserStatsForPeriod],
  );

  const handleApprovalAction = async (shiftId, userRole, newStatus) => {
    setUpdatingStatusId(shiftId);
    try {
      const data = await approveLeave({
        shiftId,
        role: userRole,
        status: newStatus,
      });

      if (data.success) {
        fetchAttendanceSummary();
        setSelectedUserDetail((prev) => {
          if (!prev) return null;
          const updatedShifts = prev.stats.periodShifts.map((s) =>
            s.id === shiftId ? { ...s, approval_status: newStatus } : s,
          );
          return {
            ...prev,
            stats: { ...prev.stats, periodShifts: updatedShifts },
          };
        });
      }
    } catch (err) {
      console.error("Error updating leave status:", err);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  return (
    <div className="space-y-6">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #printable-report, #printable-report * { visibility: visible; }
          #printable-report {
            position: absolute; left: 0; top: 0; width: 100%;
            background: white !important; color: black !important; padding: 20px;
          }
          #printable-report table { color: black !important; border-collapse: collapse; width: 100%; }
          #printable-report th, #printable-report td { border: 1px solid #ccc !important; padding: 8px !important; color: black !important; }
          .no-print { display: none !important; }
        }
      `}</style>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-xl no-print">
        <div className="flex items-center space-x-3">
          <button
            onClick={onBack}
            className="p-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition cursor-pointer mr-2"
            title="Back to Command Center"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="p-3 bg-teal-600 rounded-lg text-white">
            <Users size={28} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">
              Staff Attendance & Work Hours Tracking
            </h2>
            <p className="text-slate-400 text-sm">
              Overview of employee working hours, vacation days, and sick leave
              logs (Admins excluded).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportToCSV}
            className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shadow"
          >
            <Download size={14} />
            <span>CSV Export</span>
          </button>

          <button
            onClick={() => window.print()}
            className="flex items-center space-x-1.5 bg-rose-600 hover:bg-rose-500 text-white px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shadow"
          >
            <FileText size={14} />
            <span>PDF Druck</span>
          </button>

          <button
            onClick={() => setShowEmailModal(true)}
            className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shadow"
          >
            <Mail size={14} />
            <span>Bericht Per E-Mail</span>
          </button>

          <button
            onClick={fetchAttendanceSummary}
            disabled={loading}
            className="flex items-center space-x-1.5 bg-slate-700 hover:bg-slate-600 text-white px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>Aktualisieren</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 shadow-md flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="relative flex-1 min-w-[240px]">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            placeholder="Mitarbeiter suchen..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex bg-slate-900 p-1 rounded-lg border border-slate-700">
            <button
              onClick={() => setTimeFilter("month")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                timeFilter === "month"
                  ? "bg-teal-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Monatsansicht
            </button>
            <button
              onClick={() => setTimeFilter("year")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                timeFilter === "year"
                  ? "bg-teal-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Jahresansicht
            </button>
          </div>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500"
          >
            {Array.from(
              { length: 6 },
              (_, i) => new Date().getFullYear() - 2 + i,
            ).map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>

          {timeFilter === "month" && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500"
            />
          )}
        </div>
      </div>

      {/* Table */}
      <div
        id="printable-report"
        className="bg-slate-800 border border-slate-700 rounded-xl shadow-xl overflow-hidden"
      >
        <div className="p-4 bg-slate-900 text-white border-b border-slate-700 hidden print:block">
          <h1 className="text-xl font-bold">
            STABI Logistics — Mitarbeiter Arbeitszeiten & Urlaubsübersicht
          </h1>
          <p className="text-xs text-slate-400">
            Zeitraum: {timeFilter === "month" ? selectedMonth : selectedYear}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-900/80 text-xs text-slate-400 uppercase border-b border-slate-700">
              <tr>
                <th className="px-5 py-4">Mitarbeiter</th>
                <th className="px-5 py-4">Rolle</th>
                <th className="px-5 py-4">
                  Arbeitsstunden (Tage / Monat / Jahr)
                </th>
                <th className="px-5 py-4">Genommener Urlaub</th>
                <th className="px-5 py-4">Kranktage</th>
                <th className="px-5 py-4 text-left">Urlaubsanspruch Status</th>
                <th className="px-5 py-4 no-print text-right">Aktionen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/60">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan="7"
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    Keine Mitarbeiteraufzeichnungen gefunden.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const stats = getUserStatsForPeriod(user);
                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-700/30 transition"
                    >
                      <td className="px-5 py-4 font-bold text-white flex items-center gap-2">
                        <Truck size={16} className="text-blue-400" />
                        {user.name}
                      </td>
                      <td className="px-5 py-4 text-xs font-semibold text-slate-400">
                        {user.role}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-col text-xs font-semibold">
                          <span className="text-blue-400">
                            Monat: <strong>{stats.monthlyHours} Std.</strong> (
                            {stats.regularShifts} Schichten)
                          </span>
                          <span className="text-slate-400 text-[11px]">
                            Geleistete Arbeitstage: {stats.workedDaysCount} Tage
                            | Ø pro Tag: {stats.dailyAvgHours}h | Jahr (
                            {selectedYear}): {stats.yearlyHours}h
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-bold inline-flex items-center gap-1">
                          <Palmtree size={12} />
                          {stats.periodHolidays} Tage ({timeFilter})
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {stats.periodSickDays > 0 ? (
                          <span className="px-2.5 py-1 bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg text-xs font-semibold flex items-center gap-1 w-max">
                            <Stethoscope size={12} /> {stats.periodSickDays}{" "}
                            Tage
                          </span>
                        ) : (
                          <span className="text-slate-500 text-xs">0 Tage</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-bold flex items-center gap-1">
                              <Palmtree size={12} />
                              {stats.periodHolidays} Genehmigte Tage
                            </span>

                            {stats.periodHolidaysPending > 0 && (
                              <span className="px-2.5 py-1 bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 rounded-lg text-[10px] font-bold uppercase animate-pulse flex items-center gap-1">
                                <Clock size={11} />
                                {stats.periodHolidaysPending} Ausstehend
                              </span>
                            )}
                          </div>

                          <span className="text-xs text-slate-400 font-medium">
                            Jahresurlaub ({selectedYear}):{" "}
                            <strong className="text-white">
                              {stats.takenYearly}
                            </strong>{" "}
                            / {stats.totalAllowance} (Resturlaub:{" "}
                            <strong className="text-emerald-400">
                              {stats.remainingYearly}
                            </strong>
                            )
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right no-print">
                        <button
                          onClick={() => setSelectedUserDetail({ user, stats })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-600/20 hover:bg-teal-600/30 text-teal-400 border border-teal-500/30 rounded-lg text-xs font-semibold transition cursor-pointer"
                        >
                          <span>Protokoll Prüfen</span>
                          <ChevronRight size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ShareReportEmailModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        timeFilter={timeFilter}
        selectedMonth={selectedMonth}
        summaryPayload={summaryPayload}
      />

      <UserShiftDetailModal
        selectedUserDetail={selectedUserDetail}
        onClose={() => setSelectedUserDetail(null)}
        onExportUserCSV={exportSingleUserCSV}
        onApprovalAction={handleApprovalAction}
        updatingStatusId={updatingStatusId}
      />
    </div>
  );
}
