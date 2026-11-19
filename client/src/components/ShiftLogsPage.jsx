import React, { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import {
  Users,
  Truck,
  Calendar,
  Search,
  Palmtree,
  Stethoscope,
  Clock,
  MapPin,
  X,
  ChevronRight,
  ArrowLeft,
  RefreshCw,
  Download,
  FileText,
  Mail,
  Send,
  CheckCircle2,
  List,
} from "lucide-react";
import ShiftCalendarWidget from "../components/ShiftCalendarWidget";

const formatDate = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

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

const calculateShiftHours = (s) => {
  if (isFreeEntry(s)) return 0.0;
  const existing = parseFloat(s.total_hours);
  if (!isNaN(existing) && existing > 0) return existing;

  if (s.shift_start && s.shift_end) {
    try {
      const [startH, startM] = s.shift_start.split(":").map(Number);
      const [endH, endM] = s.shift_end.split(":").map(Number);
      const startMinutes = startH * 60 + (startM || 0);
      const endMinutes = endH * 60 + (endM || 0);
      let diff = endMinutes - startMinutes;
      if (diff < 0) diff += 24 * 60;
      return parseFloat((diff / 60).toFixed(2));
    } catch {
      return 0.0;
    }
  }
  return 0.0;
};

const groupContiguousShifts = (shiftsList) => {
  const sorted = [...shiftsList]
    .filter((s) => !isFreeEntry(s))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const result = [];
  let i = 0;

  while (i < sorted.length) {
    const current = sorted[i];
    const remark = (current.bemerkung || "").toLowerCase();
    const tourStr = (current.tour || "").toLowerCase();
    const isHoliday =
      current.shift_type === "urlaub" ||
      tourStr === "urlaub" ||
      tourStr.includes("urlaub") ||
      remark.includes("urlaub") ||
      remark.includes("holiday");
    const isSick =
      current.shift_type === "krank" ||
      tourStr === "krankmeldung" ||
      tourStr.includes("krank") ||
      remark.includes("krank") ||
      remark.includes("sick");

    if (!isHoliday && !isSick) {
      result.push({
        ...current,
        isGroup: false,
        displayDate: formatDate(current.date),
        calculatedHours: calculateShiftHours(current),
      });
      i++;
      continue;
    }

    const group = [current];
    let j = i + 1;
    while (j < sorted.length) {
      const next = sorted[j];
      const nextTour = (next.tour || "").toLowerCase();
      const nextRemark = (next.bemerkung || "").toLowerCase();
      const nextHoliday =
        next.shift_type === "urlaub" ||
        nextTour === "urlaub" ||
        nextTour.includes("urlaub") ||
        nextRemark.includes("urlaub") ||
        nextRemark.includes("holiday");
      const nextSick =
        next.shift_type === "krank" ||
        nextTour === "krankmeldung" ||
        nextTour.includes("krank") ||
        nextRemark.includes("krank") ||
        nextRemark.includes("sick");

      const sameType = (isHoliday && nextHoliday) || (isSick && nextSick);
      const currStatus = (current.approval_status || "pending").toLowerCase();
      const nextStatus = (next.approval_status || "pending").toLowerCase();
      const sameStatus = nextStatus === currStatus;

      const currD = new Date(group[group.length - 1].date);
      const nextD = new Date(next.date);
      const diffDays = Math.round((nextD - currD) / (1000 * 60 * 60 * 24));

      if (sameType && sameStatus && diffDays === 1) {
        group.push(next);
        j++;
      } else {
        break;
      }
    }

    if (group.length > 1) {
      const startDate = formatDate(group[0].date);
      const endDate = formatDate(group[group.length - 1].date);
      result.push({
        ...current,
        isGroup: true,
        groupItems: group,
        displayDate: `${startDate} bis ${endDate} (${group.length} Tage)`,
        calculatedHours: 0,
      });
    } else {
      result.push({
        ...current,
        isGroup: false,
        displayDate: formatDate(current.date),
        calculatedHours: 0,
      });
    }
    i = j;
  }
  return result.reverse();
};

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
  const [recipientEmail, setRecipientEmail] = useState("");
  const [emailSending, setEmailSending] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState("");
  const [emailError, setEmailError] = useState("");
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [inspectModalTab, setInspectModalTab] = useState("calendar");

  const fetchAttendanceSummary = useCallback(async () => {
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
        setUsersData(res.data.users || []);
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
        u.name.toLowerCase().includes(q) || roleLower.includes(q);
      return !isAdmin && matchesSearch;
    });
  }, [usersData, searchQuery]);

  const getUserStatsForPeriod = (user) => {
    const shifts = (user.allShifts || []).filter((s) => !isFreeEntry(s));

    const periodShifts = shifts.filter((s) => {
      if (!s.date) return false;
      if (timeFilter === "month") return s.date.startsWith(selectedMonth);
      if (timeFilter === "year") return s.date.startsWith(selectedYear);
      return true;
    });

    const isHolidayShift = (s) => {
      const r = (s.bemerkung || "").toLowerCase();
      const t = (s.tour || "").toLowerCase();
      return (
        s.shift_type === "urlaub" ||
        t === "urlaub" ||
        t.includes("urlaub") ||
        r.includes("urlaub") ||
        r.includes("holiday")
      );
    };

    const isSickShift = (s) => {
      const r = (s.bemerkung || "").toLowerCase();
      const t = (s.tour || "").toLowerCase();
      return (
        s.shift_type === "krank" ||
        t === "krankmeldung" ||
        t.includes("krank") ||
        r.includes("krank") ||
        r.includes("sick")
      );
    };

    let monthlyHours = 0;
    let yearlyHours = 0;
    let totalWorkedDays = 0;

    shifts.forEach((s) => {
      if (isHolidayShift(s) || isSickShift(s) || isFreeEntry(s)) return;
      const hrs = calculateShiftHours(s);
      const shiftDateStr = (s.date || "").substring(0, 10);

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
        isHolidayShift(s) &&
        (!s.approval_status ||
          String(s.approval_status).toLowerCase() === "pending"),
    ).length;

    const periodHolidaysApproved = periodShifts.filter(
      (s) =>
        isHolidayShift(s) &&
        String(s.approval_status || "").toLowerCase() === "approved",
    ).length;

    const yearlyApprovedHolidays = shifts.filter((s) => {
      if (!s.date) return false;
      const isThisYear = s.date.startsWith(selectedYear);
      const isApproved =
        String(s.approval_status || "").toLowerCase() === "approved";
      return isThisYear && isHolidayShift(s) && isApproved;
    }).length;

    const periodSickDays = periodShifts.filter(
      (s) =>
        isSickShift(s) &&
        String(s.approval_status || "").toLowerCase() === "approved",
    ).length;

    const regularShifts = periodShifts.filter(
      (s) => !isHolidayShift(s) && !isSickShift(s) && !isFreeEntry(s),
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
  };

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
      ];
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `stabi_staff_attendance_${timeFilter}_${selectedMonth}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportSingleUserCSV = (user, stats) => {
    const headers = ["Date", "Tour", "Start", "End", "Hours", "Status", "Note"];
    const rows = (stats.periodShifts || [])
      .filter((s) => !isFreeEntry(s))
      .map((s) => [
        `"${formatDate(s.date)}"`,
        `"${s.tour || "Standard"}"`,
        `"${s.shift_start || "-"}"`,
        `"${s.shift_end || "-"}"`,
        `"${calculateShiftHours(s)}"`,
        `"${s.approval_status || "Pending"}"`,
        `"${s.bemerkung || ""}"`,
      ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [
        `"Mitarbeiter Log: ${user.name}"`,
        `"Monatliche Std: ${stats.monthlyHours} hrs | Jährliche Std: ${stats.yearlyHours} hrs"`,
        "",
        headers.join(","),
        ...rows.map((e) => e.join(",")),
      ].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `stabi_log_${user.name.replace(/\s+/g, "_")}_${selectedMonth}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = () => {
    window.print();
  };

  const handleSendEmailReport = async (e) => {
    e.preventDefault();
    setEmailError("");
    setEmailSuccess("");

    if (!recipientEmail) {
      setEmailError("Please enter a valid email address.");
      return;
    }

    setEmailSending(true);
    try {
      const token = localStorage.getItem("token");

      const summaryPayload = filteredUsers.map((user) => {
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
      });

      const res = await axios.post(
        "http://localhost:5001/api/admin/share-attendance-report",
        {
          recipientEmail,
          period: timeFilter,
          selectedMonth,
          summaryData: summaryPayload,
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (res.data.success) {
        setEmailSuccess("Attendance report sent successfully!");
        setRecipientEmail("");
      }
    } catch (err) {
      setEmailError(
        err.response?.data?.error || "Failed to send email. Please try again.",
      );
    } finally {
      setEmailSending(false);
    }
  };

  const handleApprovalAction = async (shiftId, userRole, newStatus) => {
    setUpdatingStatusId(shiftId);
    try {
      const token = localStorage.getItem("token");
      const res = await axios.patch(
        "http://localhost:5001/api/admin/approve-leave",
        { shiftId, role: userRole, status: newStatus },
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (res.data.success) {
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
          body * {
            visibility: hidden;
          }
          #printable-report, #printable-report * {
            visibility: visible;
          }
          #printable-report {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white !important;
            color: black !important;
            padding: 20px;
          }
          #printable-report table {
            color: black !important;
            border-collapse: collapse;
            width: 100%;
          }
          #printable-report th, #printable-report td {
            border: 1px solid #ccc !important;
            padding: 8px !important;
            color: black !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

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
            onClick={handleExportPDF}
            className="flex items-center space-x-1.5 bg-rose-600 hover:bg-rose-500 text-white px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shadow"
          >
            <FileText size={14} />
            <span>PDF Druck</span>
          </button>

          <button
            onClick={() => {
              setShowEmailModal(true);
              setEmailSuccess("");
              setEmailError("");
            }}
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
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-bold flex items-center gap-1">
                            <Palmtree size={12} />
                            {stats.periodHolidays} Tage ({timeFilter})
                          </span>
                        </div>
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

      {showEmailModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4 text-white">
            <div className="flex items-center justify-between border-b border-slate-700 pb-3">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Mail size={18} className="text-blue-400" /> Bericht teilen (HR
                / Steuerberater)
              </h3>
              <button
                onClick={() => setShowEmailModal(false)}
                className="p-1 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg transition"
              >
                <X size={18} />
              </button>
            </div>

            {emailSuccess && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-lg text-xs flex items-center gap-2">
                <CheckCircle2 size={16} />
                <span>{emailSuccess}</span>
              </div>
            )}

            {emailError && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg text-xs">
                {emailError}
              </div>
            )}

            <form onSubmit={handleSendEmailReport} className="space-y-4">
              <div>
                <label className="block text-slate-300 text-xs font-medium mb-1.5">
                  Empfänger E-Mail-Adresse (HR / Lohnbuchhaltung)
                </label>
                <input
                  type="email"
                  required
                  placeholder="z.B. hr@stabi-logistics.de"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEmailModal(false)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={emailSending}
                  className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <Send size={14} />
                  <span>{emailSending ? "Senden..." : "Bericht Senden"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedUserDetail && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-white">
            <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold flex items-center gap-2">
                  {selectedUserDetail.user.name}
                </h3>
                <p className="text-slate-400 text-xs mt-0.5">
                  Rolle: {selectedUserDetail.user.role} | Monatsstunden:{" "}
                  <strong className="text-blue-400">
                    {selectedUserDetail.stats.monthlyHours} Std.
                  </strong>{" "}
                  | Resturlaub:{" "}
                  <span className="text-emerald-400 font-bold">
                    {selectedUserDetail.stats.remainingYearly} Tage
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    exportSingleUserCSV(
                      selectedUserDetail.user,
                      selectedUserDetail.stats,
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition cursor-pointer shadow"
                  title="Einzelnen Mitarbeiter-Export herunterladen"
                >
                  <Download size={14} />
                  <span>CSV Export</span>
                </button>

                <button
                  onClick={() => setSelectedUserDetail(null)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-900/60 border-b border-slate-700 flex items-center justify-start gap-2 text-xs">
              <button
                type="button"
                onClick={() => setInspectModalTab("calendar")}
                className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
                  inspectModalTab === "calendar"
                    ? "bg-blue-600 text-white shadow-md"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
                }`}
              >
                <Calendar size={15} /> Visueller Kalender
              </button>
              <button
                type="button"
                onClick={() => setInspectModalTab("list")}
                className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
                  inspectModalTab === "list"
                    ? "bg-blue-600 text-white shadow-md"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
                }`}
              >
                <List size={15} /> Listenansicht (Gruppiert)
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-3 flex-1">
              {inspectModalTab === "calendar" ? (
                <div className="bg-slate-900 p-4 rounded-xl border border-slate-700/60">
                  <h4 className="text-xs font-bold text-slate-400 mb-2 uppercase tracking-wider">
                    Anwesenheitsübersicht (Klick auf ein Datum für Details)
                  </h4>
                  <ShiftCalendarWidget
                    shifts={(
                      selectedUserDetail.stats.periodShifts ||
                      selectedUserDetail.shifts ||
                      []
                    ).filter((s) => !isFreeEntry(s))}
                  />
                </div>
              ) : selectedUserDetail.stats.periodShifts.length === 0 ? (
                <p className="text-slate-500 text-center py-8 text-xs">
                  Keine Einträge für diesen Zeitraum gefunden.
                </p>
              ) : (
                groupContiguousShifts(
                  selectedUserDetail.stats.periodShifts,
                ).map((s, idx) => {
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
                  const statusLower = (s.approval_status || "").toLowerCase();
                  const isPending =
                    (isHoliday || isSick) &&
                    (!statusLower || statusLower === "pending");
                  const shiftHours = calculateShiftHours(s);

                  return (
                    <div
                      key={s.id || idx}
                      className={`p-4 rounded-xl border text-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${
                        isHoliday
                          ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                          : isSick
                            ? "bg-red-500/10 border-red-500/30 text-red-300"
                            : "bg-slate-900 border-slate-700 text-slate-200"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white flex items-center gap-1 text-xs">
                            <Calendar size={13} /> {s.displayDate}
                          </span>
                          {isHoliday && (
                            <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded text-[10px] font-bold">
                              URLAUB
                            </span>
                          )}
                          {isSick && (
                            <span className="px-2 py-0.5 bg-red-500/20 text-red-400 rounded text-[10px] font-bold">
                              KRANKMELDUNG
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              statusLower === "approved"
                                ? "bg-emerald-500/20 text-emerald-400"
                                : statusLower === "rejected"
                                  ? "bg-red-500/20 text-red-400"
                                  : "bg-yellow-500/20 text-yellow-400 animate-pulse"
                            }`}
                          >
                            {statusLower === "approved"
                              ? "Approved"
                              : statusLower === "rejected"
                                ? "Rejected"
                                : isHoliday || isSick
                                  ? "Pending"
                                  : "Approved"}
                          </span>
                        </div>

                        {!isHoliday && !isSick && (
                          <div className="text-xs text-slate-400 flex items-center gap-3 pt-1">
                            <span className="flex items-center gap-1 font-medium text-blue-300">
                              <Clock size={12} /> {s.shift_start} -{" "}
                              {s.shift_end} ({shiftHours} Std.)
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin size={12} /> Tour: {s.tour}
                            </span>
                          </div>
                        )}

                        {s.bemerkung && (
                          <p className="text-xs italic text-slate-300 pt-1">
                            "{s.bemerkung}"
                          </p>
                        )}
                      </div>

                      {isPending && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              handleApprovalAction(
                                s.id,
                                selectedUserDetail.user.role,
                                "approved",
                              )
                            }
                            disabled={updatingStatusId === s.id}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            Genehmigen
                          </button>
                          <button
                            onClick={() =>
                              handleApprovalAction(
                                s.id,
                                selectedUserDetail.user.role,
                                "rejected",
                              )
                            }
                            disabled={updatingStatusId === s.id}
                            className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            Ablehnen
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 bg-slate-900 border-t border-slate-700 text-right">
              <button
                onClick={() => setSelectedUserDetail(null)}
                className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm font-medium transition cursor-pointer"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
