import React, { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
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
  Palmtree,
  Stethoscope,
  Briefcase,
  FileText,
  Filter,
  LayoutDashboard,
  Activity,
} from "lucide-react";
import UserManagement from "./UserManagement";
import DrivenAnalyticsModal from "./DrivenAnalyticsModal";
import FuelAnalyticsModal from "./FuelAnalyticsModal";
import AvgConsumptionAnalyticsModal from "./AvgConsumptionAnalyticsModal";
import ShiftLogsPage from "./ShiftLogsPage";
import PendingLeaveKpiCard from "./PendingLeaveKpiCard.jsx";
import AttendanceTrendWidget from "./AttendanceTrendWidget";
import ShiftCalendarWidget from "./ShiftCalendarWidget.jsx";
import AdminDamageAlertsWidget, {
  DamageReportsView,
} from "./AdminDamageAlertsWidget";
import VehiclePerformanceView from "./VehiclePerformanceView.jsx";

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
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const groupUnifiedSubmissions = (shiftsArray = []) => {
  if (!shiftsArray || shiftsArray.length === 0) return [];

  const sorted = [...shiftsArray].sort((a, b) => {
    const nameA = (a.employee_name || a.driver_name || "").toLowerCase();
    const nameB = (b.employee_name || b.driver_name || "").toLowerCase();
    if (nameA !== nameB) return nameA.localeCompare(nameB);
    return new Date(a.date) - new Date(b.date);
  });

  const result = [];
  let i = 0;

  while (i < sorted.length) {
    const current = sorted[i];
    const currentEmp = current.employee_id || current.employee_name;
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
      const nextEmp = next.employee_id || next.employee_name;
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

      const sameEmp = currentEmp === nextEmp;
      const sameType = (isHoliday && nextHoliday) || (isSick && nextSick);
      const sameStatus = next.approval_status === current.approval_status;

      const currD = new Date(toCleanDate(group[group.length - 1].date));
      const nextD = new Date(toCleanDate(next.date));
      const diffDays = Math.round((nextD - currD) / (1000 * 60 * 60 * 24));

      if (sameEmp && sameType && sameStatus && diffDays === 1) {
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
        durationDays: group.length,
        displayDate: `${startDate} bis ${endDate} (${group.length} Tage)`,
      });
    } else {
      result.push({
        ...current,
        isGroup: false,
        durationDays: 1,
        displayDate: formatDate(current.date),
      });
    }
    i = j;
  }

  return result.reverse();
};

