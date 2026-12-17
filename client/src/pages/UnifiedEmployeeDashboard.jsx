import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Truck,
  Users,
  KeyRound,
  FileText,
  X,
  Bell,
  Send,
  CalendarCheck,
  Briefcase,
  Clock,
  Fuel,
  CheckCircle2,
  AlertTriangle,
  Sun,
} from "lucide-react";

import {
  getLeaveStats,
  getNotifications,
  markNotificationsRead,
  createShift,
  getReportedDamages,
} from "../api/employeeApi";

import {
  getTodayLocalYMD,
  toCleanDate,
  getDatesBetween,
  getCurrentWorkWeekMonToFri,
} from "../utils/dateUtils";

import {
  isFreeEntry,
  detectShiftCategory,
  expandDateRanges,
  groupContiguousShifts,
} from "../utils/shiftUtils";

import {
  formatTourInput,
  getCityCount,
  calculateDroveKm,
  calculatePricePerLiter,
} from "../utils/validationUtils";

import { FLEET_VEHICLES } from "../utils/vehicles";
import { useInactivityLogout } from "../hooks/useInactivityLogout.js";

import ChangePasswordModal from "../components/auth/ChangePasswordModal";
import ShiftCalendarWidget from "../components/widgets/ShiftCalendarWidget";
import VehicleInspectionModal from "../components/employee/VehicleInspectionModal";
import RolePromptModal from "../components/employee/RolePromptModal";
import WeeklyReportModal from "../components/employee/WeeklyReportModal";
import EmployeeNotificationsModal from "../components/employee/EmployeeNotificationsModal";
import EmployeeHistoryModal from "../components/employee/EmployeeHistoryModal";

const VEHICLE_OPTIONS = FLEET_VEHICLES;

const HOURS_24 = Array.from({ length: 24 }, (_, i) =>
  String(i).padStart(2, "0"),
);
const MINUTES_60 = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);

// Helper: Calculate Easter Sunday (Gregorian) for movable German holidays
function getEasterSunday(year) {
  const f = Math.floor;
  const G = year % 19;
  const C = f(year / 100);
  const H = (C - f(C / 4) - f((8 * C + 13) / 25) + 19 * G + 15) % 30;
  const I = H - f(H / 28) * (1 - f(29 / (H + 1)) * f((21 - G) / 11));
  const J = (year + f(year / 4) + I + 2 - C + f(C / 4)) % 7;
  const L = I - J;
  const month = 3 + f((L + 40) / 44);
  const day = L + 28 - 31 * f(month / 4);
  return new Date(year, month - 1, day);
}

function addDaysToYMD(dateObj, days) {
  const d = new Date(dateObj);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getGermanHolidayOrWeekend(ymdStr) {
  if (!ymdStr) return null;
  const parts = ymdStr.split("-").map(Number);
  if (parts.length !== 3) return null;
  const [year, month, day] = parts;
  const dateObj = new Date(year, month - 1, day);
  const dayOfWeek = dateObj.getDay(); // 0 = Sunday, 6 = Saturday

  const easter = getEasterSunday(year);
  const holidays = {
    [`${year}-01-01`]: "Neujahr",
    [addDaysToYMD(easter, -2)]: "Karfreitag",
    [addDaysToYMD(easter, 1)]: "Ostermontag",
    [`${year}-05-01`]: "Tag der Arbeit",
    [addDaysToYMD(easter, 39)]: "Christi Himmelfahrt",
    [addDaysToYMD(easter, 50)]: "Pfingstmontag",
    [`${year}-10-03`]: "Tag der Deutschen Einheit",
    [`${year}-12-25`]: "1. Weihnachtstag",
    [`${year}-12-26`]: "2. Weihnachtstag",
  };

  if (holidays[ymdStr]) {
    return {
      isSpecial: true,
      type: "holiday",
      label: `Feiertag in Deutschland (${holidays[ymdStr]})`,
    };
  }
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return {
      isSpecial: true,
      type: "weekend",
      label: dayOfWeek === 0 ? "Wochenende (Sonntag)" : "Wochenende (Samstag)",
    };
  }
  return null;
}

