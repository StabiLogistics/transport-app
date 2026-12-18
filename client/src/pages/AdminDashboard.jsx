import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Shield,
  Truck,
  Fuel,
  Gauge,
  Users,
  RefreshCw,
  TrendingUp,
  X,
  ChevronRight,
  ChevronLeft,
  Calendar,
  Trash2,
  Edit2,
  UserPlus,
  List,
  Briefcase,
  FileText,
  Filter,
  LayoutDashboard,
  Activity,
} from "lucide-react";
import {
  getAdminKpis,
  getVehicleDamages,
  deleteAdminShift,
  updateAdminShift,
  createAdminUser,
  getAdminVehicles,
} from "../api/adminApi";
import UserManagement from "../components/admin/UserManagement.jsx";
import DrivenAnalyticsModal from "../components/analytics/DrivenAnalyticsModal.jsx";
import FuelAnalyticsModal from "../components/analytics/FuelAnalyticsModal.jsx";
import AvgConsumptionAnalyticsModal from "../components/analytics/AvgConsumptionAnalyticsModal.jsx";
import ShiftLogsPage from "../pages/ShiftLogsPage.jsx";
import PendingLeaveKpiCard from "../components/admin/PendingLeaveKpiCard.jsx";
import AttendanceTrendWidget from "../components/widgets/AttendanceTrendWidget.jsx";
import ShiftCalendarWidget from "../components/widgets/ShiftCalendarWidget.jsx";
import AdminDamageAlertsWidget, {
  DamageReportsView,
} from "../components/admin/AdminDamageAlertsWidget.jsx";
import VehiclePerformanceView from "../components/admin/VehiclePerformanceView.jsx";
import { formatDate, toCleanDate } from "../utils/dateUtils.js";
import { isFreeEntry } from "../utils/shiftUtils.js";
import { useInactivityLogout } from "../hooks/useInactivityLogout.js";

const getDecimalHours = (start, end) => {
  if (!start || !end) return 0;
  const [startH, startM] = start.split(":").map(Number);
  const [endH, endM] = end.split(":").map(Number);
  if (isNaN(startH) || isNaN(endH)) return 0;
  let startTotalMins = startH * 60 + (startM || 0);
  let endTotalMins = endH * 60 + (endM || 0);
  if (endTotalMins <= startTotalMins) endTotalMins += 24 * 60;
  return Number(((endTotalMins - startTotalMins) / 60).toFixed(2));
};

