import React, { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import {
  Truck,
  Users,
  KeyRound,
  FileText,
  X,
  Info,
  Bell,
  Send,
  CalendarCheck,
  Briefcase,
  Clock,
  MapPin,
  AlertTriangle,
} from "lucide-react";
import ChangePasswordModal from "./ChangePasswordModal";
import ShiftCalendarWidget from "./ShiftCalendarWidget";
import VehicleInspectionModal from "./VehicleInspectionModal";

const formatDate = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const getTodayLocalYMD = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const toCleanDate = (val) => {
  if (!val) return "";
  const str = String(val);

  if (str.includes("T")) {
    const dateObj = new Date(str);
    if (!isNaN(dateObj.getTime())) {
      const year = dateObj.getFullYear();
      const month = String(dateObj.getMonth() + 1).padStart(2, "0");
      const day = String(dateObj.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }

  if (str.length >= 10 && str.includes("-")) {
    return str.substring(0, 10);
  }

  return str.substring(0, 10);
};

const getDecimalHours = (start, end) => {
  if (!start || !end) return 0;
  const [startH, startM] = start.split(":").map(Number);
  const [endH, endM] = end.split(":").map(Number);
  let startTotalMins = startH * 60 + startM;
  let endTotalMins = endH * 60 + endM;
  if (endTotalMins <= startTotalMins) endTotalMins += 24 * 60;
  return Number(((endTotalMins - startTotalMins) / 60).toFixed(2));
};

const expandDateRanges = (shiftsArray = []) => {
  const result = [];
  shiftsArray.forEach((s) => {
    const startDateStr = toCleanDate(s.date);
    const endDateStr = toCleanDate(s.end_date || s.date);
    const remark = (s.bemerkung || "").toLowerCase();
    const tourStr = (s.tour || "").toLowerCase();
    let computedType = "regulär";

    if (
      s.shift_type === "urlaub" ||
      tourStr.includes("urlaub") ||
      remark.includes("urlaub")
    ) {
      computedType = "urlaub";
    } else if (
      s.shift_type === "krank" ||
      tourStr.includes("krank") ||
      remark.includes("krank")
    ) {
      computedType = "krank";
    }

    if (!startDateStr) return;

    if (startDateStr === endDateStr || !s.end_date) {
      result.push({
        ...s,
        date: startDateStr,
        shift_type: computedType,
        type: computedType,
      });
    } else {
      let currentStr = startDateStr;
      let safetyCounter = 0;
      while (currentStr <= endDateStr && safetyCounter < 365) {
        result.push({
          ...s,
          date: currentStr,
          shift_type: computedType,
          type: computedType,
        });
        const [y, m, d] = currentStr.split("-").map(Number);
        const nextDate = new Date(y, m - 1, d + 1);
        currentStr = `${nextDate.getFullYear()}-${String(
          nextDate.getMonth() + 1,
        ).padStart(2, "0")}-${String(nextDate.getDate()).padStart(2, "0")}`;
        safetyCounter++;
      }
    }
  });
  return result;
};

const getCurrentWorkWeekMonToFri = () => {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;

  const monday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + diffToMonday,
  );

  const workDays = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + i,
    );
    workDays.push(toCleanDate(d));
  }
  return workDays;
};

