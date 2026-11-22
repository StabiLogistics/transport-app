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
} from "lucide-react";

import {
  getLeaveStats,
  getNotifications,
  markNotificationsRead,
  createShift,
  getReportedDamages,
} from "../api/employeeApi";

import {
  formatDate,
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

import ChangePasswordModal from "../components/auth/ChangePasswordModal";
import ShiftCalendarWidget from "../components/widgets/ShiftCalendarWidget";
import VehicleInspectionModal from "../components/employee/VehicleInspectionModal";
import RolePromptModal from "../components/employee/RolePromptModal";
import DuplicateShiftModal from "../components/employee/DuplicateShiftModal";
import WeeklyReportModal from "../components/employee/WeeklyReportModal";
import EmployeeNotificationsModal from "../components/employee/EmployeeNotificationsModal";
import EmployeeHistoryModal from "../components/employee/EmployeeHistoryModal";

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

  const [duplicateConfirmModal, setDuplicateConfirmModal] = useState({
    open: false,
    duplicates: [],
    pendingAction: null,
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

      const existingEntries = findExistingEntriesOnDates([formData.date]);
      if (existingEntries.length > 0) {
        setDuplicateConfirmModal({
          open: true,
          duplicates: existingEntries,
          pendingAction: "inspection",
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

      const payload = {
        ...formData,
        date: startDate,
        end_date: endDate,
        shift_type: shiftType,
        role_played: activeRole,
        approval_status: "pending",
        status: "pending",
      };

      const existingEntries = findExistingEntriesOnDates(
        getDatesBetween(startDate, endDate),
      );
      if (existingEntries.length > 0) {
        setDuplicateConfirmModal({
          open: true,
          duplicates: existingEntries,
          pendingAction: "directSubmit",
          payload,
        });
        return;
      }

      submitShift(payload);
    }
  };

  const handleConfirmDuplicateProceed = () => {
    const { pendingAction, payload } = duplicateConfirmModal;
    setDuplicateConfirmModal({
      open: false,
      duplicates: [],
      pendingAction: null,
      payload: null,
    });

    if (pendingAction === "inspection") {
      setPendingPayload(payload);
      setIsInspectionOpen(true);
    } else if (pendingAction === "directSubmit") {
      submitShift(payload);
    }
  };

  const themeColor = activeRole === "driver" ? "blue" : "teal";

  return (
    <div className="p-6 space-y-6 bg-slate-900 min-h-screen text-white relative">
      <RolePromptModal
        isOpen={rolePromptOpen}
        onSelectRole={(role) => {
          handleRoleChange(role);
          setRolePromptOpen(false);
        }}
      />

      <DuplicateShiftModal
        isOpen={duplicateConfirmModal.open}
        duplicates={duplicateConfirmModal.duplicates}
        onCancel={() =>
          setDuplicateConfirmModal({
            open: false,
            duplicates: [],
            pendingAction: null,
            payload: null,
          })
        }
        onConfirm={handleConfirmDuplicateProceed}
      />

      {showBanner && unreadNotificationsCount > 0 && (
        <div className="bg-gradient-to-r from-amber-900/40 via-slate-800 to-blue-900/40 border border-amber-500/40 rounded-2xl p-4 flex items-center justify-between text-xs shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
              <Bell size={18} />
            </div>
            <div>
              <span className="font-bold text-white block">
                Neue Admin-Änderung / Meldung ({unreadNotificationsCount})
              </span>
              <span className="text-slate-300">
                {adminNotifications.find((n) => !n.is_read)?.message ||
                  "Ein Administrator hat deine Schichtzeiten, Daten oder Urlaubs-/Krankmeldungsdaten aktualisiert."}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenNotifications}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg transition cursor-pointer"
            >
              Details ansehen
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

      {/* Header */}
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
            onClick={() => setShowWeeklyModal(true)}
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
              <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-extrabold w-5 h-5 rounded-full flex items-center justify-center shadow animate-pulse">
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

      {/* KPI Cards */}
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

      {/* Shift Submission Form */}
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
              )}

              <div className="bg-slate-900/60 border border-slate-700/80 p-4 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-200 font-semibold flex items-center gap-1.5">
                    <Fuel size={15} className="text-amber-400" />
                    Wurde auf dieser Schicht getankt? (
                    {activeRole === "driver" ? "Fahrer" : "Beifahrer"})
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
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Tanken KM-Stand <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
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
                        Kraftstoff (Liter){" "}
                        <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        name="liters"
                        value={formData.liters}
                        onChange={handleChange}
                        placeholder="45.50"
                        required={didRefuel}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Gesamtkosten (€) <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        name="fuel_cost"
                        value={formData.fuel_cost}
                        onChange={handleChange}
                        placeholder="82.50"
                        required={didRefuel}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Preis / Liter (Auto)
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={
                          calculatedPricePerLiter > 0
                            ? `€ ${calculatedPricePerLiter.toFixed(3)} / L`
                            : "—"
                        }
                        className="w-full bg-slate-950/60 border border-slate-700 rounded-xl p-2.5 text-xs text-emerald-400 font-bold outline-none cursor-not-allowed"
                      />
                    </div>
                  </div>
                )}
              </div>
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