export default function AdminDashboard() {
  const [driverShifts, setDriverShifts] = useState([]);
  const [coDriverShifts, setCoDriverShifts] = useState([]);
  const [allUnifiedShifts, setAllUnifiedShifts] = useState([]);
  const [kpis, setKpis] = useState({
    totalKm: 0,
    totalFuel: 0,
    totalDriverShifts: 0,
    totalCoDriverShifts: 0,
    avgFuelConsumption: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [adminView, setAdminView] = useState("dashboard"); // "dashboard" | "users" | "damages" | "performance"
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

  const [editingShift, setEditingShift] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [showDrivenModal, setShowDrivenModal] = useState(false);
  const [reportedDamages, setReportedDamages] = useState([]);

  const currentYearMonthFuel = `${new Date().getFullYear()}-${String(
    new Date().getMonth() + 1,
  ).padStart(2, "0")}`;

  const currentMonthFuel = allUnifiedShifts
    .filter((s) => s.date && s.date.startsWith(currentYearMonthFuel))
    .reduce((acc, s) => acc + parseFloat(s.liters || 0), 0);

  // Real average €/Liter computed from all driver/co-driver entries where liters & cost were recorded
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
    (s) => s.date && s.date.startsWith(currentYearMonthFuel),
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
      const token = localStorage.getItem("token");
      const [response, damagesRes] = await Promise.all([
        axios.get("http://localhost:5001/api/admin/kpis", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios
          .get("http://localhost:5001/api/admin/vehicle-damages", {
            headers: { Authorization: `Bearer ${token}` },
          })
          .catch(() => null),
      ]);

      const data = response.data;
      const summary = data.companySummary || {};
      const allShifts = data.shifts || [];

      setAllUnifiedShifts(allShifts);

      if (damagesRes?.data?.damages) {
        setReportedDamages(damagesRes.data.damages);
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
      (shift) => shift.date && shift.date.startsWith(currentYearMonthFuel),
    )
    .reduce(
      (acc, s) => acc + (s.drove_km || s.ankunft_km - s.abfahrt_km || 0),
      0,
    );

  const handleDeleteShift = async (shift) => {
    if (!window.confirm("Möchtest du diesen Eintrag wirklich löschen?")) return;

    try {
      const token = localStorage.getItem("token");
      if (shift.isGroup && Array.isArray(shift.groupItems)) {
        for (const item of shift.groupItems) {
          await axios.delete(
            `http://localhost:5001/api/admin/shifts/${item.id}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            },
          );
        }
      } else {
        await axios.delete(
          `http://localhost:5001/api/admin/shifts/${shift.id}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
      }

      fetchAdminData();
      if (selectedPerson) setSelectedPerson(null);
    } catch (err) {
      alert(err.response?.data?.error || "Fehler beim Löschen des Eintrags.");
    }
  };

  const handleStartEdit = (shift) => {
    setEditingShift(shift);
    setEditFormData({
      date: shift.date ? shift.date.split("T")[0] : "",
      tour: shift.tour || "",
      kfz: shift.kfz || "",
      shift_start: shift.shift_start || "",
      shift_end: shift.shift_end || "",
      abfahrt_km: shift.abfahrt_km || "",
      ankunft_km: shift.ankunft_km || "",
      tanken_km: shift.tanken_km || "",
      liters: shift.liters || "",
      fuel_cost: shift.fuel_cost || "",
      bemerkung: shift.bemerkung || "",
      role_played: shift.role_played || "driver",
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("token");
      await axios.put(
        `http://localhost:5001/api/admin/shifts/${editingShift.id}`,
        editFormData,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      setEditingShift(null);
      fetchAdminData();
      if (selectedPerson) setSelectedPerson(null);
    } catch (err) {
      alert(err.response?.data?.error || "Failed to update shift log.");
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setUserError("");
    setUserSuccess("");

    try {
      const token = localStorage.getItem("token");
      await axios.post("http://localhost:5001/api/admin/users", newUserForm, {
        headers: { Authorization: `Bearer ${token}` },
      });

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

  const handleOpenPersonDetails = (name, role, shifts) => {
    setSelectedPerson({ name, role, shifts });
    setAdminModalTab("paperTable");
    setModalWeekOffset(0);
    setModalRoleFilter("all");
  };

  const currentMonthUnifiedSubmissions = useMemo(() => {
    const currentMonthShifts = allUnifiedShifts.filter((s) => {
      if (!s.date) return false;
      return String(s.date).startsWith(currentYearMonthFuel);
    });
    return groupUnifiedSubmissions(currentMonthShifts);
  }, [allUnifiedShifts, currentYearMonthFuel]);

  const currentMonthLabel = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const monthIndex = now.getMonth();
    const monthStr = now.toLocaleDateString("en-US", { month: "short" });
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return `${monthStr} 01-${lastDay} ${year}`;
  }, []);

  const currentMonthTotalShiftsCount = currentMonthUnifiedSubmissions.length;

  // Live €/Liter calculation inside the Admin Edit Shift modal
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
                  Einträge (Monat)
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {currentMonthTotalShiftsCount}
                </h3>
              </div>
              <div className="w-12 h-12 flex items-center justify-center bg-teal-500/10 text-teal-400 rounded-full border border-teal-500/20 shadow-inner group-hover:scale-105 transition">
                <Users size={22} />
              </div>
            </div>

            <PendingLeaveKpiCard />
          </div>

          <div className="mt-8">
            <AttendanceTrendWidget />
          </div>

          <div className="bg-slate-800 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex border-b border-slate-700 bg-slate-800/90 items-center justify-between px-6 py-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2.5">
                <div className="w-8 h-8 flex items-center justify-center bg-blue-500/10 text-blue-400 rounded-full border border-blue-500/20">
                  <Briefcase size={16} />
                </div>
                Mitarbeiter-Einträge & Schichtprotokolle ({currentMonthLabel})
              </h3>
              <span className="text-xs text-slate-400 bg-slate-900/60 px-3 py-1 rounded-full border border-slate-700">
                {currentMonthUnifiedSubmissions.length} Einträge (Aktueller
                Monat)
              </span>
            </div>

            <div className="overflow-y-auto max-h-[450px] pr-2 custom-scrollbar">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-900/90 text-xs text-slate-400 uppercase border-b border-slate-700">
                  <tr>
                    <th className="px-4 py-3">Datum / Zeitraum</th>
                    <th className="px-4 py-3">Mitarbeiter</th>
                    <th className="px-4 py-3">Typ / Tour</th>
                    <th className="px-4 py-3">Rolle</th>
                    <th className="px-4 py-3">KFZ</th>
                    <th className="px-4 py-3">Dauer / Details</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aktionen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60">
                  {currentMonthUnifiedSubmissions.length === 0 ? (
                    <tr>
                      <td
                        colSpan="8"
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Keine Schichten, Urlaube oder Krankmeldungen für den
                        aktuellen Monat ({currentMonthLabel}) gefunden.
                      </td>
                    </tr>
                  ) : (
                    currentMonthUnifiedSubmissions.map((shift, idx) => {
                      const remark = (shift.bemerkung || "").toLowerCase();
                      const tourStr = (shift.tour || "").toLowerCase();
                      const isHoliday =
                        shift.shift_type === "urlaub" ||
                        tourStr.includes("urlaub") ||
                        remark.includes("urlaub");
                      const isSick =
                        shift.shift_type === "krank" ||
                        tourStr.includes("krank") ||
                        remark.includes("krank");

                      const userName =
                        shift.employee_name ||
                        shift.driver_name ||
                        shift.codriver_name ||
                        `ID: ${shift.employee_id}`;
                      const drove =
                        shift.drove_km ||
                        shift.ankunft_km - shift.abfahrt_km ||
                        0;
                      const liters = parseFloat(shift.liters || 0);
                      const cost = parseFloat(shift.fuel_cost || 0);

                      return (
                        <tr
                          key={shift.id || idx}
                          className={`transition ${
                            isHoliday
                              ? "bg-amber-500/5 hover:bg-amber-500/10"
                              : isSick
                                ? "bg-red-500/5 hover:bg-red-500/10"
                                : "hover:bg-slate-700/30"
                          }`}
                        >
                          <td className="px-4 py-3 font-medium text-white">
                            {shift.isGroup ? (
                              <span className="font-bold text-amber-300">
                                {shift.displayDate}
                              </span>
                            ) : (
                              formatDate(shift.date)
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-blue-400">
                            <button
                              onClick={() => {
                                const filteredShifts = allUnifiedShifts.filter(
                                  (s) =>
                                    (s.employee_name || s.driver_name) ===
                                    userName,
                                );
                                handleOpenPersonDetails(
                                  userName,
                                  shift.role_played || "Employee",
                                  filteredShifts,
                                );
                              }}
                              className="text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer underline underline-offset-2"
                            >
                              {userName} <ChevronRight size={14} />
                            </button>
                          </td>
                          <td className="px-4 py-3 text-slate-200 font-medium">
                            {isHoliday ? (
                              <span className="px-2.5 py-1 bg-amber-500/20 text-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 w-max border border-amber-500/30 shadow-sm">
                                <Palmtree size={13} /> URLAUB
                              </span>
                            ) : isSick ? (
                              <span className="px-2.5 py-1 bg-red-500/20 text-red-300 rounded-lg text-xs font-bold flex items-center gap-1 w-max border border-red-500/30 shadow-sm">
                                <Stethoscope size={13} /> KRANKMELDUNG
                              </span>
                            ) : (
                              shift.tour
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-300 uppercase font-semibold">
                            {shift.role_played || "driver"}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {isHoliday || isSick ? "—" : shift.kfz}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-300">
                            {isHoliday || isSick ? (
                              <span className="font-semibold text-amber-200 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-700 shadow-sm">
                                {shift.durationDays || 1} Tag(e)
                              </span>
                            ) : (
                              <div>
                                <span>
                                  {shift.shift_start || "00:00"} -{" "}
                                  {shift.shift_end || "00:00"} (+{drove} km)
                                </span>
                                {liters > 0 && (
                                  <span className="block text-[11px] text-amber-300 font-semibold mt-0.5">
                                    ⛽ {liters.toFixed(1)} L
                                    {cost > 0
                                      ? ` • €${cost.toFixed(2)} (€${(cost / liters).toFixed(2)}/L)`
                                      : ""}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] shadow-sm ${
                                shift.approval_status === "approved"
                                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                  : shift.approval_status === "rejected"
                                    ? "bg-red-500/20 text-red-400 border border-red-500/30"
                                    : "bg-amber-500/20 text-amber-400 animate-pulse border border-amber-500/30"
                              }`}
                            >
                              {shift.approval_status || "Approved"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end space-x-2">
                              {!shift.isGroup && (
                                <button
                                  onClick={() => handleStartEdit(shift)}
                                  className="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded-xl transition cursor-pointer"
                                  title="Edit Record"
                                >
                                  <Edit2 size={16} />
                                </button>
                              )}
                              <button
                                onClick={() => handleDeleteShift(shift)}
                                className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-xl transition cursor-pointer"
                                title="Delete Record"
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

      {/* Edit Shift Modal (Includes Liter, Fuel Cost, & Live €/Liter) */}
      {editingShift && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-xl rounded-2xl shadow-2xl p-6">
            <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Edit2 size={18} className="text-blue-400" />
                Schicht bearbeiten
              </h3>
              <button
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

              <div className="grid grid-cols-3 gap-3 bg-slate-900/60 p-3 rounded-xl border border-slate-700/80">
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

      {/* Person Details Modal */}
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
                  <FileText size={15} /> Schichttabelle (Mo-Fr)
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
                          Arbeitswoche (Montag - Freitag)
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
                            <th className="px-3 py-3">gef. Km</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {(() => {
                            const shiftsList =
                              selectedPerson?.shifts ||
                              selectedPerson?.allShifts ||
                              [];

                            const now = new Date();
                            const currentDayOfWeek = now.getDay();
                            const distanceToMonday =
                              currentDayOfWeek === 0
                                ? -6
                                : 1 - currentDayOfWeek;
                            const monday = new Date(now);
                            monday.setDate(
                              monday.getDate() +
                                distanceToMonday +
                                modalWeekOffset * 7,
                            );
                            monday.setHours(0, 0, 0, 0);

                            const friday = new Date(monday);
                            friday.setDate(friday.getDate() + 4);
                            friday.setHours(23, 59, 59, 999);

                            const filteredWeekShifts = shiftsList.filter(
                              (s) => {
                                if (!s.date) return false;
                                const d = new Date(s.date);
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
                                    colSpan="10"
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
                                  <td className="px-3 py-3 font-extrabold text-emerald-400">
                                    {drove ? `${drove} km` : "—"}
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
                    shifts={
                      selectedPerson?.shifts || selectedPerson?.allShifts || []
                    }
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {(() => {
                    const shiftsList =
                      selectedPerson?.shifts || selectedPerson?.allShifts || [];
                    const weeklyMap = {};

                    shiftsList.forEach((s) => {
                      if (!s.date) return;
                      const d = new Date(s.date);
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
                                <div className="text-right">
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

      {showFuelModal && (
        <FuelAnalyticsModal
          driverShifts={allUnifiedShifts}
          onClose={() => setShowFuelModal(false)}
        />
      )}
      {showAvgConsumptionModal && (
        <AvgConsumptionAnalyticsModal
          driverShifts={allUnifiedShifts}
          onClose={() => setShowAvgConsumptionModal(false)}
        />
      )}
      {showDrivenModal && (
        <DrivenAnalyticsModal
          driverShifts={allUnifiedShifts}
          onClose={() => setShowDrivenModal(false)}
        />
      )}
    </div>
  );
}