export default function UnifiedEmployeeDashboard({ user }) {
  const [rolePromptOpen, setRolePromptOpen] = useState(true);
  const [activeRole, setActiveRole] = useState(
    user.role === "codriver" ? "codriver" : "driver",
  );
  const [shiftType, setShiftType] = useState("regulär");
  const [durationMode, setDurationMode] = useState("single");
  const [didRefuel, setDidRefuel] = useState(false);

  const [leaveStats, setLeaveStats] = useState({
    annualAllowance: 30,
    takenYearlyHolidays: 0,
    remainingHolidays: 30,
    yearlySickDays: 0,
    shifts: [],
  });

  const [rawShifts, setRawShifts] = useState([]);
  const [reportedDamages, setReportedDamages] = useState([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [selectedMonth, setSelectedMonth] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(
      2,
      "0",
    )}`,
  );

  const [showBanner, setShowBanner] = useState(true);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  const [showWeeklyModal, setShowWeeklyModal] = useState(false);
  const [weeklyAlreadySentQuestion, setWeeklyAlreadySentQuestion] =
    useState(null);
  const [weeklyStatusMap, setWeeklyStatusMap] = useState({});

  const defaultFormState = {
    date: getTodayLocalYMD(),
    end_date: getTodayLocalYMD(),
    shift_start: "",
    shift_end: "",
    tour: "",
    kfz: "",
    abfahrt_km: "",
    ankunft_km: "",
    tanken_km: "",
    liters: "",
    fuel_cost: "",
    bemerkung: "",
  };

  const [formData, setFormData] = useState(defaultFormState);

  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [error, setError] = useState("");
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [isInspectionOpen, setIsInspectionOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState(null);

  const fetchEmployeeData = useCallback(async () => {
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get("http://localhost:5001/api/leave-stats", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res?.data) {
        setLeaveStats(res.data);
        const fetchedShifts = Array.isArray(res.data.shifts)
          ? res.data.shifts
          : [];
        setRawShifts(fetchedShifts);

        const leaveUpdates = fetchedShifts.filter((s) => {
          const isLeave =
            s.shift_type === "urlaub" ||
            s.shift_type === "krank" ||
            (s.tour || "").toLowerCase().includes("urlaub") ||
            (s.tour || "").toLowerCase().includes("krank");
          const status = (s.approval_status || "").toLowerCase();
          return isLeave && (status === "approved" || status === "rejected");
        });
        setUnreadNotificationsCount(leaveUpdates.length);
      }

      const damagesRes = await axios
        .get("http://localhost:5001/api/admin/vehicle-damages", {
          headers: { Authorization: `Bearer ${token}` },
        })
        .catch(() => null);

      if (damagesRes?.data?.damages) {
        setReportedDamages(damagesRes.data.damages);
      }
    } catch (err) {
      console.error("Error loading employee leave stats:", err);
    }
  }, []);

  useEffect(() => {
    fetchEmployeeData();
  }, [fetchEmployeeData]);

  const handleRoleChange = (newRole) => {
    setActiveRole(newRole);
    setSuccessMessage("");
    setError("");
    setFormData(defaultFormState);
    setDidRefuel(false);
    setIsInspectionOpen(false);
    setPendingPayload(null);
  };

  const handleShiftTypeChange = (newType) => {
    setShiftType(newType);
    setSuccessMessage("");
    setError("");
    setFormData(defaultFormState);
    setDidRefuel(false);
  };

  const calendarShifts = useMemo(
    () => expandDateRanges(leaveStats?.shifts || []),
    [leaveStats?.shifts],
  );

  const stats = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const currentMonthStr = `${currentYear}-${String(
      new Date().getMonth() + 1,
    ).padStart(2, "0")}`;

    const regularShifts = rawShifts.filter((s) => {
      const tourStr = (s.tour || "").toLowerCase();
      const remark = (s.bemerkung || "").toLowerCase();
      const isLeave =
        s.shift_type === "urlaub" ||
        s.shift_type === "krank" ||
        tourStr.includes("urlaub") ||
        tourStr.includes("krank") ||
        remark.includes("urlaub") ||
        remark.includes("krank");
      return !isLeave;
    });

    const shiftsThisMonth = regularShifts.filter((s) =>
      toCleanDate(s.date).startsWith(currentMonthStr),
    ).length;

    const shiftsThisYear = regularShifts.filter(
      (s) => new Date(s.date).getFullYear() === currentYear,
    ).length;

    return {
      shiftsThisMonth,
      shiftsThisYear,
      totalTrips: regularShifts.length,
      annualAllowance: leaveStats?.annualAllowance || 30,
      takenYearlyHolidays: leaveStats?.takenYearlyHolidays || 0,
      remainingHolidays: leaveStats?.remainingHolidays || 30,
      yearlySickDays: leaveStats?.yearlySickDays || 0,
    };
  }, [rawShifts, leaveStats]);

  const handleOpenNotifications = () => {
    setShowNotificationModal(true);
    setUnreadNotificationsCount(0);
  };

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

  const groupedHistoryShifts = useMemo(() => {
    const filtered = rawShifts.filter((s) => {
      const dateStr = toCleanDate(s.date);
      if (!dateStr) return false;
      if (selectedMonth && !dateStr.startsWith(selectedMonth)) return false;

      const remark = (s.bemerkung || "").toLowerCase();
      const tourStr = (s.tour || "").toLowerCase();
      const isHoliday =
        s.shift_type === "urlaub" ||
        tourStr.includes("urlaub") ||
        remark.includes("urlaub");
      const isSick =
        s.shift_type === "krank" ||
        tourStr.includes("krank") ||
        remark.includes("krank");

      if (historyFilter === "urlaub" && !isHoliday) return false;
      if (historyFilter === "krank" && !isSick) return false;
      if (historyFilter === "regulär" && (isHoliday || isSick)) return false;

      return true;
    });

    return groupContiguousShifts(filtered);
  }, [rawShifts, historyFilter, selectedMonth]);

  const groupedNotifications = useMemo(() => {
    const leaveUpdates = rawShifts.filter((s) => {
      const isLeave =
        s.shift_type === "urlaub" ||
        s.shift_type === "krank" ||
        (s.tour || "").toLowerCase().includes("urlaub") ||
        (s.tour || "").toLowerCase().includes("krank");
      const status = (s.approval_status || "").toLowerCase();
      return isLeave && (status === "approved" || status === "rejected");
    });
    return groupContiguousShifts(leaveUpdates);
  }, [rawShifts]);

  const workWeekDays = useMemo(() => getCurrentWorkWeekMonToFri(), []);

  const handlePrepareWeeklySubmission = () => {
    setWeeklyAlreadySentQuestion(null);
    const initialMap = {};
    workWeekDays.forEach((dateStr) => {
      const existing = rawShifts.find((s) => toCleanDate(s.date) === dateStr);
      if (existing) {
        const remark = (existing.bemerkung || "").toLowerCase();
        const tourStr = (existing.tour || "").toLowerCase();
        const isHoliday =
          existing.shift_type === "urlaub" ||
          tourStr.includes("urlaub") ||
          remark.includes("urlaub");
        const isSick =
          existing.shift_type === "krank" ||
          tourStr.includes("krank") ||
          remark.includes("krank");

        initialMap[dateStr] = {
          status: isHoliday ? "urlaub" : isSick ? "krank" : "shift",
          data: existing,
          appliedLabel: isHoliday
            ? "Urlaub beantragt / erfasst"
            : isSick
              ? "Krankmeldung erfasst"
              : "Schicht erfasst",
        };
      } else {
        initialMap[dateStr] = {
          status: "urlaub",
          data: null,
          appliedLabel: "Kein Eintrag (Urlaub / Frei / Krank wählen)",
        };
      }
    });
    setWeeklyStatusMap(initialMap);
    setShowWeeklyModal(true);
  };

  const handleSubmitWeeklyReport = async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("token");

      for (const dateStr of workWeekDays) {
        const item = weeklyStatusMap[dateStr];
        if (!item?.data && item?.status) {
          await axios.post(
            `http://localhost:5001/api/shifts`,
            {
              date: dateStr,
              shift_type: item.status,
              role_played: activeRole,
              tour: item.status.toUpperCase(),
              kfz: "Wochenbericht",
              shift_start: "08:00",
              shift_end: "17:00",
            },
            { headers: { Authorization: `Bearer ${token}` } },
          );
        }
      }

      setSuccessMessage(
        "Wochenbericht (Montag bis Freitag) erfolgreich übermittelt!",
      );
      setShowWeeklyModal(false);
      fetchEmployeeData();
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "Fehler beim Übermitteln des Wochenberichts.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setSuccessMessage("");
    setError("");
  };

  const handleTourChange = (e) => {
    let val = e.target.value;
    const formatted = val
      .split("-")
      .map((part) => {
        const trimmed = part.trim();
        if (!trimmed) return "";
        return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      })
      .join(" - ");

    let finalVal =
      val.endsWith(" ") && !formatted.endsWith(" - ")
        ? `${formatted} - `
        : formatted;
    if (val === "") finalVal = "";

    setFormData((prev) => ({ ...prev, tour: finalVal }));
  };

  const getCityCount = (tourStr) => {
    if (!tourStr) return 0;
    return tourStr.split(/[\s\-/,]+/).filter(Boolean).length;
  };

  const abfahrt = parseInt(formData.abfahrt_km) || 0;
  const ankunft = parseInt(formData.ankunft_km) || 0;
  const droveKm = ankunft > abfahrt ? ankunft - abfahrt : 0;

  const handlePreSubmit = (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    if (shiftType === "regulär") {
      if (getCityCount(formData.tour) < 2) {
        setError(
          "Bitte mindestens zwei Städte für die Tour eingeben (z.B. Berlin - München).",
        );
        return;
      }
      if (!formData.kfz) {
        setError("Bitte KFZ angeben.");
        return;
      }

      const isDriver = activeRole === "driver";

      setPendingPayload({
        ...formData,
        abfahrt_km: isDriver ? formData.abfahrt_km : 0,
        ankunft_km: isDriver ? formData.ankunft_km : 0,
        tanken_km: isDriver && didRefuel ? formData.tanken_km : 0,
        liters: isDriver && didRefuel ? formData.liters : 0,
        fuel_cost: isDriver && didRefuel ? formData.fuel_cost : 0,
        shift_type: shiftType,
        role_played: activeRole,
      });

      setIsInspectionOpen(true);
    } else {
      const startDate = formData.date;
      const endDate =
        durationMode === "range" && formData.end_date
          ? formData.end_date
          : startDate;

      if (durationMode === "range" && endDate < startDate) {
        setError("Enddatum muss am oder nach dem Startdatum liegen.");
        return;
      }

      const payload = {
        ...formData,
        date: startDate,
        end_date: endDate,
        shift_type: shiftType,
        role_played: activeRole,
      };
      submitShift(payload);
    }
  };

  const submitShift = async (payload) => {
    setLoading(true);
    try {
      if (payload.inspection_data?.has_damage) {
        const alreadyReported = reportedDamages.some(
          (d) =>
            (d.kfz || "").toLowerCase() === (payload.kfz || "").toLowerCase(),
        );
        if (alreadyReported) {
          payload.inspection_data.already_informed_admin = true;
        }
      }

      const token = localStorage.getItem("token");
      const res = await axios.post(
        `http://localhost:5001/api/shifts`,
        payload,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (res.data.success) {
        setSuccessMessage("Antrag erfolgreich eingereicht!");
        setFormData(defaultFormState);
        setDidRefuel(false);
        setPendingPayload(null);
        fetchEmployeeData();
      }
    } catch (err) {
      setError(err.response?.data?.error || "Fehler beim Einreichen.");
    } finally {
      setLoading(false);
    }
  };

  const themeColor = activeRole === "driver" ? "blue" : "teal";

  return (
    <div className="p-6 space-y-6 bg-slate-900 min-h-screen text-white relative">
      {rolePromptOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6 text-center space-y-6">
            <div>
              <h2 className="text-xl font-extrabold text-white">
                Als welche Rolle möchtest du heute buchen?
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Bitte wähle deine Tätigkeit aus, um fortzufahren.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => {
                  handleRoleChange("driver");
                  setRolePromptOpen(false);
                }}
                className="p-4 bg-blue-600/25 hover:bg-blue-600/35 border border-blue-500/50 rounded-xl flex flex-col items-center justify-center gap-2 cursor-pointer transition"
              >
                <Truck size={28} className="text-blue-400" />
                <span className="font-bold text-sm text-blue-200">Fahrer</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRoleChange("codriver");
                  setRolePromptOpen(false);
                }}
                className="p-4 bg-teal-600/25 hover:bg-teal-600/35 border border-teal-500/50 rounded-xl flex flex-col items-center justify-center gap-2 cursor-pointer transition"
              >
                <Users size={28} className="text-teal-400" />
                <span className="font-bold text-sm text-teal-200">
                  Beifahrer
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showBanner && unreadNotificationsCount > 0 && (
        <div className="bg-gradient-to-r from-blue-900/40 via-slate-800 to-teal-900/40 border border-slate-700 rounded-2xl p-4 flex items-center justify-between text-xs shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/20 text-blue-400 rounded-xl">
              <Info size={18} />
            </div>
            <div>
              <span className="font-bold text-white block">
                Urlaubs- / Krankmeldung Update!
              </span>
              <span className="text-slate-300">
                Du hast neue Rückmeldungen zu deinen Urlaubs- oder
                Krankmeldungsanträgen.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenNotifications}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg transition cursor-pointer"
            >
              Ansehen
            </button>
            <button
              onClick={() => setShowBanner(false)}
              className="p-1 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            {activeRole === "driver" ? (
              <Truck className="text-blue-400" />
            ) : (
              <Users className="text-teal-400" />
            )}
            Employee Dashboard
          </h1>
          <p className="text-xs text-slate-400">
            Angemeldet als:{" "}
            <span className="text-white font-semibold">{user?.name}</span>
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center bg-slate-800 p-1.5 rounded-xl border border-slate-700">
            <span className="text-xs text-slate-400 px-3 font-semibold">
              Rolle:
            </span>
            <button
              type="button"
              onClick={() => handleRoleChange("driver")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeRole === "driver"
                  ? "bg-blue-600 text-white shadow"
                  : "text-slate-400"
              }`}
            >
              Fahrer
            </button>
            <button
              type="button"
              onClick={() => handleRoleChange("codriver")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeRole === "codriver"
                  ? "bg-teal-600 text-white shadow"
                  : "text-slate-400"
              }`}
            >
              Beifahrer
            </button>
          </div>

          <button
            onClick={handlePrepareWeeklySubmission}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <Send size={15} /> Wochenbericht (Mo-Fr)
          </button>

          <button
            onClick={handleOpenNotifications}
            className="relative flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <Bell size={15} className="text-amber-400" />
            <span>Meldungen</span>
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-extrabold w-5 h-5 rounded-full flex items-center justify-center shadow">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setShowHistoryModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600/25 hover:bg-blue-600/35 border border-blue-500/40 text-blue-300 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <FileText size={15} /> Historie
          </button>

          <button
            onClick={() => setShowPasswordModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 transition cursor-pointer"
          >
            <KeyRound size={15} className="text-blue-400" /> Passwort
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-4 shadow flex flex-col justify-between">
          <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
            <CalendarCheck size={14} className="text-amber-400" /> Resturlaub
          </span>
          <div className="mt-2">
            <span className="text-2xl font-bold text-amber-300">
              {stats.remainingHolidays}
            </span>
            <span className="text-xs text-slate-400 ml-1">
              / {stats.annualAllowance} Tage
            </span>
          </div>
        </div>

        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-4 shadow flex flex-col justify-between">
          <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
            <Briefcase size={14} className="text-blue-400" /> Genommener Urlaub
          </span>
          <div className="mt-2">
            <span className="text-2xl font-bold text-blue-300">
              {stats.takenYearlyHolidays}
            </span>
            <span className="text-xs text-slate-400 ml-1">Tage</span>
          </div>
        </div>

        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-4 shadow flex flex-col justify-between">
          <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
            <Clock size={14} className="text-emerald-400" /> Schichten (Monat)
          </span>
          <div className="mt-2">
            <span className="text-2xl font-bold text-emerald-300">
              {stats.shiftsThisMonth}
            </span>
            <span className="text-xs text-slate-400 ml-1">
              ({stats.shiftsThisYear} dies Jahr)
            </span>
          </div>
        </div>

        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-4 shadow flex flex-col justify-between">
          <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
            <Truck size={14} className="text-teal-400" /> Touren Gesamt
          </span>
          <div className="mt-2">
            <span className="text-2xl font-bold text-teal-300">
              {stats.totalTrips}
            </span>
            <span className="text-xs text-slate-400 ml-1">Fahrten</span>
          </div>
        </div>
      </div>

      <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-6 shadow-xl space-y-6">
        <div className="flex items-center justify-between border-b border-slate-700/80 pb-4">
          <h3 className="text-lg font-bold text-white">
            {activeRole === "driver"
              ? "Fahrer Schichterfassung"
              : "Beifahrer Schichterfassung"}
          </h3>
          <div className="flex items-center bg-slate-900 border border-slate-700 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => handleShiftTypeChange("regulär")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                shiftType === "regulär"
                  ? `bg-${themeColor}-600 text-white font-bold`
                  : "text-slate-400"
              }`}
            >
              Regulär
            </button>
            <button
              type="button"
              onClick={() => handleShiftTypeChange("urlaub")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                shiftType === "urlaub"
                  ? "bg-amber-500 text-slate-950 font-bold"
                  : "text-slate-400"
              }`}
            >
              Urlaub
            </button>
            <button
              type="button"
              onClick={() => handleShiftTypeChange("krank")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                shiftType === "krank"
                  ? "bg-red-500 text-white font-bold"
                  : "text-slate-400"
              }`}
            >
              Krank
            </button>
          </div>
        </div>

        {shiftType !== "regulär" && (
          <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-700 flex items-center justify-between">
            <span className="text-xs text-slate-300 font-medium">
              Zeitraum Modus:
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDurationMode("single")}
                className={`px-3 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                  durationMode === "single"
                    ? `bg-${themeColor}-600 text-white`
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                1 Tag
              </button>
              <button
                type="button"
                onClick={() => setDurationMode("range")}
                className={`px-3 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                  durationMode === "range"
                    ? `bg-${themeColor}-600 text-white`
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                2+ Tage (Zeitraum)
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl text-xs">
            {error}
          </div>
        )}
        {successMessage && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl text-xs">
            {successMessage}
          </div>
        )}

        <form onSubmit={handlePreSubmit} className="space-y-4">
          {shiftType === "regulär" ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Datum
                  </label>
                  <input
                    type="date"
                    name="date"
                    value={formData.date}
                    onChange={handleChange}
                    required
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Shift Start
                  </label>
                  <input
                    type="time"
                    name="shift_start"
                    value={formData.shift_start}
                    onChange={handleChange}
                    required
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Shift End
                  </label>
                  <input
                    type="time"
                    name="shift_end"
                    value={formData.shift_end}
                    onChange={handleChange}
                    required
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Tour (Städte werden automatisch großgeschrieben)
                  </label>
                  <input
                    type="text"
                    name="tour"
                    value={formData.tour}
                    onChange={handleTourChange}
                    placeholder="Berlin - Frankfurt - München"
                    required
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    KFZ
                  </label>
                  <input
                    type="text"
                    name="kfz"
                    value={formData.kfz}
                    onChange={handleChange}
                    placeholder="B-AB-1234"
                    required
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {activeRole === "driver" && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Abfahrt KM
                      </label>
                      <input
                        type="number"
                        name="abfahrt_km"
                        value={formData.abfahrt_km}
                        onChange={handleChange}
                        placeholder="12000"
                        required
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Ankunft KM
                      </label>
                      <input
                        type="number"
                        name="ankunft_km"
                        value={formData.ankunft_km}
                        onChange={handleChange}
                        placeholder="12450"
                        required
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Gefahrene KM
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={`${droveKm} km`}
                        className="w-full bg-slate-950/50 border border-slate-700 rounded-xl p-2.5 text-xs text-blue-400 font-bold outline-none cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="bg-slate-900/60 border border-slate-700/80 p-4 rounded-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-200 font-semibold">
                        Wurde auf dieser Schicht getankt? ⛽
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setDidRefuel(true)}
                          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            didRefuel
                              ? "bg-amber-500 text-slate-950 shadow"
                              : "bg-slate-800 text-slate-400 hover:text-white"
                          }`}
                        >
                          Ja
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDidRefuel(false);
                            setFormData((prev) => ({
                              ...prev,
                              tanken_km: "",
                              liters: "",
                              fuel_cost: "",
                            }));
                          }}
                          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            !didRefuel
                              ? "bg-slate-700 text-white shadow"
                              : "bg-slate-800 text-slate-400 hover:text-white"
                          }`}
                        >
                          Nein
                        </button>
                      </div>
                    </div>

                    {didRefuel && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800 animate-fade-in">
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">
                            Tanken KM-Stand
                          </label>
                          <input
                            type="number"
                            name="tanken_km"
                            value={formData.tanken_km}
                            onChange={handleChange}
                            placeholder="12250"
                            required={didRefuel}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">
                            Kraftstoff (Liter)
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            name="liters"
                            value={formData.liters}
                            onChange={handleChange}
                            placeholder="45.5"
                            required={didRefuel}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">
                            Kosten (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            name="fuel_cost"
                            value={formData.fuel_cost}
                            onChange={handleChange}
                            placeholder="82.50"
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Startdatum
                </label>
                <input
                  type="date"
                  name="date"
                  value={formData.date}
                  onChange={handleChange}
                  required
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                />
              </div>
              {durationMode === "range" && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Enddatum
                  </label>
                  <input
                    type="date"
                    name="end_date"
                    value={formData.end_date}
                    onChange={handleChange}
                    required
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Bemerkung
            </label>
            <input
              type="text"
              name="bemerkung"
              value={formData.bemerkung}
              onChange={handleChange}
              placeholder="Bemerkungen..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-3 bg-${themeColor}-600 hover:bg-${themeColor}-500 text-white font-bold text-xs rounded-xl shadow-lg transition cursor-pointer disabled:opacity-50`}
          >
            {loading
              ? "Wird gespeichert..."
              : `Eintrag einreichen (${activeRole.toUpperCase()})`}
          </button>
        </form>
      </div>

      <ShiftCalendarWidget shifts={calendarShifts} />

      {showWeeklyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <CalendarCheck className="text-emerald-400" size={20} />
                <h3 className="text-base font-bold text-white">
                  Wochenbericht (Montag bis Freitag)
                </h3>
              </div>
              <button
                onClick={() => setShowWeeklyModal(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {weeklyAlreadySentQuestion === null ? (
              <div className="space-y-4 py-4 text-center">
                <p className="text-sm font-semibold text-white">
                  Hast du die Schichtdetails für diese Woche bereits vollständig
                  gesendet?
                </p>
                <div className="flex justify-center gap-4 pt-2">
                  <button
                    onClick={() => setWeeklyAlreadySentQuestion("yes")}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    Ja, bereits gesendet
                  </button>
                  <button
                    onClick={() => setWeeklyAlreadySentQuestion("no")}
                    className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    Nein / Jetzt prüfen
                  </button>
                </div>
              </div>
            ) : weeklyAlreadySentQuestion === "yes" ? (
              <div className="space-y-4 py-4 text-center">
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs">
                  Vielen Dank! Deine Angaben für diesen Montag bis Freitag sind
                  bereits erfasst.
                </div>
                <button
                  onClick={() => setShowWeeklyModal(false)}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
                >
                  Schließen
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-slate-400">
                  Übersicht der Arbeitstage (Montag bis Freitag):
                </p>
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {workWeekDays.map((dateStr) => {
                    const item = weeklyStatusMap[dateStr] || {};
                    return (
                      <div
                        key={dateStr}
                        className="bg-slate-800 border border-slate-700 p-3 rounded-xl flex items-center justify-between text-xs"
                      >
                        <span className="font-bold text-slate-200">
                          {formatDate(dateStr)}
                        </span>
                        {item.data ? (
                          <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-400 rounded font-semibold text-[11px]">
                            {item.appliedLabel}
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-amber-400 text-[11px]">
                              Status:
                            </span>
                            <select
                              value={item.status || "urlaub"}
                              onChange={(e) => {
                                const val = e.target.value;
                                setWeeklyStatusMap((prev) => ({
                                  ...prev,
                                  [dateStr]: { ...prev[dateStr], status: val },
                                }));
                              }}
                              className="bg-slate-900 border border-slate-700 text-xs text-white rounded p-1.5 outline-none"
                            >
                              <option value="urlaub">Urlaub beantragt</option>
                              <option value="krank">Krankmeldung</option>
                              <option value="frei">Frei / Ausgleich</option>
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={handleSubmitWeeklyReport}
                  disabled={loading}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
                >
                  {loading
                    ? "Übermittle..."
                    : "Wochenbericht (Mo-Fr) an Admin senden"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {showNotificationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Bell className="text-amber-400" size={20} />
                <h3 className="text-base font-bold text-white">
                  Meldungen & Urlaubs-Status
                </h3>
              </div>
              <button
                onClick={() => setShowNotificationModal(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-3 max-h-80 pr-1">
              {groupedNotifications.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  Keine Urlaubs- oder Krankmeldungsmeldungen vorhanden.
                </div>
              ) : (
                groupedNotifications.map((item, idx) => {
                  const isApproved =
                    (item.approval_status || "").toLowerCase() === "approved";
                  return (
                    <div
                      key={item.id || idx}
                      className="bg-slate-800 border border-slate-700 p-3.5 rounded-xl space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-white block">
                            {item.displayDate} — {item.tour || item.shift_type}
                          </span>
                          <span className="text-slate-400 text-[11px]">
                            {item.bemerkung || "Urlaub/Krankmeldung Antrag"}
                          </span>
                        </div>
                        <div>
                          {isApproved ? (
                            <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-400 rounded font-bold text-[10px]">
                              Genehmigt
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 bg-red-500/20 text-red-400 rounded font-bold text-[10px]">
                              Abgelehnt
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="text-blue-400" size={20} />
                <h3 className="text-base font-bold text-white">
                  Eintrags- & Urlaubshistorie
                </h3>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-800/80 p-3 rounded-xl border border-slate-700/80">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryFilter("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    historyFilter === "all"
                      ? "bg-slate-100 text-slate-950 font-bold"
                      : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
                >
                  Alle
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter("regulär")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    historyFilter === "regulär"
                      ? "bg-blue-600 text-white font-bold"
                      : "bg-blue-950/60 text-blue-300"
                  }`}
                >
                  Shifts
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter("urlaub")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    historyFilter === "urlaub"
                      ? "bg-amber-500 text-slate-950 font-bold"
                      : "bg-amber-950/40 text-amber-300"
                  }`}
                >
                  Urlaub
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter("krank")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    historyFilter === "krank"
                      ? "bg-red-500 text-white font-bold"
                      : "bg-red-950/40 text-red-300"
                  }`}
                >
                  Krank
                </button>
              </div>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white outline-none"
              />
            </div>

            <div className="overflow-y-auto flex-1 space-y-3 pr-1">
              {groupedHistoryShifts.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  Keine Einträge für diese Filterkombination gefunden.
                </div>
              ) : (
                groupedHistoryShifts.map((shift, idx) => {
                  const isLeave =
                    shift.shift_type === "urlaub" ||
                    shift.shift_type === "krank" ||
                    (shift.tour || "").toLowerCase().includes("urlaub") ||
                    (shift.tour || "").toLowerCase().includes("krank");

                  const hours =
                    shift.total_hours ||
                    getDecimalHours(shift.shift_start, shift.shift_end);

                  return (
                    <div
                      key={shift.id || idx}
                      className="bg-slate-800/90 border border-slate-700/80 p-4 rounded-xl space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="font-bold text-blue-300 text-sm">
                            {shift.displayDate}
                          </span>
                          <span className="px-2 py-0.5 bg-slate-900 text-slate-300 border border-slate-700 rounded text-[11px] font-medium">
                            Rolle: {shift.role_played || "Driver"}
                          </span>
                        </div>

                        {!isLeave && (
                          <div className="flex items-center gap-2 text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg">
                            <Clock size={13} />
                            <span>
                              {shift.shift_start || "--:--"} -{" "}
                              {shift.shift_end || "--:--"}
                            </span>
                            <span className="text-slate-400 font-normal">
                              ({hours} Std)
                            </span>
                          </div>
                        )}
                      </div>

                      {!isLeave ? (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1 text-slate-300 border-t border-slate-700/50 mt-2">
                          <div>
                            <span className="text-slate-500 block text-[10px]">
                              Tour
                            </span>
                            <span className="font-medium text-white">
                              {shift.tour}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block text-[10px]">
                              KFZ
                            </span>
                            <span className="font-medium text-white">
                              {shift.kfz}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block text-[10px]">
                              KM
                            </span>
                            <span className="font-medium text-white">
                              {shift.drove_km
                                ? `${shift.drove_km} km`
                                : `${shift.abfahrt_km || 0} - ${
                                    shift.ankunft_km || 0
                                  }`}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block text-[10px]">
                              Tanken
                            </span>
                            <span className="font-medium text-white">
                              {shift.liters ? `${shift.liters} L` : "Nein"}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-1 text-slate-300 border-t border-slate-700/50 mt-2 flex items-center justify-between">
                          <span className="font-semibold text-amber-300">
                            {shift.tour || shift.shift_type.toUpperCase()}
                          </span>
                          <span className="text-slate-400">
                            Status:{" "}
                            <strong className="text-white">
                              {shift.approval_status || "Genehmigt"}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {showPasswordModal && (
        <ChangePasswordModal
          isOpen={showPasswordModal}
          onClose={() => setShowPasswordModal(false)}
        />
      )}

      <VehicleInspectionModal
        isOpen={isInspectionOpen}
        onClose={() => setIsInspectionOpen(false)}
        kfz={formData.kfz}
        onComplete={(inspectionData) => {
          setIsInspectionOpen(false);
          submitShift({ ...pendingPayload, inspection_data: inspectionData });
        }}
      />
    </div>
  );
}