// Reusable 24-Hour Tablet-Friendly Time Picker (never shows AM/PM)
function TimePicker24({ value, onChange, required, className }) {
  const [hour = "", minute = ""] = value ? value.split(":") : ["", ""];

  const handleHourChange = (e) => {
    const newH = e.target.value;
    if (!newH) {
      onChange("");
    } else {
      onChange(`${newH}:${minute || "00"}`);
    }
  };

  const handleMinuteChange = (e) => {
    const newM = e.target.value;
    if (!newM) {
      onChange(hour ? `${hour}:00` : "");
    } else {
      onChange(`${hour || "00"}:${newM}`);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <select
        value={hour}
        onChange={handleHourChange}
        required={required}
        className={className}
        aria-label="Stunde (24h)"
      >
        <option value="">Std.</option>
        {HOURS_24.map((h) => (
          <option key={h} value={h}>
            {h} Uhr
          </option>
        ))}
      </select>
      <select
        value={minute}
        onChange={handleMinuteChange}
        required={required}
        className={className}
        aria-label="Minute"
      >
        <option value="">Min.</option>
        {MINUTES_60.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function UnifiedEmployeeDashboard({ user, onLogout }) {
  // 10-minute inactivity & expired token logout with live countdown timer
  const { formattedTime, isWarning } = useInactivityLogout(onLogout, true);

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
  const [adminNotifications, setAdminNotifications] = useState([]);
  const [reportedDamages, setReportedDamages] = useState([]);

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showBanner, setShowBanner] = useState(true);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [showWeeklyModal, setShowWeeklyModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [isInspectionOpen, setIsInspectionOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState(null);

  const [specialDayModal, setSpecialDayModal] = useState({
    open: false,
    reason: "",
    date: "",
    payload: null,
  });

  const defaultFormState = useMemo(
    () => ({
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
    }),
    [],
  );

  const [formData, setFormData] = useState(defaultFormState);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [error, setError] = useState("");

  const fetchEmployeeData = useCallback(async () => {
    try {
      const [statsRes, notifRes, damagesRes] = await Promise.all([
        getLeaveStats(),
        getNotifications().catch(() => null),
        getReportedDamages().catch(() => null),
      ]);

      const fetchedNotifs = Array.isArray(notifRes?.notifications)
        ? notifRes.notifications
        : [];
      setAdminNotifications(fetchedNotifs);

      if (statsRes) {
        setLeaveStats(statsRes);
        const fetchedShifts = Array.isArray(statsRes.shifts)
          ? statsRes.shifts.filter((s) => !isFreeEntry(s))
          : [];
        setRawShifts(fetchedShifts);
        setUnreadNotificationsCount(
          fetchedNotifs.filter((n) => !n.is_read).length,
        );
      }

      if (damagesRes?.damages) {
        setReportedDamages(damagesRes.damages);
      }
    } catch (err) {
      console.error("Error loading employee data:", err);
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

    const regularShifts = rawShifts.filter(
      (s) => detectShiftCategory(s) === "regulär",
    );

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

  const groupedLeaveUpdates = useMemo(() => {
    const leaveUpdates = rawShifts.filter((s) => {
      const cat = detectShiftCategory(s);
      const isLeave = cat === "urlaub" || cat === "krank";
      const status = (s.approval_status || "").toLowerCase();
      return isLeave && (status === "approved" || status === "rejected");
    });
    return groupContiguousShifts(leaveUpdates);
  }, [rawShifts]);

  const workWeekDays = useMemo(() => getCurrentWorkWeekMonToFri(), []);

  const handleOpenNotifications = async () => {
    setShowNotificationModal(true);
    if (unreadNotificationsCount > 0) {
      setUnreadNotificationsCount(0);
      try {
        await markNotificationsRead();
        setAdminNotifications((prev) =>
          prev.map((n) => ({ ...n, is_read: true })),
        );
      } catch (err) {
        console.error("Failed to mark notifications as read:", err);
      }
    }
  };

  const handleSubmitWeeklyReport = async (weeklyStatusMap) => {
    setLoading(true);
    setError("");
    try {
      let sentCount = 0;
      for (const dateStr of workWeekDays) {
        const item = weeklyStatusMap[dateStr];
        if (
          !item?.data &&
          (item?.status === "urlaub" || item?.status === "krank")
        ) {
          const isHoliday = item.status === "urlaub";
          await createShift({
            date: dateStr,
            end_date: dateStr,
            shift_type: item.status,
            role_played: activeRole,
            tour: isHoliday ? "Urlaub" : "Krankmeldung",
            kfz: "",
            shift_start: "",
            shift_end: "",
            approval_status: "pending",
            status: "pending",
            bemerkung: isHoliday
              ? "Urlaubsantrag über Wochenübersicht (Wartet auf Admin-Genehmigung)"
              : "Krankmeldung über Wochenübersicht (Wartet auf Admin-Genehmigung)",
          });
          sentCount++;
        }
      }

      setSuccessMessage(
        sentCount > 0
          ? `${sentCount} Antrag/Anträge (Urlaub/Krank) wurden als AUSSTEHEND zur Genehmigung an den Admin gesendet.`
          : "Wochenübersicht bestätigt! Nicht eingetragene Tage wurden nicht an das Backend gesendet und zählen nicht als Schicht/Stunden.",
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
    setFormData((prev) => ({
      ...prev,
      tour: formatTourInput(e.target.value),
    }));
  };

  const droveKm = calculateDroveKm(formData.abfahrt_km, formData.ankunft_km);
  const calculatedPricePerLiter = calculatePricePerLiter(
    formData.liters,
    formData.fuel_cost,
  );

  const findExistingEntriesOnDates = (targetDates) => {
    const dateSet = new Set(targetDates);
    return calendarShifts.filter(
      (s) =>
        !isFreeEntry(s) &&
        s.approval_status !== "rejected" &&
        dateSet.has(toCleanDate(s.date)),
    );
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

      const res = await createShift(payload);
      if (res.success) {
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

  const handlePreSubmit = (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    if (shiftType === "regulär") {
      if (!formData.shift_start || !formData.shift_end) {
        setError("Bitte Schichtbeginn und Schichtende (24h) auswählen.");
        return;
      }
      if (getCityCount(formData.tour) < 2) {
        setError(
          "Bitte mindestens zwei Städte für die Tour eingeben (z.B. Berlin - München).",
        );
        return;
      }
      if (!formData.kfz) {
        setError("Bitte ein KFZ Kennzeichen aus der Liste auswählen.");
        return;
      }

      if (didRefuel) {
        if ((parseInt(formData.tanken_km, 10) || 0) <= 0) {
          setError(
            "Bitte den Tanken km-Stand angeben (Pflichtfeld beim Tanken).",
          );
          return;
        }
        if ((parseFloat(formData.liters) || 0) <= 0) {
          setError("Bitte die getankten Liter angeben.");
          return;
        }
        if ((parseFloat(formData.fuel_cost) || 0) <= 0) {
          setError("Bitte die Gesamtkosten (€) angeben.");
          return;
        }
      }

      const existingEntries = findExistingEntriesOnDates([formData.date]);
      if (existingEntries.length > 0) {
        setError(
          `Am ${formData.date} existiert bereits ein Eintrag. Pro Tag darf nur eine Schicht eingereicht werden.`,
        );
        return;
      }

      const isDriver = activeRole === "driver";
      const payload = {
        ...formData,
        abfahrt_km: isDriver ? formData.abfahrt_km : 0,
        ankunft_km: isDriver ? formData.ankunft_km : 0,
        tanken_km: didRefuel ? parseInt(formData.tanken_km, 10) : 0,
        liters: didRefuel ? parseFloat(formData.liters) : 0,
        fuel_cost: didRefuel ? parseFloat(formData.fuel_cost) : 0,
        price_per_liter: didRefuel ? calculatedPricePerLiter : 0,
        shift_type: shiftType,
        role_played: activeRole,
      };

      const specialDay = getGermanHolidayOrWeekend(formData.date);
      if (specialDay) {
        setSpecialDayModal({
          open: true,
          reason: specialDay.label,
          date: formData.date,
          payload,
        });
        return;
      }

      setPendingPayload(payload);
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

      const existingEntries = findExistingEntriesOnDates(
        getDatesBetween(startDate, endDate),
      );
      if (existingEntries.length > 0) {
        setError(
          "In diesem Zeitraum existiert bereits mindestens ein Eintrag. Pro Tag ist nur ein Eintrag erlaubt.",
        );
        return;
      }

      const payload = {
        ...formData,
        date: startDate,
        end_date: endDate,
        shift_type: shiftType,
        role_played: activeRole,
        approval_status: "pending",
        status: "pending",
      };

      submitShift(payload);
    }
  };

  const handleConfirmSpecialDay = () => {
    const { payload } = specialDayModal;
    setSpecialDayModal({ open: false, reason: "", date: "", payload: null });
    if (payload) {
      setPendingPayload(payload);
      setIsInspectionOpen(true);
    }
  };

  const isDriver = activeRole === "driver";
  const activeRoleBgClass = isDriver
    ? "bg-blue-700 hover:bg-blue-600 border-blue-900 text-white"
    : "bg-teal-700 hover:bg-teal-600 border-teal-900 text-white";
  const activeFocusRingClass = isDriver
    ? "focus:border-blue-700 focus:ring-2 focus:ring-blue-600/25"
    : "focus:border-teal-700 focus:ring-2 focus:ring-teal-600/25";

  const inputClassName = `w-full bg-white border-2 border-slate-400 rounded-xl px-3.5 py-2.5 text-sm sm:text-base font-bold text-slate-950 placeholder-slate-400 shadow-sm outline-none transition [color-scheme:light] ${activeFocusRingClass}`;
  const labelClassName =
    "block text-xs sm:text-sm font-extrabold text-slate-900 mb-1.5";

  return (
    <div className="p-4 sm:p-6 space-y-5 bg-slate-950 min-h-screen text-white relative">
      <RolePromptModal
        isOpen={rolePromptOpen}
        onSelectRole={(role) => {
          handleRoleChange(role);
          setRolePromptOpen(false);
        }}
      />

      {/* German Holiday / Weekend Confirmation Modal */}
      {specialDayModal.open && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white text-slate-950 border-2 border-amber-500 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-100 rounded-xl border border-amber-400 shrink-0">
                <AlertTriangle className="text-amber-700" size={24} />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-950">
                  Hinweis: {specialDayModal.reason}
                </h3>
                <p className="text-sm font-semibold text-slate-700 mt-1">
                  Das gewählte Datum ({specialDayModal.date}) ist ein{" "}
                  <span className="font-black">{specialDayModal.reason}</span>.
                  Möchtest du diese Schicht trotzdem eintragen?
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  setSpecialDayModal({
                    open: false,
                    reason: "",
                    date: "",
                    payload: null,
                  })
                }
                className="py-3 px-4 rounded-xl border-2 border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-900 font-extrabold text-sm cursor-pointer"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={handleConfirmSpecialDay}
                className="py-3 px-4 rounded-xl border-2 border-amber-700 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm cursor-pointer"
              >
                Ja, eintragen
              </button>
            </div>
          </div>
        </div>
      )}

      {showBanner && unreadNotificationsCount > 0 && (
        <div className="bg-amber-50 border-2 border-amber-500 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg text-slate-950">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2 bg-amber-400 text-slate-950 rounded-xl shrink-0 border border-amber-600">
              <Bell size={18} />
            </div>
            <div>
              <span className="font-extrabold text-sm text-slate-950 block">
                Neue Admin-Änderung / Meldung ({unreadNotificationsCount})
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                {adminNotifications.find((n) => !n.is_read)?.message ||
                  "Ein Administrator hat deine Schichtzeiten, Daten oder Urlaubs-/Krankmeldungsdaten aktualisiert."}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              onClick={handleOpenNotifications}
              className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-extrabold rounded-xl border border-amber-700 transition cursor-pointer"
            >
              Details ansehen
            </button>
            <button
              onClick={() => setShowBanner(false)}
              className="p-2 bg-amber-200 text-slate-900 hover:bg-amber-300 rounded-xl transition cursor-pointer"
              aria-label="Hinweis schließen"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2.5 text-white">
            {isDriver ? (
              <Truck className="text-blue-400" size={26} />
            ) : (
              <Users className="text-teal-400" size={26} />
            )}
            Employee Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
            Angemeldet als:{" "}
            <span className="text-white font-bold">{user?.name}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap w-full xl:w-auto">
          <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-700">
            <span className="text-xs text-slate-300 px-2.5 font-bold">
              Rolle:
            </span>
            <button
              type="button"
              onClick={() => handleRoleChange("driver")}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                isDriver
                  ? "bg-blue-600 text-white shadow"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Fahrer
            </button>
            <button
              type="button"
              onClick={() => handleRoleChange("codriver")}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                !isDriver
                  ? "bg-teal-600 text-white shadow"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Beifahrer
            </button>
          </div>

          <button
            onClick={() => setShowWeeklyModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-950 hover:bg-emerald-900 border border-emerald-500 text-emerald-200 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            <Send size={15} /> Wochenbericht (Mo-Fr)
          </button>

          <button
            onClick={handleOpenNotifications}
            className="relative flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-600 text-white rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            <Bell size={15} className="text-amber-400" />
            <span>Meldungen</span>
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[11px] font-extrabold w-5 h-5 rounded-full flex items-center justify-center shadow">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setShowHistoryModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-950 hover:bg-blue-900 border border-blue-500 text-blue-200 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            <FileText size={15} /> Historie
          </button>

          <button
            onClick={() => setShowPasswordModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-600 rounded-xl text-xs sm:text-sm font-bold text-white transition cursor-pointer"
          >
            <KeyRound size={15} className="text-blue-400" /> Passwort
          </button>

          {/* Live 10-minute inactivity countdown timer */}
          <div
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-extrabold tabular-nums ${
              isWarning
                ? "bg-red-950 border-red-500 text-red-300 animate-pulse"
                : "bg-slate-900 border-slate-600 text-slate-200"
            }`}
            title="Automatische Abmeldung bei Inaktivität (10 Min.)"
          >
            <Clock
              size={15}
              className={isWarning ? "text-red-400" : "text-emerald-400"}
            />
            <span>{formattedTime}</span>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow flex flex-col justify-between">
          <span className="text-xs sm:text-sm text-slate-200 font-bold flex items-center gap-1.5">
            <CalendarCheck size={16} className="text-amber-400" /> Resturlaub
          </span>
          <div className="mt-1.5">
            <span className="text-2xl font-extrabold text-amber-300">
              {stats.remainingHolidays}
            </span>
            <span className="text-xs sm:text-sm text-slate-300 font-semibold ml-1.5">
              / {stats.annualAllowance} Tage
            </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow flex flex-col justify-between">
          <span className="text-xs sm:text-sm text-slate-200 font-bold flex items-center gap-1.5">
            <Briefcase size={16} className="text-blue-400" /> Genommener Urlaub
          </span>
          <div className="mt-1.5">
            <span className="text-2xl font-extrabold text-blue-300">
              {stats.takenYearlyHolidays}
            </span>
            <span className="text-xs sm:text-sm text-slate-300 font-semibold ml-1.5">
              Tage
            </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow flex flex-col justify-between">
          <span className="text-xs sm:text-sm text-slate-200 font-bold flex items-center gap-1.5">
            <Clock size={16} className="text-emerald-400" /> Schichten (Monat)
          </span>
          <div className="mt-1.5">
            <span className="text-2xl font-extrabold text-emerald-300">
              {stats.shiftsThisMonth}
            </span>
            <span className="text-xs sm:text-sm text-slate-300 font-semibold ml-1.5">
              ({stats.shiftsThisYear} dies Jahr)
            </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow flex flex-col justify-between">
          <span className="text-xs sm:text-sm text-slate-200 font-bold flex items-center gap-1.5">
            <Truck size={16} className="text-teal-400" /> Touren Gesamt
          </span>
          <div className="mt-1.5">
            <span className="text-2xl font-extrabold text-teal-300">
              {stats.totalTrips}
            </span>
            <span className="text-xs sm:text-sm text-slate-300 font-semibold ml-1.5">
              Fahrten
            </span>
          </div>
        </div>
      </div>

      {/* COMPACT HIGH-BRIGHTNESS SHIFT SUBMISSION FORM */}
      <div className="max-w-4xl mx-auto bg-white text-slate-950 border-2 border-slate-300 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-slate-200 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-400 text-amber-950 text-[11px] font-extrabold mb-1">
              <Sun size={12} className="text-amber-600" />
              <span>All-Wetter Kontrast-Ansicht</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-950">
              {isDriver
                ? "Fahrer Schichterfassung"
                : "Beifahrer Schichterfassung"}
            </h3>
            <p className="text-xs sm:text-sm font-semibold text-slate-600">
              Bitte alle Pflichtfelder für die aktuelle Fahrt ausfüllen
            </p>
          </div>

          <div className="grid grid-cols-3 bg-slate-200 border border-slate-400 p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => handleShiftTypeChange("regulär")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer ${
                shiftType === "regulär"
                  ? activeRoleBgClass
                  : "text-slate-800 hover:bg-white/80"
              }`}
            >
              Regulär
            </button>
            <button
              type="button"
              onClick={() => handleShiftTypeChange("urlaub")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer ${
                shiftType === "urlaub"
                  ? "bg-amber-400 border border-amber-700 text-slate-950 shadow-sm"
                  : "text-slate-800 hover:bg-white/80"
              }`}
            >
              Urlaub
            </button>
            <button
              type="button"
              onClick={() => handleShiftTypeChange("krank")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer ${
                shiftType === "krank"
                  ? "bg-red-600 border border-red-900 text-white shadow-sm"
                  : "text-slate-800 hover:bg-white/80"
              }`}
            >
              Krank
            </button>
          </div>
        </div>

        {shiftType !== "regulär" && (
          <div className="p-3 bg-slate-100 rounded-xl border border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-sm text-slate-900 font-extrabold">
              Zeitraum Modus:
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDurationMode("single")}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                  durationMode === "single"
                    ? activeRoleBgClass
                    : "bg-white border-slate-400 text-slate-800 hover:bg-slate-200"
                }`}
              >
                1 Tag
              </button>
              <button
                type="button"
                onClick={() => setDurationMode("range")}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                  durationMode === "range"
                    ? activeRoleBgClass
                    : "bg-white border-slate-400 text-slate-800 hover:bg-slate-200"
                }`}
              >
                2+ Tage (Zeitraum)
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3.5 bg-red-100 border-2 border-red-600 text-red-950 rounded-xl text-sm font-extrabold flex items-center gap-2.5">
            <AlertTriangle size={20} className="text-red-700 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMessage && (
          <div className="p-3.5 bg-emerald-100 border-2 border-emerald-600 text-emerald-950 rounded-xl text-sm font-extrabold flex items-center gap-2.5">
            <CheckCircle2 size={20} className="text-emerald-700 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handlePreSubmit} className="space-y-4">
          {shiftType === "regulär" ? (
            <>
              {/* Section 1: Date & 24h Shift Times */}
              <div className="bg-slate-100 border border-slate-300 rounded-xl p-3.5 sm:p-4 space-y-3">
                <h4 className="text-xs uppercase tracking-wider font-black text-slate-700 border-b border-slate-300 pb-1.5">
                  1. Datum & Arbeitszeit (24-Stunden)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <label className={labelClassName}>Datum *</label>
                    <input
                      type="date"
                      name="date"
                      value={formData.date}
                      onChange={handleChange}
                      required
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className={labelClassName}>
                      Schichtbeginn (24h) *
                    </label>
                    <TimePicker24
                      value={formData.shift_start}
                      onChange={(val) =>
                        setFormData((prev) => ({ ...prev, shift_start: val }))
                      }
                      required
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className={labelClassName}>
                      Schichtende (24h) *
                    </label>
                    <TimePicker24
                      value={formData.shift_end}
                      onChange={(val) =>
                        setFormData((prev) => ({ ...prev, shift_end: val }))
                      }
                      required
                      className={inputClassName}
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Route & Vehicle Dropdown */}
              <div className="bg-slate-100 border border-slate-300 rounded-xl p-3.5 sm:p-4 space-y-3">
                <h4 className="text-xs uppercase tracking-wider font-black text-slate-700 border-b border-slate-300 pb-1.5">
                  2. Strecke & Fahrzeug
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className={labelClassName}>
                      Tour (Städte werden automatisch großgeschrieben) *
                    </label>
                    <input
                      type="text"
                      name="tour"
                      value={formData.tour}
                      onChange={handleTourChange}
                      placeholder="Berlin - Frankfurt - München"
                      required
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className={labelClassName}>KFZ Kennzeichen *</label>
                    <select
                      name="kfz"
                      value={formData.kfz}
                      onChange={handleChange}
                      required
                      className={inputClassName}
                    >
                      <option value="">-- Bitte Fahrzeug wählen --</option>
                      {VEHICLE_OPTIONS.map((plate) => (
                        <option key={plate} value={plate}>
                          {plate}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {isDriver && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
                    <div>
                      <label className={labelClassName}>Abfahrt KM *</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        name="abfahrt_km"
                        value={formData.abfahrt_km}
                        onChange={handleChange}
                        placeholder="12000"
                        required
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <label className={labelClassName}>Ankunft KM *</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        name="ankunft_km"
                        value={formData.ankunft_km}
                        onChange={handleChange}
                        placeholder="12450"
                        required
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <label className={labelClassName}>
                        Gefahrene KM (Auto)
                      </label>
                      <div className="w-full bg-blue-100 border-2 border-blue-700 rounded-xl px-3.5 py-2.5 text-sm sm:text-base text-blue-950 font-black select-none">
                        {droveKm} km
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 3: Fuel Log */}
              <div className="bg-amber-50 border-2 border-amber-400 p-3.5 sm:p-4 rounded-xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <span className="text-sm sm:text-base text-slate-950 font-black flex items-center gap-2">
                    <Fuel size={18} className="text-amber-700 shrink-0" />
                    Wurde auf dieser Schicht getankt? (
                    {isDriver ? "Fahrer" : "Beifahrer"})
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:w-48">
                    <button
                      type="button"
                      onClick={() => setDidRefuel(true)}
                      className={`py-2 px-3 rounded-lg text-sm font-black border-2 transition cursor-pointer ${
                        didRefuel
                          ? "bg-amber-400 border-amber-800 text-slate-950 shadow-sm"
                          : "bg-white border-slate-400 text-slate-800 hover:bg-slate-100"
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
                      className={`py-2 px-3 rounded-lg text-sm font-black border-2 transition cursor-pointer ${
                        !didRefuel
                          ? "bg-slate-800 border-slate-950 text-white shadow-sm"
                          : "bg-white border-slate-400 text-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      Nein
                    </button>
                  </div>
                </div>

                {didRefuel && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-amber-300">
                    <div>
                      <label className={labelClassName}>
                        Tanken KM-Stand <span className="text-red-700">*</span>
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        name="tanken_km"
                        value={formData.tanken_km}
                        onChange={handleChange}
                        placeholder="12250"
                        required={didRefuel}
                        className="w-full bg-white border-2 border-amber-700 rounded-xl px-3.5 py-2.5 text-sm sm:text-base font-bold text-slate-950 placeholder-slate-400 outline-none focus:border-amber-900 focus:ring-2 focus:ring-amber-500/30"
                      />
                    </div>
                    <div>
                      <label className={labelClassName}>
                        Kraftstoff (Liter){" "}
                        <span className="text-red-700">*</span>
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0.01"
                        name="liters"
                        value={formData.liters}
                        onChange={handleChange}
                        placeholder="45.50"
                        required={didRefuel}
                        className="w-full bg-white border-2 border-amber-700 rounded-xl px-3.5 py-2.5 text-sm sm:text-base font-bold text-slate-950 placeholder-slate-400 outline-none focus:border-amber-900 focus:ring-2 focus:ring-amber-500/30"
                      />
                    </div>
                    <div>
                      <label className={labelClassName}>
                        Gesamtkosten (€) <span className="text-red-700">*</span>
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0.01"
                        name="fuel_cost"
                        value={formData.fuel_cost}
                        onChange={handleChange}
                        placeholder="82.50"
                        required={didRefuel}
                        className="w-full bg-white border-2 border-amber-700 rounded-xl px-3.5 py-2.5 text-sm sm:text-base font-bold text-slate-950 placeholder-slate-400 outline-none focus:border-amber-900 focus:ring-2 focus:ring-amber-500/30"
                      />
                    </div>
                    <div>
                      <label className={labelClassName}>
                        Preis / Liter (Auto)
                      </label>
                      <div className="w-full bg-emerald-100 border-2 border-emerald-700 rounded-xl px-3.5 py-2.5 text-sm sm:text-base text-emerald-950 font-black select-none">
                        {calculatedPricePerLiter > 0
                          ? `€ ${calculatedPricePerLiter.toFixed(3)} / L`
                          : "—"}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-slate-100 border border-slate-300 rounded-xl p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className={labelClassName}>Startdatum *</label>
                <input
                  type="date"
                  name="date"
                  value={formData.date}
                  onChange={handleChange}
                  required
                  className={inputClassName}
                />
              </div>
              {durationMode === "range" && (
                <div>
                  <label className={labelClassName}>Enddatum *</label>
                  <input
                    type="date"
                    name="end_date"
                    value={formData.end_date}
                    onChange={handleChange}
                    required
                    className={inputClassName}
                  />
                </div>
              )}
            </div>
          )}

          {/* Section 4: Notes */}
          <div className="bg-slate-100 border border-slate-300 rounded-xl p-3.5 sm:p-4">
            <label className={labelClassName}>Bemerkung (Optional)</label>
            <input
              type="text"
              name="bemerkung"
              value={formData.bemerkung}
              onChange={handleChange}
              placeholder="Besondere Vorkommnisse, Stau, Wartezeit..."
              className={inputClassName}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-3.5 px-5 border-2 font-black text-base tracking-wide rounded-xl shadow-lg transition cursor-pointer disabled:opacity-50 ${activeRoleBgClass}`}
          >
            {loading
              ? "Wird gespeichert..."
              : `Eintrag einreichen (${isDriver ? "FAHRER" : "BEIFAHRER"})`}
          </button>
        </form>
      </div>

      <ShiftCalendarWidget shifts={calendarShifts} />

      <WeeklyReportModal
        isOpen={showWeeklyModal}
        onClose={() => setShowWeeklyModal(false)}
        workWeekDays={workWeekDays}
        rawShifts={rawShifts}
        loading={loading}
        onSubmitReport={handleSubmitWeeklyReport}
      />

      <EmployeeNotificationsModal
        isOpen={showNotificationModal}
        onClose={() => setShowNotificationModal(false)}
        adminNotifications={adminNotifications}
        groupedLeaveUpdates={groupedLeaveUpdates}
      />

      <EmployeeHistoryModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        rawShifts={rawShifts}
      />

      {showPasswordModal && (
        <ChangePasswordModal onClose={() => setShowPasswordModal(false)} />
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