const getWeekMondayYMD = (ymd) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate(),
  ).padStart(2, "0")}`;
};

const formatCompactDateRange = (startYMD, endYMD) => {
  if (!startYMD) return "";
  const [sy, sm, sd] = startYMD.split("-");
  if (!endYMD || startYMD === endYMD) {
    return `${sd}.${sm}.${sy}`;
  }
  const [ey, em, ed] = endYMD.split("-");
  if (sy === ey && sm === em) {
    return `${sd} - ${ed}.${em}.${ey}`;
  }
  if (sy === ey) {
    return `${sd}.${sm} - ${ed}.${em}.${ey}`;
  }
  return `${sd}.${sm}.${sy} - ${ed}.${em}.${ey}`;
};

const formatModalWeekHeaderRange = (mondayDate, fridayDate) => {
  const monDay = String(mondayDate.getDate()).padStart(2, "0");
  const friDay = String(fridayDate.getDate()).padStart(2, "0");
  const monMonth = mondayDate.toLocaleDateString("en-US", { month: "short" });
  const friMonth = fridayDate.toLocaleDateString("en-US", { month: "short" });
  const monYear = mondayDate.getFullYear();
  const friYear = fridayDate.getFullYear();

  if (monYear === friYear && monMonth === friMonth) {
    return `${monDay} - ${friDay} ${friMonth} ${friYear}`;
  }
  if (monYear === friYear) {
    return `${monDay} ${monMonth} - ${friDay} ${friMonth} ${friYear}`;
  }
  return `${monDay} ${monMonth} ${monYear} - ${friDay} ${friMonth} ${friYear}`;
};

const groupByEmployeeWeek = (shiftsArray = []) => {
  if (!shiftsArray || shiftsArray.length === 0) return [];

  const groupsMap = new Map();

  shiftsArray.forEach((item) => {
    if (isFreeEntry(item)) return;

    const cleanDate = toCleanDate(item.date);
    if (!cleanDate) return;

    const empKey =
      item.employee_id || item.employee_name || item.driver_name || "unknown";
    const weekMonday = getWeekMondayYMD(cleanDate);
    const mapKey = `${empKey}__${weekMonday}`;

    if (!groupsMap.has(mapKey)) {
      const userName =
        item.employee_name ||
        item.driver_name ||
        item.codriver_name ||
        `ID: ${item.employee_id}`;

      groupsMap.set(mapKey, {
        id: mapKey,
        weekMonday,
        employee_id: item.employee_id,
        employee_name: userName,
        role_played: item.role_played || "Employee",
        items: [],
        minDate: cleanDate,
        maxDate: cleanDate,
        totalHours: 0,
        totalKm: 0,
        totalLiters: 0,
        totalFuelCost: 0,
        workDaysCount: 0,
        holidayDaysCount: 0,
        sickDaysCount: 0,
      });
    }

    const grp = groupsMap.get(mapKey);
    grp.items.push(item);

    if (cleanDate < grp.minDate) grp.minDate = cleanDate;
    if (cleanDate > grp.maxDate) grp.maxDate = cleanDate;

    const remark = (item.bemerkung || "").toLowerCase();
    const tourStr = (item.tour || "").toLowerCase();
    const isHoliday =
      item.shift_type === "urlaub" ||
      tourStr.includes("urlaub") ||
      remark.includes("urlaub");
    const isSick =
      item.shift_type === "krank" ||
      tourStr.includes("krank") ||
      remark.includes("krank");

    if (isHoliday) {
      grp.holidayDaysCount += 1;
    } else if (isSick) {
      grp.sickDaysCount += 1;
    } else {
      grp.workDaysCount += 1;
      const hrs =
        Number(item.total_hours) > 0
          ? Number(item.total_hours)
          : getDecimalHours(item.shift_start, item.shift_end);
      grp.totalHours += hrs;

      const drove =
        Number(item.drove_km) ||
        (Number(item.ankunft_km) > Number(item.abfahrt_km)
          ? Number(item.ankunft_km) - Number(item.abfahrt_km)
          : 0);
      grp.totalKm += drove;
      grp.totalLiters += parseFloat(item.liters || 0);
      grp.totalFuelCost += parseFloat(item.fuel_cost || 0);
    }
  });

  const result = Array.from(groupsMap.values()).map((grp) => {
    const statuses = grp.items.map((i) =>
      (i.approval_status || "approved").toLowerCase(),
    );
    let overallStatus = "approved";
    if (statuses.includes("pending")) {
      overallStatus = "pending";
    } else if (statuses.every((st) => st === "rejected")) {
      overallStatus = "rejected";
    }

    return {
      ...grp,
      displayDateRange: formatCompactDateRange(grp.minDate, grp.maxDate),
      totalHours: Number(grp.totalHours.toFixed(2)),
      overallStatus,
    };
  });

  return result.sort((a, b) => {
    if (a.weekMonday !== b.weekMonday) {
      return b.weekMonday.localeCompare(a.weekMonday);
    }
    return a.employee_name.localeCompare(b.employee_name);
  });
};

export default function AdminDashboard({ onLogout }) {
  // Silent 10-minute inactivity & expired token logout (no visible timer)
  useInactivityLogout(onLogout, true);

  const [driverShifts, setDriverShifts] = useState([]);
  const [coDriverShifts, setCoDriverShifts] = useState([]);
  const [allUnifiedShifts, setAllUnifiedShifts] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [kpis, setKpis] = useState({
    totalKm: 0,
    totalFuel: 0,
    totalDriverShifts: 0,
    totalCoDriverShifts: 0,
    avgFuelConsumption: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [adminView, setAdminView] = useState("dashboard");
  const [showFuelModal, setShowFuelModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "employee",
  });
  const [userError, setUserError] = useState("");
  const [userSuccess, setUserSuccess] = useState("");
  const [showAvgConsumptionModal, setShowAvgConsumptionModal] = useState(false);
  const [adminSubView, setAdminSubView] = useState("dashboard");

  const [selectedPerson, setSelectedPerson] = useState(null);
  const [adminModalTab, setAdminModalTab] = useState("paperTable");
  const [modalWeekOffset, setModalWeekOffset] = useState(0);
  const [modalRoleFilter, setModalRoleFilter] = useState("all");

  // Table period filter ("upcoming" shows current month + all future weeks)
  const [tableRangeFilter, setTableRangeFilter] = useState("upcoming");

  const [editingShift, setEditingShift] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [showDrivenModal, setShowDrivenModal] = useState(false);
  const [reportedDamages, setReportedDamages] = useState([]);

  const currentYearMonthFuel = `${new Date().getFullYear()}-${String(
    new Date().getMonth() + 1,
  ).padStart(2, "0")}`;

  const currentMonthStartYMD = `${currentYearMonthFuel}-01`;

  const currentMonthFuel = allUnifiedShifts
    .filter(
      (s) => s.date && toCleanDate(s.date).startsWith(currentYearMonthFuel),
    )
    .reduce((acc, s) => acc + parseFloat(s.liters || 0), 0);

  const derivedAvgPricePerLiter = useMemo(() => {
    let totalLitersWithCost = 0;
    let totalCostRecorded = 0;

    allUnifiedShifts.forEach((s) => {
      const l = parseFloat(s.liters || 0);
      const c = parseFloat(s.fuel_cost || 0);
      const ppl = parseFloat(s.price_per_liter || 0);

      if (l > 0 && c > 0) {
        totalLitersWithCost += l;
        totalCostRecorded += c;
      } else if (l > 0 && ppl > 0) {
        totalLitersWithCost += l;
        totalCostRecorded += l * ppl;
      }
    });

    return totalLitersWithCost > 0
      ? totalCostRecorded / totalLitersWithCost
      : 0;
  }, [allUnifiedShifts]);

  const currentMonthShiftsAvg = allUnifiedShifts.filter(
    (s) => s.date && toCleanDate(s.date).startsWith(currentYearMonthFuel),
  );
  const currentMonthKmAvg = currentMonthShiftsAvg.reduce(
    (acc, s) => acc + (s.drove_km || s.ankunft_km - s.abfahrt_km || 0),
    0,
  );
  const currentMonthAvgFuel = currentMonthShiftsAvg.reduce(
    (acc, s) => acc + parseFloat(s.liters || 0),
    0,
  );
  const monthlyAvgConsumptionRate =
    currentMonthKmAvg > 0
      ? ((currentMonthAvgFuel / currentMonthKmAvg) * 100).toFixed(1)
      : "0.0";

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [data, damagesData, kfzData] = await Promise.all([
        getAdminKpis(),
        getVehicleDamages().catch(() => null),
        typeof getAdminVehicles === "function"
          ? getAdminVehicles().catch(() => null)
          : Promise.resolve(null),
      ]);

      const summary = data.companySummary || {};
      const allShifts = (data.shifts || [])
        .filter((s) => !isFreeEntry(s))
        .map((s) => ({
          ...s,
          date: toCleanDate(s.date),
        }));

      setAllUnifiedShifts(allShifts);

      if (kfzData?.vehicles) {
        setVehicles(kfzData.vehicles);
      }

      if (damagesData?.damages) {
        setReportedDamages(damagesData.damages);
      }

      const driverData = allShifts.filter(
        (s) => s.role_played === "driver" || s.role_played === "fahrer",
      );
      const coDriverData = allShifts.filter(
        (s) =>
          s.role_played === "codriver" ||
          s.role_played === "beifahrer" ||
          s.role_played === "coDriver",
      );

      setDriverShifts(driverData);
      setCoDriverShifts(coDriverData);

      const totalKm = parseFloat(summary.total_company_km) || 0;
      const totalFuel = parseFloat(summary.total_fuel_liters) || 0;
      const avgFuel = totalKm > 0 ? (totalFuel / totalKm) * 100 : 0;

      setKpis({
        totalKm,
        totalFuel: totalFuel.toFixed(1),
        totalDriverShifts: driverData.length,
        totalCoDriverShifts: coDriverData.length,
        avgFuelConsumption: avgFuel.toFixed(1),
      });
    } catch (err) {
      console.error("Error fetching admin data:", err);
      setError(
        err.response?.data?.error ||
          err.message ||
          "Failed to load KPI analytics data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const currentMonthKm = allUnifiedShifts
    .filter(
      (shift) =>
        shift.date && toCleanDate(shift.date).startsWith(currentYearMonthFuel),
    )
    .reduce(
      (acc, s) => acc + (s.drove_km || s.ankunft_km - s.abfahrt_km || 0),
      0,
    );

  const handleDeleteWeeklyGroup = async (weekGroup) => {
    const count = weekGroup.items?.length || 1;
    if (
      !window.confirm(
        `Möchtest du alle ${count} Einträge von ${weekGroup.employee_name} (${weekGroup.displayDateRange}) wirklich löschen?`,
      )
    )
      return;

    try {
      for (const item of weekGroup.items) {
        await deleteAdminShift(item.id, item.role_played);
      }

      fetchAdminData();
      if (selectedPerson) setSelectedPerson(null);
    } catch (err) {
      alert(err.response?.data?.error || "Fehler beim Löschen der Einträge.");
    }
  };

  const handleStartEdit = (shift) => {
    setEditingShift(shift);
    setEditFormData({
      date: shift.date ? toCleanDate(shift.date) : "",
      tour: shift.tour || "",
      kfz: shift.kfz || "",
      shift_start: shift.shift_start || "",
      shift_end: shift.shift_end || "",
      abfahrt_km: shift.abfahrt_km ?? "",
      ankunft_km: shift.ankunft_km ?? "",
      tanken_km: shift.tanken_km ?? "",
      liters: shift.liters ?? "",
      fuel_cost: shift.fuel_cost ?? "",
      bemerkung: shift.bemerkung || "",
      role_played: shift.role_played || "driver",
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      await updateAdminShift(
        editingShift.id,
        editFormData.role_played,
        editFormData,
      );

      setEditingShift(null);
      await fetchAdminData();
      if (selectedPerson) {
        setSelectedPerson((prev) => {
          if (!prev) return null;
          const updatedShifts = (prev.shifts || []).map((item) =>
            item.id === editingShift.id
              ? {
                  ...item,
                  ...editFormData,
                  drove_km:
                    Number(editFormData.ankunft_km) >
                    Number(editFormData.abfahrt_km)
                      ? Number(editFormData.ankunft_km) -
                        Number(editFormData.abfahrt_km)
                      : item.drove_km,
                }
              : item,
          );
          return { ...prev, shifts: updatedShifts };
        });
      }
    } catch (err) {
      alert(err.response?.data?.error || "Failed to update shift log.");
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setUserError("");
    setUserSuccess("");

    try {
      await createAdminUser(newUserForm);

      setUserSuccess(`User "${newUserForm.name}" created successfully!`);
      setNewUserForm({ name: "", email: "", password: "", role: "employee" });
      fetchAdminData();

      setTimeout(() => {
        setShowUserModal(false);
        setUserSuccess("");
      }, 1500);
    } catch (err) {
      setUserError(err.response?.data?.error || "Failed to create user.");
    }
  };

  const handleOpenPersonDetails = (
    name,
    role,
    shifts,
    targetWeekMonday = null,
  ) => {
    const nonFreeShifts = (shifts || []).filter((s) => !isFreeEntry(s));
    setSelectedPerson({ name, role, shifts: nonFreeShifts });
    setAdminModalTab("paperTable");
    setModalRoleFilter("all");

    if (targetWeekMonday) {
      const now = new Date();
      const currentDayOfWeek = now.getDay();
      const distanceToMonday =
        currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek;
      const currentMonday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + distanceToMonday,
      );
      const [ty, tm, td] = targetWeekMonday.split("-").map(Number);
      const targetMonday = new Date(ty, tm - 1, td);
      const diffWeeks = Math.round(
        (targetMonday - currentMonday) / (7 * 24 * 60 * 60 * 1000),
      );
      setModalWeekOffset(diffWeeks);
    } else {
      setModalWeekOffset(0);
    }
  };

  const selectedModalWeekInfo = useMemo(() => {
    const now = new Date();
    const currentDayOfWeek = now.getDay();
    const distanceToMonday = currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek;

    const monday = new Date(now);
    monday.setDate(monday.getDate() + distanceToMonday + modalWeekOffset * 7);
    monday.setHours(0, 0, 0, 0);

    const friday = new Date(monday);
    friday.setDate(friday.getDate() + 4);
    friday.setHours(23, 59, 59, 999);

    return {
      monday,
      friday,
      rangeLabel: formatModalWeekHeaderRange(monday, friday),
    };
  }, [modalWeekOffset]);

  // Supports "upcoming" (current month + future weeks), "all", and "currentMonth"
  const displayedWeeklyGroups = useMemo(() => {
    const filteredShifts = allUnifiedShifts.filter((s) => {
      if (!s.date || isFreeEntry(s)) return false;
      const cleanDate = toCleanDate(s.date);
      if (!cleanDate) return false;

      if (tableRangeFilter === "all") return true;
      if (tableRangeFilter === "currentMonth") {
        return cleanDate.startsWith(currentYearMonthFuel);
      }
      // "upcoming": current month + all future dates (2027+)
      return cleanDate >= currentMonthStartYMD;
    });

    return groupByEmployeeWeek(filteredShifts);
  }, [
    allUnifiedShifts,
    tableRangeFilter,
    currentYearMonthFuel,
    currentMonthStartYMD,
  ]);

  const currentMonthLabel = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const monthIndex = now.getMonth();
    const monthStr = now.toLocaleDateString("en-US", { month: "short" });
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return `${monthStr} 01-${lastDay} ${year}`;
  }, []);

  const tableHeaderLabel = useMemo(() => {
    if (tableRangeFilter === "all") return "Alle Zeiträume";
    if (tableRangeFilter === "currentMonth") return currentMonthLabel;
    return `${currentMonthLabel} + Zukunft`;
  }, [tableRangeFilter, currentMonthLabel]);

  const displayedTotalShiftsCount = displayedWeeklyGroups.reduce(
    (sum, g) => sum + g.items.length,
    0,
  );

  const editLiters = parseFloat(editFormData.liters) || 0;
  const editCost = parseFloat(editFormData.fuel_cost) || 0;
  const editPricePerLiter =
    editLiters > 0 && editCost > 0
      ? Number((editCost / editLiters).toFixed(3))
      : 0;

  if (adminSubView === "shiftLogsPage") {
    return (
      <ShiftLogsPage
        driverShifts={driverShifts}
        coDriverShifts={coDriverShifts}
        onBack={() => setAdminSubView("dashboard")}
      />
    );
  }

  return (
    <div className="space-y-6 relative">
      {/* Top Admin Navigation Header */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border border-slate-700/80 rounded-2xl p-5 shadow-2xl">
        <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-5">
          <div className="flex items-center space-x-3.5">
            <div className="w-12 h-12 flex items-center justify-center bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl text-white shadow-lg shadow-blue-500/25 border border-blue-400/30">
              <Shield size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-extrabold text-white tracking-tight">
                  Admin Control Center
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-blue-500/15 text-blue-400 border border-blue-500/30 rounded-full">
                  Supervisor
                </span>
              </div>
              <p className="text-slate-400 text-xs mt-0.5">
                Flottensteuerung, Fahrzeug-Performance & Mitarbeiterverwaltung
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-950/80 p-1.5 rounded-2xl border border-slate-700/80 shadow-inner">
              <button
                onClick={() => setAdminView("dashboard")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs cursor-pointer transition-all duration-200 ${
                  adminView === "dashboard"
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <LayoutDashboard size={15} />
                <span>Command Center</span>
              </button>

              <button
                onClick={() => setAdminView("users")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs cursor-pointer transition-all duration-200 ${
                  adminView === "users"
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <Users size={15} />
                <span>Benutzer verwalten</span>
              </button>

              <AdminDamageAlertsWidget
                activeView={adminView}
                onViewChange={setAdminView}
              />

              <button
                onClick={() => setAdminView("performance")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs cursor-pointer transition-all duration-200 ${
                  adminView === "performance"
                    ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/25"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <Activity size={15} />
                <span>Fahrzeug-Performance</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowUserModal(true)}
                className="flex items-center gap-2 bg-emerald-600/90 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-lg shadow-emerald-600/20 border border-emerald-400/30 active:scale-95"
              >
                <UserPlus size={15} />
                <span>Benutzer hinzufügen</span>
              </button>

              <button
                onClick={fetchAdminData}
                disabled={loading}
                className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white px-4 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border border-slate-600/80 shadow-sm active:scale-95"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin text-blue-400" : ""}
                />
                <span>{loading ? "Lädt..." : "Aktualisieren"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/40 text-red-400 rounded-xl text-sm shadow-md">
          {error}
        </div>
      )}

      {adminView === "users" ? (
        <UserManagement />
      ) : adminView === "damages" ? (
        <DamageReportsView />
      ) : adminView === "performance" ? (
        <VehiclePerformanceView
          shifts={allUnifiedShifts}
          damages={reportedDamages}
          vehicles={vehicles}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div
              onClick={() => setShowDrivenModal(true)}
              className="bg-slate-800 border border-slate-700/80 rounded-2xl p-5 shadow-xl flex items-center justify-between cursor-pointer hover:border-blue-500/50 hover:bg-slate-700/30 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-blue-400 transition">
                  Fahrstrecke (Monat)
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {Number(currentMonthKm).toLocaleString()}{" "}
                  <span className="text-sm font-normal text-slate-400">km</span>
                </h3>
                <span className="text-[10px] text-blue-400/90 font-medium block mt-0.5">
                  Filter: Tag / Woche / Monat / Fahrer
                </span>
              </div>
              <div className="w-12 h-12 flex items-center justify-center bg-blue-500/10 text-blue-400 rounded-full border border-blue-500/20 shadow-inner group-hover:scale-105 transition">
                <Gauge size={22} />
              </div>
            </div>

            <div
              onClick={() => setShowFuelModal(true)}
              className="bg-slate-800 border border-slate-700/80 rounded-2xl p-5 shadow-xl flex items-center justify-between cursor-pointer hover:border-amber-500/50 hover:bg-slate-700/30 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-amber-400 transition">
                  Kraftstoff (Monat)
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {currentMonthFuel.toFixed(1)}{" "}
                  <span className="text-sm font-normal text-slate-400">L</span>
                </h3>
                {derivedAvgPricePerLiter > 0 && (
                  <span className="text-[10px] text-amber-300/90 font-medium block mt-0.5">
                    Ø €{derivedAvgPricePerLiter.toFixed(3)} / Liter
                  </span>
                )}
              </div>
              <div className="w-12 h-12 flex items-center justify-center bg-amber-500/10 text-amber-400 rounded-full border border-amber-500/20 shadow-inner group-hover:scale-105 transition">
                <Fuel size={22} />
              </div>
            </div>

            <div
              onClick={() => setShowAvgConsumptionModal(true)}
              className="bg-slate-800 border border-slate-700/80 rounded-2xl p-5 shadow-xl flex items-center justify-between cursor-pointer hover:border-emerald-500/50 hover:bg-slate-700/30 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-emerald-400 transition">
                  Ø Verbrauch
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {monthlyAvgConsumptionRate}{" "}
                  <span className="text-sm font-normal text-slate-400">
                    L/100km
                  </span>
                </h3>
              </div>
              <div className="w-12 h-12 flex items-center justify-center bg-emerald-500/10 text-emerald-400 rounded-full border border-emerald-500/20 shadow-inner group-hover:scale-105 transition">
                <TrendingUp size={22} />
              </div>
            </div>

            <div
              onClick={() => setAdminSubView("shiftLogsPage")}
              className="bg-slate-800 border border-slate-700/80 rounded-2xl p-5 shadow-xl flex items-center justify-between cursor-pointer hover:border-teal-500/50 hover:bg-slate-700/30 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-teal-400 transition">
                  Einträge (Ansicht)
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {displayedTotalShiftsCount}
                </h3>
              </div>
              <div className="w-12 h-12 flex items-center justify-center bg-teal-500/10 text-teal-400 rounded-full border border-teal-500/20 shadow-inner group-hover:scale-105 transition">
                <Users size={22} />
              </div>
            </div>

            <PendingLeaveKpiCard onRefreshSummary={fetchAdminData} />
          </div>

          <div className="mt-8">
            <AttendanceTrendWidget />
          </div>

          {/* Weekly Grouped Employee Table */}
          <div className="bg-slate-800 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex flex-col sm:flex-row border-b border-slate-700 bg-slate-800/90 sm:items-center justify-between gap-3 px-6 py-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2.5">
                <div className="w-8 h-8 flex items-center justify-center bg-blue-500/10 text-blue-400 rounded-full border border-blue-500/20">
                  <Briefcase size={16} />
                </div>
                Mitarbeiter-Einträge & Schichtprotokolle ({tableHeaderLabel})
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-300">
                  <Filter size={13} className="text-blue-400" />
                  <select
                    value={tableRangeFilter}
                    onChange={(e) => setTableRangeFilter(e.target.value)}
                    className="bg-transparent text-white font-semibold outline-none cursor-pointer"
                  >
                    <option value="upcoming" className="bg-slate-900">
                      Aktueller Monat + Zukunft
                    </option>
                    <option value="all" className="bg-slate-900">
                      Alle Zeiträume
                    </option>
                    <option value="currentMonth" className="bg-slate-900">
                      Nur aktueller Monat
                    </option>
                  </select>
                </div>

                <span className="text-xs text-slate-400 bg-slate-900/60 px-3 py-1.5 rounded-full border border-slate-700">
                  {displayedWeeklyGroups.length} Wochenblöcke (
                  {displayedTotalShiftsCount} Einzeltage)
                </span>
              </div>
            </div>

            <div className="overflow-y-auto max-h-[450px] pr-2 custom-scrollbar">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-900/90 text-xs text-slate-400 uppercase border-b border-slate-700">
                  <tr>
                    <th className="px-4 py-3">Datum / Zeitraum</th>
                    <th className="px-4 py-3">Mitarbeiter</th>
                    <th className="px-4 py-3">Dauer / Details (Woche)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aktionen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60">
                  {displayedWeeklyGroups.length === 0 ? (
                    <tr>
                      <td
                        colSpan="5"
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Keine Schichten, Urlaube oder Krankmeldungen für diesen
                        Zeitraum ({tableHeaderLabel}) gefunden.
                      </td>
                    </tr>
                  ) : (
                    displayedWeeklyGroups.map((weekGrp) => {
                      const userName = weekGrp.employee_name;
                      const filteredPersonShifts = allUnifiedShifts.filter(
                        (s) =>
                          (s.employee_name || s.driver_name) === userName &&
                          !isFreeEntry(s),
                      );

                      return (
                        <tr
                          key={weekGrp.id}
                          className="hover:bg-slate-700/30 transition"
                        >
                          <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">
                            {weekGrp.displayDateRange}
                          </td>

                          <td className="px-4 py-3.5 font-semibold text-blue-400">
                            <button
                              onClick={() =>
                                handleOpenPersonDetails(
                                  userName,
                                  weekGrp.role_played,
                                  filteredPersonShifts,
                                  weekGrp.weekMonday,
                                )
                              }
                              className="text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer underline underline-offset-2"
                            >
                              {userName} <ChevronRight size={14} />
                            </button>
                          </td>

                          <td className="px-4 py-3.5 text-xs text-slate-200">
                            <div className="flex flex-wrap items-center gap-2">
                              {weekGrp.workDaysCount > 0 && (
                                <span className="bg-slate-900 border border-slate-700 px-2.5 py-1 rounded-lg font-semibold text-white">
                                  {weekGrp.workDaysCount} Schicht(en) •{" "}
                                  <span className="text-emerald-400">
                                    {weekGrp.totalHours.toFixed(1)} Std.
                                  </span>
                                  {weekGrp.totalKm > 0 && (
                                    <span className="text-blue-300">
                                      {" "}
                                      (+{weekGrp.totalKm.toLocaleString()} km)
                                    </span>
                                  )}
                                </span>
                              )}

                              {weekGrp.totalLiters > 0 && (
                                <span className="bg-amber-500/10 border border-amber-500/30 text-amber-300 px-2.5 py-1 rounded-lg font-semibold">
                                  ⛽ {weekGrp.totalLiters.toFixed(1)} L
                                  {weekGrp.totalFuelCost > 0
                                    ? ` (€${weekGrp.totalFuelCost.toFixed(2)})`
                                    : ""}
                                </span>
                              )}

                              {weekGrp.holidayDaysCount > 0 && (
                                <span className="bg-amber-500/20 border border-amber-500/30 text-amber-300 px-2.5 py-1 rounded-lg font-bold">
                                  Urlaub: {weekGrp.holidayDaysCount} Tag(e)
                                </span>
                              )}

                              {weekGrp.sickDaysCount > 0 && (
                                <span className="bg-red-500/20 border border-red-500/30 text-red-300 px-2.5 py-1 rounded-lg font-bold">
                                  Krank: {weekGrp.sickDaysCount} Tag(e)
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-xs">
                            <span
                              className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] shadow-sm ${
                                weekGrp.overallStatus === "approved"
                                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                  : weekGrp.overallStatus === "rejected"
                                    ? "bg-red-500/20 text-red-400 border border-red-500/30"
                                    : "bg-amber-500/20 text-amber-400 animate-pulse border border-amber-500/30"
                              }`}
                            >
                              {weekGrp.overallStatus}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <div className="flex items-center justify-end space-x-2">
                              <button
                                onClick={() =>
                                  handleOpenPersonDetails(
                                    userName,
                                    weekGrp.role_played,
                                    filteredPersonShifts,
                                    weekGrp.weekMonday,
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-xl transition cursor-pointer"
                                title="Wochendetails öffnen"
                              >
                                Details
                              </button>
                              <button
                                onClick={() => handleDeleteWeeklyGroup(weekGrp)}
                                className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-xl transition cursor-pointer"
                                title="Wocheneinträge löschen"
                              >
                                <Trash2 size={16} />
                              </button>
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
        </>
      )}

      {/* User Modal */}
      {showUserModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6 text-white">
            <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-3">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <UserPlus size={18} className="text-blue-400" />
                Neuen Benutzer registrieren
              </h3>
              <button
                onClick={() => setShowUserModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {userError && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/40 text-red-400 rounded-xl text-xs">
                {userError}
              </div>
            )}
            {userSuccess && (
              <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 rounded-xl text-xs">
                {userSuccess}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Vollständiger Name
                </label>
                <input
                  type="text"
                  placeholder="Max Mustermann"
                  value={newUserForm.name}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, name: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 shadow-inner"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  E-Mail-Adresse
                </label>
                <input
                  type="email"
                  placeholder="employee@transport.com"
                  value={newUserForm.email}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, email: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 shadow-inner"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Initialpasswort
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={newUserForm.password}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, password: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 shadow-inner"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Rolle
                </label>
                <select
                  value={newUserForm.role}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, role: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 shadow-inner"
                >
                  <option value="employee">Employee</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-sm cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold cursor-pointer shadow-md"
                >
                  Benutzer erstellen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Person Details Modal (z-50) */}
      {selectedPerson && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-6xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div
                  className={`p-3 rounded-xl text-white ${
                    (selectedPerson.role || "")
                      .toLowerCase()
                      .includes("beifahrer") ||
                    (selectedPerson.role || "")
                      .toLowerCase()
                      .includes("codriver")
                      ? "bg-emerald-600"
                      : "bg-blue-600"
                  }`}
                >
                  <Truck size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">
                    {selectedPerson.name}
                  </h3>
                  <p className="text-slate-400 text-xs">
                    Rolle:{" "}
                    <span className="uppercase font-semibold text-slate-200">
                      {selectedPerson.role}
                    </span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPerson(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4 bg-slate-900/60 border-b border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex gap-2">
                <button
                  onClick={() => setAdminModalTab("paperTable")}
                  className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
                    adminModalTab === "paperTable"
                      ? "bg-blue-600 text-white shadow-md"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  <FileText size={15} /> Schichttabelle (
                  {selectedModalWeekInfo.rangeLabel})
                </button>
                <button
                  onClick={() => setAdminModalTab("calendar")}
                  className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
                    adminModalTab === "calendar"
                      ? "bg-blue-600 text-white shadow-md"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  <Calendar size={15} /> Visueller Kalender
                </button>
                <button
                  onClick={() => setAdminModalTab("list")}
                  className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
                    adminModalTab === "list"
                      ? "bg-blue-600 text-white shadow-md"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  <List size={15} /> Listenansicht
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {adminModalTab === "paperTable" ? (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-center justify-between bg-slate-900 border border-slate-700 p-3 rounded-xl gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setModalWeekOffset((prev) => prev - 1)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1 border border-slate-700 cursor-pointer shadow-sm"
                      >
                        <ChevronLeft size={14} /> Vorherige Woche
                      </button>
                      <button
                        onClick={() => setModalWeekOffset(0)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer shadow-sm ${
                          modalWeekOffset === 0
                            ? "bg-blue-600 border-blue-500 text-white shadow-blue-500/20"
                            : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        Aktuelle Woche
                      </button>
                      <button
                        onClick={() => setModalWeekOffset((prev) => prev + 1)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1 border border-slate-700 cursor-pointer shadow-sm"
                      >
                        Nächste Woche <ChevronRight size={14} />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Filter size={13} /> Rolle:
                      </span>
                      <select
                        value={modalRoleFilter}
                        onChange={(e) => setModalRoleFilter(e.target.value)}
                        className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-none font-semibold cursor-pointer shadow-inner"
                      >
                        <option value="all">Alle Rollen</option>
                        <option value="driver">Driver (Fahrer)</option>
                        <option value="codriver">Co-Driver (Beifahrer)</option>
                      </select>
                    </div>
                  </div>

                  <div className="bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-xl">
                    <div className="p-4 bg-slate-800 border-b border-slate-700 flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-sm text-white">
                          Arbeitswoche ({selectedModalWeekInfo.rangeLabel})
                        </h4>
                        <p className="text-xs text-slate-400">
                          Offizielle Schicht- und Fahrtdokumentation nach
                          Vorlage
                        </p>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-300">
                        <thead className="bg-slate-950 text-slate-400 uppercase border-b border-slate-800 text-[11px]">
                          <tr>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Datum
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Arbeitsbeginn / -ende
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Tour / Status
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Rolle
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Kfz
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Tanken km-Stand
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Liter / Kosten
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Abfahrt km-Stand
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              Ankunft km-Stand
                            </th>
                            <th className="px-3 py-3 border-r border-slate-800">
                              gef. Km
                            </th>
                            <th className="px-3 py-3 text-right">Aktion</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {(() => {
                            const shiftsList =
                              selectedPerson?.shifts ||
                              selectedPerson?.allShifts ||
                              [];

                            const { monday, friday } = selectedModalWeekInfo;

                            const filteredWeekShifts = shiftsList.filter(
                              (s) => {
                                if (!s.date || isFreeEntry(s)) return false;
                                const clean = toCleanDate(s.date);
                                if (!clean) return false;
                                const [y, m, dayNum] = clean
                                  .split("-")
                                  .map(Number);
                                const d = new Date(y, m - 1, dayNum);
                                const inRange =
                                  d >= monday &&
                                  d <= friday &&
                                  d.getDay() >= 1 &&
                                  d.getDay() <= 5;
                                if (!inRange) return false;

                                if (modalRoleFilter !== "all") {
                                  const rp = (
                                    s.role_played || "driver"
                                  ).toLowerCase();
                                  if (
                                    modalRoleFilter === "driver" &&
                                    rp !== "driver" &&
                                    rp !== "fahrer"
                                  )
                                    return false;
                                  if (
                                    modalRoleFilter === "codriver" &&
                                    rp !== "codriver" &&
                                    rp !== "beifahrer"
                                  )
                                    return false;
                                }
                                return true;
                              },
                            );

                            if (filteredWeekShifts.length === 0) {
                              return (
                                <tr>
                                  <td
                                    colSpan="11"
                                    className="px-4 py-8 text-center text-slate-500 italic"
                                  >
                                    Keine Schichteinträge für diesen Zeitraum
                                    gefunden.
                                  </td>
                                </tr>
                              );
                            }

                            return filteredWeekShifts.map((s, idx) => {
                              const drove =
                                s.drove_km ||
                                (Number(s.ankunft_km) > Number(s.abfahrt_km)
                                  ? Number(s.ankunft_km) - Number(s.abfahrt_km)
                                  : 0);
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
                              const rolePlayed = s.role_played || "driver";
                              const isCoDriver =
                                rolePlayed
                                  .toLowerCase()
                                  .includes("beifahrer") ||
                                rolePlayed.toLowerCase().includes("codriver");
                              const liters = parseFloat(s.liters || 0);
                              const cost = parseFloat(s.fuel_cost || 0);

                              return (
                                <tr
                                  key={s.id || idx}
                                  className="hover:bg-slate-800/50 transition"
                                >
                                  <td className="px-3 py-3 font-medium text-white border-r border-slate-800">
                                    {formatDate(s.date)}
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-800">
                                    {isHoliday || isSick
                                      ? "Abwesend"
                                      : `${s.shift_start || "—"} / ${s.shift_end || "—"}`}
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-800">
                                    {isHoliday ? (
                                      <div className="space-y-0.5">
                                        <span className="text-amber-300 font-bold block">
                                          URLAUB
                                        </span>
                                        <span
                                          className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-bold ${
                                            s.approval_status === "approved"
                                              ? "bg-emerald-500/20 text-emerald-400"
                                              : "bg-amber-500/20 text-amber-400"
                                          }`}
                                        >
                                          {s.approval_status || "Approved"}
                                        </span>
                                      </div>
                                    ) : isSick ? (
                                      <div className="space-y-0.5">
                                        <span className="text-red-400 font-bold block">
                                          KRANK
                                        </span>
                                        <span
                                          className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-bold ${
                                            s.approval_status === "approved"
                                              ? "bg-emerald-500/20 text-emerald-400"
                                              : "bg-amber-500/20 text-amber-400"
                                          }`}
                                        >
                                          {s.approval_status || "Approved"}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-blue-300 font-semibold">
                                        {s.tour || "—"}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-800">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                        isCoDriver
                                          ? "bg-emerald-500/20 text-emerald-300"
                                          : "bg-blue-500/20 text-blue-300"
                                      }`}
                                    >
                                      {rolePlayed}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-800">
                                    {isHoliday || isSick ? "—" : s.kfz || "—"}
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-800">
                                    {s.tanken_km || "—"}
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-800 text-amber-300 font-semibold">
                                    {liters > 0 ? (
                                      <div>
                                        <span>{liters.toFixed(1)} L</span>
                                        {cost > 0 && (
                                          <span className="block text-[10px] text-emerald-400">
                                            €{cost.toFixed(2)} (€
                                            {(cost / liters).toFixed(2)}/L)
                                          </span>
                                        )}
                                      </div>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-800">
                                    {s.abfahrt_km || "—"}
                                  </td>
                                  <td className="px-3 py-3 border-r border-slate-800">
                                    {s.ankunft_km || "—"}
                                  </td>
                                  <td className="px-3 py-3 font-extrabold text-emerald-400 border-r border-slate-800">
                                    {drove ? `${drove} km` : "—"}
                                  </td>
                                  <td className="px-3 py-3 text-right">
                                    {!isHoliday && !isSick && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleStartEdit(s);
                                        }}
                                        className="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded-lg transition cursor-pointer"
                                        title="Schicht bearbeiten"
                                      >
                                        <Edit2 size={14} />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : adminModalTab === "calendar" ? (
                <div className="bg-slate-900 p-4 rounded-2xl border border-slate-700/60 shadow-inner">
                  <ShiftCalendarWidget
                    shifts={(
                      selectedPerson?.shifts ||
                      selectedPerson?.allShifts ||
                      []
                    ).filter((s) => !isFreeEntry(s))}
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {(() => {
                    const shiftsList = (
                      selectedPerson?.shifts ||
                      selectedPerson?.allShifts ||
                      []
                    ).filter((s) => !isFreeEntry(s));
                    const weeklyMap = {};

                    shiftsList.forEach((s) => {
                      if (!s.date) return;
                      const clean = toCleanDate(s.date);
                      if (!clean) return;
                      const [y, m, dayNum] = clean.split("-").map(Number);
                      const d = new Date(y, m - 1, dayNum);
                      const year = d.getFullYear();
                      const firstJan = new Date(year, 0, 1);
                      const weekNo = Math.ceil(
                        ((d - firstJan) / 86400000 + firstJan.getDay() + 1) / 7,
                      );
                      const weekKey = `KW ${weekNo} (${year})`;

                      if (!weeklyMap[weekKey]) {
                        weeklyMap[weekKey] = {
                          weekTitle: weekKey,
                          shifts: [],
                          totalKm: 0,
                          totalFuel: 0,
                          shiftCount: 0,
                        };
                      }
                      weeklyMap[weekKey].shifts.push(s);
                      weeklyMap[weekKey].totalKm += Number(
                        s.drove_km || s.ankunft_km - s.abfahrt_km || 0,
                      );
                      weeklyMap[weekKey].totalFuel += Number(s.liters || 0);
                      weeklyMap[weekKey].shiftCount += 1;
                    });

                    const weeklyGroups = Object.values(weeklyMap);

                    if (weeklyGroups.length === 0) {
                      return (
                        <div className="p-8 text-center text-slate-500 text-xs">
                          Keine Einträge für die Listenansicht vorhanden.
                        </div>
                      );
                    }

                    return weeklyGroups.map((grp, gIdx) => (
                      <div
                        key={gIdx}
                        className="bg-slate-900 border border-slate-700 rounded-2xl p-4 space-y-3 shadow-lg"
                      >
                        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                          <h4 className="font-bold text-sm text-blue-400 flex items-center gap-2">
                            <Calendar size={16} /> {grp.weekTitle}
                          </h4>
                          <div className="flex items-center gap-3 text-xs text-slate-300">
                            <span>
                              Einsätze:{" "}
                              <strong className="text-white">
                                {grp.shiftCount}
                              </strong>
                            </span>
                            <span>
                              Gesamtstrecke:{" "}
                              <strong className="text-emerald-400">
                                {grp.totalKm.toLocaleString()} km
                              </strong>
                            </span>
                            <span>
                              Getankt:{" "}
                              <strong className="text-amber-300">
                                {grp.totalFuel.toFixed(1)} L
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {grp.shifts.map((shift, sIdx) => {
                            const remark = (
                              shift.bemerkung || ""
                            ).toLowerCase();
                            const tourStr = (shift.tour || "").toLowerCase();
                            const isHoliday =
                              shift.shift_type === "urlaub" ||
                              tourStr.includes("urlaub") ||
                              remark.includes("urlaub");
                            const isSick =
                              shift.shift_type === "krank" ||
                              tourStr.includes("krank") ||
                              remark.includes("krank");
                            const liters = parseFloat(shift.liters || 0);
                            const cost = parseFloat(shift.fuel_cost || 0);

                            return (
                              <div
                                key={shift.id || sIdx}
                                className="bg-slate-800/80 border border-slate-700/60 p-3 rounded-xl flex items-center justify-between text-xs"
                              >
                                <div>
                                  <span className="font-bold text-white block">
                                    {formatDate(shift.date)}
                                  </span>
                                  <span className="text-slate-400 text-[11px]">
                                    {isHoliday ? (
                                      <span className="text-amber-300 font-bold">
                                        Urlaub (
                                        {shift.approval_status || "Approved"})
                                      </span>
                                    ) : isSick ? (
                                      <span className="text-red-400 font-bold">
                                        Krankmeldung (
                                        {shift.approval_status || "Approved"})
                                      </span>
                                    ) : (
                                      <span>
                                        Tour:{" "}
                                        <strong className="text-slate-200">
                                          {shift.tour}
                                        </strong>{" "}
                                        (KFZ: {shift.kfz})
                                      </span>
                                    )}
                                  </span>
                                </div>
                                <div className="text-right flex items-center gap-3">
                                  <div>
                                    {!isHoliday && !isSick ? (
                                      <span className="font-semibold text-blue-300 block">
                                        {shift.drove_km
                                          ? `${shift.drove_km} km`
                                          : `${shift.abfahrt_km || 0} - ${shift.ankunft_km || 0} km`}
                                      </span>
                                    ) : (
                                      <span className="text-amber-400 font-semibold">
                                        Abwesend
                                      </span>
                                    )}
                                    {liters > 0 && (
                                      <span className="text-[10px] text-amber-300 block">
                                        {liters.toFixed(1)} L getankt
                                        {cost > 0
                                          ? ` (€${cost.toFixed(2)} • €${(cost / liters).toFixed(2)}/L)`
                                          : ""}
                                      </span>
                                    )}
                                  </div>
                                  {!isHoliday && !isSick && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleStartEdit(shift);
                                      }}
                                      className="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded-lg transition cursor-pointer"
                                      title="Schicht bearbeiten"
                                    >
                                      <Edit2 size={14} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-900 border-t border-slate-700 text-right">
              <button
                onClick={() => setSelectedPerson(null)}
                className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-sm font-medium transition cursor-pointer shadow-md"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Shift Modal */}
      {editingShift && (
        <div
          onClick={() => setEditingShift(null)}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-800 border border-slate-700 w-full max-w-xl rounded-2xl shadow-2xl p-6"
          >
            <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Edit2 size={18} className="text-blue-400" />
                Schicht bearbeiten
              </h3>
              <button
                type="button"
                onClick={() => setEditingShift(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Datum
                  </label>
                  <input
                    type="date"
                    value={editFormData.date}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, date: e.target.value })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Tour
                  </label>
                  <input
                    type="text"
                    value={editFormData.tour}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, tour: e.target.value })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    KFZ
                  </label>
                  <input
                    type="text"
                    value={editFormData.kfz}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, kfz: e.target.value })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Arbeitsbeginn
                  </label>
                  <input
                    type="time"
                    value={editFormData.shift_start}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        shift_start: e.target.value,
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Arbeitsende
                  </label>
                  <input
                    type="time"
                    value={editFormData.shift_end}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        shift_end: e.target.value,
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Abfahrt KM
                  </label>
                  <input
                    type="number"
                    value={editFormData.abfahrt_km}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        abfahrt_km: e.target.value,
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Ankunft KM
                  </label>
                  <input
                    type="number"
                    value={editFormData.ankunft_km}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        ankunft_km: e.target.value,
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-900/60 p-3 rounded-xl border border-slate-700/80">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Tanken KM-Stand
                  </label>
                  <input
                    type="number"
                    value={editFormData.tanken_km}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        tanken_km: e.target.value,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Kraftstoff (L)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.liters}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        liters: e.target.value,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Gesamtkosten (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.fuel_cost}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        fuel_cost: e.target.value,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Preis / Liter
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      editPricePerLiter > 0
                        ? `€ ${editPricePerLiter.toFixed(3)} / L`
                        : "—"
                    }
                    className="w-full bg-slate-950/60 border border-slate-700 rounded-xl px-3 py-2 text-sm text-emerald-400 font-bold cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Bemerkung
                </label>
                <textarea
                  value={editFormData.bemerkung}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      bemerkung: e.target.value,
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white resize-none"
                  rows="2"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setEditingShift(null)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-sm cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold cursor-pointer shadow-md"
                >
                  Änderungen speichern
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showFuelModal && (
        <FuelAnalyticsModal
          driverShifts={allUnifiedShifts}
          vehicles={vehicles}
          onClose={() => setShowFuelModal(false)}
        />
      )}
      {showAvgConsumptionModal && (
        <AvgConsumptionAnalyticsModal
          driverShifts={allUnifiedShifts}
          vehicles={vehicles}
          onClose={() => setShowAvgConsumptionModal(false)}
        />
      )}
      {showDrivenModal && (
        <DrivenAnalyticsModal
          driverShifts={allUnifiedShifts}
          vehicles={vehicles}
          onClose={() => setShowDrivenModal(false)}
        />
      )}
    </div>
  );
}
