import React, { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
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
  AlertTriangle,
  CheckCheck,
  Info,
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
    if (isFreeEntry(s)) return;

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

const getDatesBetween = (startYMD, endYMD) => {
  const dates = [];
  if (!startYMD) return dates;
  const end = endYMD && endYMD >= startYMD ? endYMD : startYMD;
  let current = startYMD;
  let guard = 0;
  while (current <= end && guard < 365) {
    dates.push(current);
    const [y, m, d] = current.split("-").map(Number);
    const next = new Date(y, m - 1, d + 1);
    current = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(
      2,
      "0",
    )}-${String(next.getDate()).padStart(2, "0")}`;
    guard++;
  }
  return dates;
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
  const [adminNotifications, setAdminNotifications] = useState([]);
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

  const [duplicateConfirmModal, setDuplicateConfirmModal] = useState({
    open: false,
    duplicates: [],
    pendingAction: null,
    payload: null,
  });

  const [showWeeklyModal, setShowWeeklyModal] = useState(false);
  const [weeklyAlreadySentQuestion, setWeeklyAlreadySentQuestion] =
    useState(null);
  const [weeklyConfirmEmptyStep, setWeeklyConfirmEmptyStep] = useState(false);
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
      const [res, notifRes, damagesRes] = await Promise.all([
        axios.get("http://localhost:5001/api/leave-stats", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios
          .get("http://localhost:5001/api/notifications", {
            headers: { Authorization: `Bearer ${token}` },
          })
          .catch(() => null),
        axios
          .get("http://localhost:5001/api/admin/vehicle-damages", {
            headers: { Authorization: `Bearer ${token}` },
          })
          .catch(() => null),
      ]);

      const fetchedNotifs = Array.isArray(notifRes?.data?.notifications)
        ? notifRes.data.notifications
        : [];
      setAdminNotifications(fetchedNotifs);

      if (res?.data) {
        setLeaveStats(res.data);
        const fetchedShifts = Array.isArray(res.data.shifts)
          ? res.data.shifts.filter((s) => !isFreeEntry(s))
          : [];
        setRawShifts(fetchedShifts);

        const unreadServerNotifs = fetchedNotifs.filter(
          (n) => !n.is_read,
        ).length;
        setUnreadNotificationsCount(unreadServerNotifs);
      }

      if (damagesRes?.data?.damages) {
        setReportedDamages(damagesRes.data.damages);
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

    const regularShifts = rawShifts.filter((s) => {
      if (isFreeEntry(s)) return false;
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

  const handleOpenNotifications = async () => {
    setShowNotificationModal(true);
    if (unreadNotificationsCount > 0) {
      setUnreadNotificationsCount(0);
      try {
        const token = localStorage.getItem("token");
        await axios.patch(
          "http://localhost:5001/api/notifications/read",
          {},
          { headers: { Authorization: `Bearer ${token}` } },
        );
        setAdminNotifications((prev) =>
          prev.map((n) => ({ ...n, is_read: true })),
        );
      } catch (err) {
        console.error("Failed to mark notifications as read:", err);
      }
    }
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
      if (isFreeEntry(s)) return false;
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

  const groupedLeaveUpdates = useMemo(() => {
    const leaveUpdates = rawShifts.filter((s) => {
      if (isFreeEntry(s)) return false;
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
    setWeeklyConfirmEmptyStep(false);
    const initialMap = {};
    workWeekDays.forEach((dateStr) => {
      const existing = rawShifts.find(
        (s) =>
          !isFreeEntry(s) &&
          toCleanDate(s.date) === dateStr &&
          String(s.approval_status || "").toLowerCase() !== "rejected",
      );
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
        const isPending =
          (isHoliday || isSick) &&
          (!existing.approval_status ||
            String(existing.approval_status).toLowerCase() === "pending");

        initialMap[dateStr] = {
          status: isHoliday ? "urlaub" : isSick ? "krank" : "shift",
          data: existing,
          isPending,
          appliedLabel: isHoliday
            ? isPending
              ? "Urlaub beantragt (Ausstehend)"
              : "Urlaub genehmigt"
            : isSick
              ? isPending
                ? "Krankmeldung eingereicht (Ausstehend)"
                : "Krankmeldung genehmigt"
              : "Schicht erfasst",
        };
      } else {
        // Default unassigned days to empty ("") so nothing is sent unless user selects Urlaub/Krank
        initialMap[dateStr] = {
          status: "",
          data: null,
          isPending: false,
          appliedLabel: "Nicht eingetragen (Leer)",
        };
      }
    });
    setWeeklyStatusMap(initialMap);
    setShowWeeklyModal(true);
  };

  // Unassigned days in the current Mo-Fr week that have no DB record and no leave selected
  const unassignedWeekDays = useMemo(() => {
    return workWeekDays.filter((dateStr) => {
      const item = weeklyStatusMap[dateStr];
      return !item?.data && !item?.status;
    });
  }, [workWeekDays, weeklyStatusMap]);

  const handleAttemptWeeklySubmit = () => {
    if (unassignedWeekDays.length > 0 && !weeklyConfirmEmptyStep) {
      setWeeklyConfirmEmptyStep(true);
      return;
    }
    handleSubmitWeeklyReport();
  };

  const handleSubmitWeeklyReport = async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("token");
      let sentCount = 0;

      // Only send explicit "urlaub" or "krank" entries as PENDING requests for admin approval;
      // unassigned/empty days send NOTHING to backend
      for (const dateStr of workWeekDays) {
        const item = weeklyStatusMap[dateStr];
        if (
          !item?.data &&
          (item?.status === "urlaub" || item?.status === "krank")
        ) {
          const isHoliday = item.status === "urlaub";
          await axios.post(
            `http://localhost:5001/api/shifts`,
            {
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
            },
            { headers: { Authorization: `Bearer ${token}` } },
          );
          sentCount++;
        }
      }

      setSuccessMessage(
        sentCount > 0
          ? `${sentCount} Antrag/Anträge (Urlaub/Krank) wurden als AUSSTEHEND zur Genehmigung an den Admin gesendet.`
          : "Wochenübersicht bestätigt! Nicht eingetragene Tage wurden nicht an das Backend gesendet und zählen nicht als Schicht/Stunden.",
      );
      setWeeklyConfirmEmptyStep(false);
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

  const abfahrt = parseInt(formData.abfahrt_km, 10) || 0;
  const ankunft = parseInt(formData.ankunft_km, 10) || 0;
  const droveKm = ankunft > abfahrt ? ankunft - abfahrt : 0;

  const parsedLiters = parseFloat(formData.liters) || 0;
  const parsedFuelCost = parseFloat(formData.fuel_cost) || 0;
  const calculatedPricePerLiter =
    parsedLiters > 0 && parsedFuelCost > 0
      ? Number((parsedFuelCost / parsedLiters).toFixed(3))
      : 0;

  const findExistingEntriesOnDates = (targetDates) => {
    const dateSet = new Set(targetDates);
    return calendarShifts.filter((s) => {
      if (isFreeEntry(s)) return false;
      if (s.approval_status === "rejected") return false;
      return dateSet.has(toCleanDate(s.date));
    });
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
        const tankenKmVal = parseInt(formData.tanken_km, 10) || 0;
        const litersVal = parseFloat(formData.liters) || 0;
        const costVal = parseFloat(formData.fuel_cost) || 0;

        if (tankenKmVal <= 0) {
          setError(
            "Bitte den Tanken km-Stand angeben (Pflichtfeld beim Tanken).",
          );
          return;
        }
        if (litersVal <= 0) {
          setError("Bitte die getankten Liter angeben.");
          return;
        }
        if (costVal <= 0) {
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

      const targetDates = getDatesBetween(startDate, endDate);
      const existingEntries = findExistingEntriesOnDates(targetDates);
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

      {/* Duplicate Date Confirmation Modal */}
      {duplicateConfirmModal.open && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-amber-500/50 w-full max-w-lg rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Eintrag für dieses Datum bereits vorhanden!
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Du hast für dieses Datum bereits eine Schicht, einen Urlaub
                  oder eine Krankmeldung eingetragen. Bist du sicher, dass du
                  trotzdem einen weiteren Eintrag speichern möchtest?
                </p>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 space-y-2 max-h-48 overflow-y-auto">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                Bereits erfasste Einträge (
                {duplicateConfirmModal.duplicates.length}):
              </span>
              {duplicateConfirmModal.duplicates.map((item, idx) => {
                const isHoliday = item.shift_type === "urlaub";
                const isSick = item.shift_type === "krank";
                return (
                  <div
                    key={item.id || idx}
                    className="flex items-center justify-between text-xs bg-slate-800/90 border border-slate-700/70 px-3 py-2 rounded-lg"
                  >
                    <div>
                      <span className="font-bold text-white">
                        {formatDate(item.date)}
                      </span>
                      <span className="text-slate-400 ml-2">
                        {isHoliday
                          ? "Urlaub"
                          : isSick
                            ? "Krankmeldung"
                            : `${item.tour || "Schicht"} (${
                                item.role_played || "driver"
                              })`}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-amber-300">
                      {!isHoliday && !isSick && item.shift_start
                        ? `${item.shift_start} - ${item.shift_end}`
                        : item.approval_status || "Ausstehend"}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-700">
              <button
                type="button"
                onClick={() =>
                  setDuplicateConfirmModal({
                    open: false,
                    duplicates: [],
                    pendingAction: null,
                    payload: null,
                  })
                }
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={handleConfirmDuplicateProceed}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-extrabold transition cursor-pointer shadow"
              >
                Ja, ich bin sicher (Trotzdem speichern)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Banner for Admin Shift Changes / Leave Updates */}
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

              {/* Refueling Section for BOTH Driver & Co-Driver */}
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

      {/* Weekly Overview Modal (Frei removed; Urlaub/Krank submitted as PENDING admin requests; empty days send nothing) */}
      {showWeeklyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <CalendarCheck className="text-emerald-400" size={20} />
                <h3 className="text-base font-bold text-white">
                  Wochenübersicht (Montag bis Freitag)
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowWeeklyModal(false);
                  setWeeklyConfirmEmptyStep(false);
                }}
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
            ) : weeklyConfirmEmptyStep ? (
              <div className="space-y-4 py-2">
                <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-amber-300 text-sm">
                    <Info size={18} />
                    <span>Hinweis zu nicht eingetragenen Tagen</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">
                    Folgende Tage sind noch <strong>nicht eingetragen</strong>{" "}
                    und werden <strong>nicht an das Backend gesendet</strong>:
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {unassignedWeekDays.map((d) => (
                      <span
                        key={d}
                        className="px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-lg font-bold text-amber-200"
                      >
                        {formatDate(d)}
                      </span>
                    ))}
                  </div>
                  <p className="text-slate-300 pt-2 leading-relaxed">
                    Diese leeren Tage werden{" "}
                    <strong>
                      nicht als Schicht oder Arbeitsstunden für die Woche
                      berechnet
                    </strong>
                    . Falls du an einem dieser Tage gearbeitet hast oder einen
                    Eintrag ergänzen möchtest, füge ihn bitte direkt über das{" "}
                    <strong>Schichterfassungsformular</strong> hinzu.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWeeklyConfirmEmptyStep(false);
                      setShowWeeklyModal(false);
                    }}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    Zum Formular wechseln (Schicht nachtragen)
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitWeeklyReport}
                    disabled={loading}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
                  >
                    {loading
                      ? "Wird gesendet..."
                      : "Verstanden, ohne diese Tage fortfahren"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-slate-400">
                  Übersicht der Arbeitstage (Montag bis Freitag). Urlaubs- und
                  Krankmeldungen werden als{" "}
                  <strong>Anfrage (Ausstehend)</strong> an den Admin gesendet;
                  leere Tage werden nicht als Schicht gezählt:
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
                          <span
                            className={`px-2.5 py-1 rounded font-semibold text-[11px] ${
                              item.isPending
                                ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                : "bg-emerald-500/20 text-emerald-400"
                            }`}
                          >
                            {item.appliedLabel}
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-slate-400 text-[11px]">
                              Aktion:
                            </span>
                            <select
                              value={item.status || ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                setWeeklyStatusMap((prev) => ({
                                  ...prev,
                                  [dateStr]: { ...prev[dateStr], status: val },
                                }));
                              }}
                              className="bg-slate-900 border border-slate-700 text-xs text-white rounded-lg p-1.5 outline-none"
                            >
                              <option value="">
                                Nicht eingetragen (Leer lassen)
                              </option>
                              <option value="urlaub">
                                Urlaub beantragen (Admin-Anfrage)
                              </option>
                              <option value="krank">
                                Krankmeldung einreichen (Admin-Anfrage)
                              </option>
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={handleAttemptWeeklySubmit}
                  disabled={loading}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
                >
                  {loading
                    ? "Sende Anfrage..."
                    : "Wochenübersicht prüfen & Anfrage senden"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Notifications Modal */}
      {showNotificationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl p-6 shadow-2xl space-y-4 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Bell className="text-amber-400" size={20} />
                <h3 className="text-base font-bold text-white">
                  Admin-Änderungen & Meldungen
                </h3>
              </div>
              <button
                onClick={() => setShowNotificationModal(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-3 max-h-96 pr-1">
              {adminNotifications.length === 0 &&
              groupedLeaveUpdates.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  Keine neuen Meldungen oder Änderungen vorhanden.
                </div>
              ) : (
                <>
                  {adminNotifications.map((notif, idx) => (
                    <div
                      key={notif.id || idx}
                      className="bg-slate-800 border border-blue-500/30 p-3.5 rounded-xl space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-300 flex items-center gap-1.5">
                          <CheckCheck size={14} className="text-blue-400" />
                          {notif.title || "Admin-Aktualisierung"}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {notif.created_at
                            ? new Date(notif.created_at).toLocaleString(
                                "de-DE",
                                {
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )
                            : ""}
                        </span>
                      </div>
                      <p className="text-slate-200 leading-relaxed">
                        {notif.message}
                      </p>
                    </div>
                  ))}

                  {adminNotifications.length === 0 &&
                    groupedLeaveUpdates.map((item, idx) => {
                      const isApproved =
                        (item.approval_status || "").toLowerCase() ===
                        "approved";
                      return (
                        <div
                          key={item.id || idx}
                          className="bg-slate-800 border border-slate-700 p-3.5 rounded-xl space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="font-bold text-white block">
                                {item.displayDate} —{" "}
                                {item.tour || item.shift_type}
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
                    })}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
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

                  const statusLower = (
                    shift.approval_status || ""
                  ).toLowerCase();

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
                              {Number(shift.liters) > 0
                                ? `${shift.liters} L${
                                    Number(shift.fuel_cost) > 0
                                      ? ` (€ ${Number(shift.fuel_cost).toFixed(2)})`
                                      : ""
                                  }${
                                    Number(shift.tanken_km) > 0
                                      ? ` @ ${shift.tanken_km} km`
                                      : ""
                                  }`
                                : "Nein"}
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
                            <strong
                              className={
                                statusLower === "approved"
                                  ? "text-emerald-400"
                                  : statusLower === "rejected"
                                    ? "text-red-400"
                                    : "text-amber-300"
                              }
                            >
                              {statusLower === "approved"
                                ? "Genehmigt"
                                : statusLower === "rejected"
                                  ? "Abgelehnt"
                                  : "Ausstehend (Admin-Prüfung)"}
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
