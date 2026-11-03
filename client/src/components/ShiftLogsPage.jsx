import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  Users,
  Truck,
  UserCheck,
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

const toCleanDate = (val) => {
  if (!val) return "";
  if (typeof val === "string" && val.length >= 10 && val.includes("-")) {
    return val.substring(0, 10);
  }
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val).substring(0, 10);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// Helper to group contiguous leave dates together for admin logs
const groupContiguousShifts = (shiftsList) => {
  const sorted = [...shiftsList].sort(
    (a, b) => new Date(a.date) - new Date(b.date),
  );
  const result = [];
  let i = 0;

  while (i < sorted.length) {
    const current = sorted[i];
    const remark = (current.bemerkung || "").toLowerCase();
    const tourStr = (current.tour || "").toLowerCase();
    const isHoliday =
      current.shift_type === "urlaub" ||
      tourStr.includes("urlaub") ||
      remark.includes("urlaub");
    const isSick =
      current.shift_type === "krank" ||
      tourStr.includes("krank") ||
      remark.includes("krank");

    if (!isHoliday && !isSick) {
      result.push({
        ...current,
        isGroup: false,
        displayDate: formatDate(current.date),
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
        nextTour.includes("urlaub") ||
        nextRemark.includes("urlaub");
      const nextSick =
        next.shift_type === "krank" ||
        nextTour.includes("krank") ||
        nextRemark.includes("krank");

      const sameType = (isHoliday && nextHoliday) || (isSick && nextSick);
      const sameStatus = next.approval_status === current.approval_status;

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
      });
    } else {
      result.push({
        ...current,
        isGroup: false,
        displayDate: formatDate(current.date),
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
  const [timeFilter, setTimeFilter] = useState("month"); // 'month' | 'year' | 'all'
  const [selectedMonth, setSelectedMonth] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(
      2,
      "0",
    )}`,
  );
  const [selectedUserDetail, setSelectedUserDetail] = useState(null);

  // Email Sharing Modal State
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [emailSending, setEmailSending] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState("");
  const [emailError, setEmailError] = useState("");
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [inspectModalTab, setInspectModalTab] = useState("calendar"); // "calendar" | "list"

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

  const getUserStatsForPeriod = (user) => {
    const shifts = user.allShifts || [];

    const periodShifts = shifts.filter((s) => {
      if (!s.date) return false;
      if (timeFilter === "month") return s.date.startsWith(selectedMonth);
      if (timeFilter === "year")
        return s.date.startsWith(selectedMonth.slice(0, 4));
      return true;
    });

    const isHolidayShift = (s) => {
      const r = (s.bemerkung || "").toLowerCase();
      return (
        s.tour === "Urlaub" || r.includes("urlaub") || r.includes("holiday")
      );
    };

    const isSickShift = (s) => {
      const r = (s.bemerkung || "").toLowerCase();
      return (
        s.tour === "Krankmeldung" || r.includes("krank") || r.includes("sick")
      );
    };

    const periodHolidaysPending = periodShifts.filter(
      (s) => isHolidayShift(s) && s.approval_status === "pending",
    ).length;

    const periodHolidaysApproved = periodShifts.filter(
      (s) =>
        isHolidayShift(s) &&
        (s.approval_status === "approved" || !s.approval_status),
    ).length;

    const yearlyApprovedHolidays = shifts.filter((s) => {
      if (!s.date) return false;
      const currentYear = new Date().getFullYear().toString();
      const isThisYear = s.date.startsWith(currentYear);
      const isApproved = s.approval_status === "approved" || !s.approval_status;
      return isThisYear && isHolidayShift(s) && isApproved;
    }).length;

    const periodSickDays = periodShifts.filter(
      (s) =>
        isSickShift(s) &&
        (s.approval_status === "approved" || !s.approval_status),
    ).length;

    const regularShifts = periodShifts.filter(
      (s) => !isHolidayShift(s) && !isSickShift(s),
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
    };
  };

  const filteredUsers = usersData.filter((u) => {
    const q = searchQuery.toLowerCase();
    return u.name.toLowerCase().includes(q) || u.role.toLowerCase().includes(q);
  });

  const exportToCSV = () => {
    const headers = [
      "Staff Name",
      "Role",
      "Worked Shifts",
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
      `staff_attendance_report_${timeFilter}_${selectedMonth}.csv`,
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
              Staff Attendance & Holiday Tracking
            </h2>
            <p className="text-slate-400 text-sm">
              Overview of holiday entitlements, consumed vacation days, and sick
              leave logs.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportToCSV}
            className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shadow"
          >
            <Download size={14} />
            <span>CSV</span>
          </button>

          <button
            onClick={handleExportPDF}
            className="flex items-center space-x-1.5 bg-rose-600 hover:bg-rose-500 text-white px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shadow"
          >
            <FileText size={14} />
            <span>PDF</span>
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
            <span>Email Report</span>
          </button>

          <button
            onClick={fetchAttendanceSummary}
            disabled={loading}
            className="flex items-center space-x-1.5 bg-slate-700 hover:bg-slate-600 text-white px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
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
            placeholder="Search staff member..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="flex bg-slate-900 p-1 rounded-lg border border-slate-700">
            <button
              onClick={() => setTimeFilter("month")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                timeFilter === "month"
                  ? "bg-teal-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Monthly View
            </button>
            <button
              onClick={() => setTimeFilter("year")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                timeFilter === "year"
                  ? "bg-teal-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Yearly View
            </button>
          </div>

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
            Staff Attendance & Leave Summary Report
          </h1>
          <p className="text-xs text-slate-400">
            Period:{" "}
            {timeFilter === "month"
              ? selectedMonth
              : `${new Date().getFullYear()}`}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-900/80 text-xs text-slate-400 uppercase border-b border-slate-700">
              <tr>
                <th className="px-5 py-4">Staff Member</th>
                <th className="px-5 py-4">Role</th>
                <th className="px-5 py-4">Worked Shifts</th>
                <th className="px-5 py-4">
                  Holiday Allowance ({new Date().getFullYear()})
                </th>
                <th className="px-5 py-4">Sick Leave (Period)</th>
                <th className="px-5 py-4 no-print">Actions</th>
                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Leave & Allowance Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/60">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan="7"
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    No staff records found.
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
                      <td className="px-5 py-4 font-semibold text-blue-400">
                        {stats.regularShifts} Shifts
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-bold flex items-center gap-1">
                            <Palmtree size={12} />
                            {stats.periodHolidays} Used ({timeFilter})
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        {stats.periodSickDays > 0 ? (
                          <span className="px-2.5 py-1 bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg text-xs font-semibold flex items-center gap-1 w-max">
                            <Stethoscope size={12} /> {stats.periodSickDays}{" "}
                            Days
                          </span>
                        ) : (
                          <span className="text-slate-500 text-xs">0 Days</span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right no-print">
                        <button
                          onClick={() => setSelectedUserDetail({ user, stats })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-600/20 hover:bg-teal-600/30 text-teal-400 border border-teal-500/30 rounded-lg text-xs font-semibold transition cursor-pointer"
                        >
                          <span>Inspect Logs</span>
                          <ChevronRight size={14} />
                        </button>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-bold flex items-center gap-1">
                              <Palmtree size={12} />
                              {stats.periodHolidays} Approved Days
                            </span>

                            {stats.periodHolidaysPending > 0 && (
                              <span className="px-2.5 py-1 bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 rounded-lg text-[10px] font-bold uppercase animate-pulse flex items-center gap-1">
                                <Clock size={11} />
                                {stats.periodHolidaysPending} Pending Approval
                              </span>
                            )}
                          </div>

                          <span className="text-xs text-slate-400 font-medium">
                            Yearly Used:{" "}
                            <strong className="text-white">
                              {stats.takenYearly}
                            </strong>{" "}
                            / {stats.totalAllowance} (Remaining:{" "}
                            <strong className="text-emerald-400">
                              {stats.remainingYearly}
                            </strong>
                            )
                          </span>
                        </div>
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
                <Mail size={18} className="text-blue-400" /> Share Report via
                Email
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
                  Recipient Email Address (HR / Payroll)
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. hr@company.com"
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
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailSending}
                  className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <Send size={14} />
                  <span>{emailSending ? "Sending..." : "Send Report"}</span>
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
                <p className="text-slate-400 text-xs">
                  Role: {selectedUserDetail.user.role} | Holiday Remaining:{" "}
                  <span className="text-emerald-400 font-bold">
                    {selectedUserDetail.stats.remainingYearly} Days
                  </span>
                </p>
              </div>
              <button
                onClick={() => setSelectedUserDetail(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
              >
                <X size={20} />
              </button>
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
                    shifts={
                      selectedUserDetail.stats.periodShifts ||
                      selectedUserDetail.shifts ||
                      []
                    }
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
                  const isHoliday =
                    s.tour === "Urlaub" ||
                    s.shift_type === "urlaub" ||
                    remark.includes("urlaub") ||
                    remark.includes("holiday");
                  const isSick =
                    s.tour === "Krankmeldung" ||
                    s.shift_type === "krank" ||
                    remark.includes("krank") ||
                    remark.includes("sick");
                  const isPending = s.approval_status === "pending";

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
                              s.approval_status === "approved"
                                ? "bg-emerald-500/20 text-emerald-400"
                                : s.approval_status === "rejected"
                                  ? "bg-red-500/20 text-red-400"
                                  : "bg-yellow-500/20 text-yellow-400 animate-pulse"
                            }`}
                          >
                            {s.approval_status || "Approved"}
                          </span>
                        </div>

                        {!isHoliday && !isSick && (
                          <div className="text-xs text-slate-400 flex items-center gap-3 pt-1">
                            <span className="flex items-center gap-1">
                              <Clock size={12} /> {s.shift_start} -{" "}
                              {s.shift_end}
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
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
