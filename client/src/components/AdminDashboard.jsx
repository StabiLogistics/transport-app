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
  Calendar,
  Clock,
  MapPin,
  Trash2,
  Edit2,
  UserPlus,
  List,
  Palmtree,
  Stethoscope,
  Briefcase,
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
import stabiLogo from "../assets/stabi_logistics_logo.jpg";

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
  const [adminView, setAdminView] = useState("dashboard"); // "dashboard" | "users" | "damages"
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
  const [adminModalTab, setAdminModalTab] = useState("calendar");

  const [editingShift, setEditingShift] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [showDrivenModal, setShowDrivenModal] = useState(false);
  const [showVehiclePerformanceModal, setShowVehiclePerformanceModal] =
    useState(false);
  const [reportedDamages, setReportedDamages] = useState([]);

  const currentYearMonthFuel = `${new Date().getFullYear()}-${String(
    new Date().getMonth() + 1,
  ).padStart(2, "0")}`;

  const currentMonthFuel = allUnifiedShifts
    .filter((s) => s.date && s.date.startsWith(currentYearMonthFuel))
    .reduce((acc, s) => acc + parseFloat(s.liters || 0), 0);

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
  };

  const groupedSubmissions = useMemo(
    () => groupUnifiedSubmissions(allUnifiedShifts),
    [allUnifiedShifts],
  );

  const currentMonthTotalShiftsCount = allUnifiedShifts.filter(
    (s) => s.date && s.date.startsWith(currentYearMonthFuel),
  ).length;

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
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-blue-600 rounded-xl text-white shadow-md">
              <Shield size={26} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-wide">
                Admin
              </h2>
              <p className="text-slate-400 text-xs">
                Vollständige Verwaltungsrechte zum Bearbeiten und Löschen.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setAdminView("dashboard")}
            className={`px-4 py-2 rounded-xl font-bold text-xs cursor-pointer transition border ${
              adminView === "dashboard"
                ? "bg-blue-600 text-white border-blue-500 shadow-lg"
                : "bg-slate-900/80 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white"
            }`}
          >
            Command Center
          </button>

          <button
            onClick={() => setAdminView("users")}
            className={`px-4 py-2 rounded-xl font-bold text-xs cursor-pointer transition border ${
              adminView === "users"
                ? "bg-blue-600 text-white border-blue-500 shadow-lg"
                : "bg-slate-900/80 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white"
            }`}
          >
            Benutzer verwalten
          </button>

          <AdminDamageAlertsWidget
            activeView={adminView}
            onViewChange={setAdminView}
          />

          <button
            onClick={() => setAdminView("performance")}
            className={`px-4 py-2 rounded-xl font-bold text-xs cursor-pointer transition border ${
              adminView === "performance"
                ? "bg-blue-600 text-white border-blue-500 shadow-lg"
                : "bg-slate-900/80 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white"
            }`}
          >
            Fahrzeug-Performance 🚚
          </button>

          <button
            onClick={() => setShowUserModal(true)}
            className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer shadow-lg border border-blue-400/40"
          >
            <UserPlus size={14} />
            <span>Benutzer hinzufügen</span>
          </button>

          <button
            onClick={fetchAdminData}
            disabled={loading}
            className="flex items-center justify-center space-x-1.5 bg-slate-700 hover:bg-slate-600 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer border border-slate-600"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>{loading ? "..." : "Aktualisieren"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/40 text-red-400 rounded-lg text-sm">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              onClick={() => setShowDrivenModal(true)}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg flex items-center justify-between cursor-pointer hover:border-blue-500/50 hover:bg-slate-700/20 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-blue-400 transition">
                  Gesamte Fahrstrecke (Monat) 📊
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {Number(currentMonthKm).toLocaleString()}{" "}
                  <span className="text-sm font-normal text-slate-400">km</span>
                </h3>
              </div>
              <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl border border-blue-500/20">
                <Gauge size={24} />
              </div>
            </div>

            <div
              onClick={() => setShowFuelModal(true)}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg flex items-center justify-between cursor-pointer hover:border-amber-500/50 hover:bg-slate-700/20 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-amber-400 transition">
                  Total Fuel (Month) ⛽
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {currentMonthFuel.toFixed(1)}{" "}
                  <span className="text-sm font-normal text-slate-400">L</span>
                </h3>
              </div>
              <div className="p-3 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
                <Fuel size={24} />
              </div>
            </div>

            <div
              onClick={() => setShowAvgConsumptionModal(true)}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg flex items-center justify-between cursor-pointer hover:border-emerald-500/50 hover:bg-slate-700/20 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-emerald-400 transition">
                  Avg Consumption 📈
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {monthlyAvgConsumptionRate}{" "}
                  <span className="text-sm font-normal text-slate-400">
                    L/100km
                  </span>
                </h3>
              </div>
              <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
                <TrendingUp size={24} />
              </div>
            </div>

            <div
              onClick={() => setAdminSubView("shiftLogsPage")}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg flex items-center justify-between cursor-pointer hover:border-teal-500/50 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-teal-400 transition">
                  Total Submissions (Month) 📋
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {currentMonthTotalShiftsCount}
                </h3>
              </div>
              <div className="p-3 bg-teal-500/10 text-teal-400 rounded-xl border border-teal-500/20">
                <Users size={24} />
              </div>
            </div>
            <PendingLeaveKpiCard />
          </div>

          <div className="mt-8">
            <AttendanceTrendWidget />
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-xl shadow-xl overflow-hidden">
            <div className="flex border-b border-slate-700 bg-slate-800/80 items-center justify-between px-6 py-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Briefcase size={18} className="text-blue-400" />
                Mitarbeiter-Einträge & Schichtprotokolle (Unified Submissions)
              </h3>
              <span className="text-xs text-slate-400">
                {groupedSubmissions.length} Display Groups
              </span>
            </div>

            <div className="overflow-y-auto max-h-[450px] pr-2 custom-scrollbar">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-900/80 text-xs text-slate-400 uppercase border-b border-slate-700">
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
                  {groupedSubmissions.length === 0 ? (
                    <tr>
                      <td
                        colSpan="8"
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Bisher wurden keine Schichten, Urlaube oder
                        Krankmeldungen erfasst.
                      </td>
                    </tr>
                  ) : (
                    groupedSubmissions.map((shift, idx) => {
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
                              <span className="px-2.5 py-1 bg-amber-500/20 text-amber-300 rounded text-xs font-bold flex items-center gap-1 w-max border border-amber-500/30">
                                <Palmtree size={13} /> URLAUB
                              </span>
                            ) : isSick ? (
                              <span className="px-2.5 py-1 bg-red-500/20 text-red-300 rounded text-xs font-bold flex items-center gap-1 w-max border border-red-500/30">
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
                              <span className="font-semibold text-amber-200 bg-slate-900 px-2 py-0.5 rounded border border-slate-700">
                                {shift.durationDays || 1} Tag(e)
                              </span>
                            ) : (
                              `${shift.shift_start || "00:00"} - ${
                                shift.shift_end || "00:00"
                              } (+${drove} km)`
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                                shift.approval_status === "approved"
                                  ? "bg-emerald-500/20 text-emerald-400"
                                  : shift.approval_status === "rejected"
                                    ? "bg-red-500/20 text-red-400"
                                    : "bg-amber-500/20 text-amber-400 animate-pulse"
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
                                  className="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded-lg transition cursor-pointer"
                                  title="Edit Record"
                                >
                                  <Edit2 size={16} />
                                </button>
                              )}
                              <button
                                onClick={() => handleDeleteShift(shift)}
                                className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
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
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/40 text-red-400 rounded-lg text-xs">
                {userError}
              </div>
            )}
            {userSuccess && (
              <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 rounded-lg text-xs">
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
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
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
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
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
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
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
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="employee">Employee</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Benutzer erstellen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingShift && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl p-6">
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
                    className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white"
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
                    className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white"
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
                    className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white"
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
                    className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white"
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
                    className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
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
                    className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white"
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
                    className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white"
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
                    className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white"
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
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white resize-none"
                  rows="2"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setEditingShift(null)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded text-sm cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm font-semibold cursor-pointer"
                >
                  Änderungen speichern
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedPerson && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-blue-600 rounded-xl text-white">
                  <Truck size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">
                    {selectedPerson.name}
                  </h3>
                  <p className="text-slate-400 text-xs">
                    Rolle: {selectedPerson.role}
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
            <div className="p-4 bg-slate-900/60 border-b border-slate-700 flex gap-2 text-xs">
              <button
                onClick={() => setAdminModalTab("calendar")}
                className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 ${
                  adminModalTab === "calendar"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                <Calendar size={15} /> Visueller Kalender
              </button>
              <button
                onClick={() => setAdminModalTab("list")}
                className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 ${
                  adminModalTab === "list"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                <List size={15} /> Listenansicht
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {adminModalTab === "calendar" ? (
                <div className="bg-slate-900 p-4 rounded-xl border border-slate-700/60">
                  <ShiftCalendarWidget
                    shifts={
                      selectedPerson?.shifts || selectedPerson?.allShifts || []
                    }
                  />
                </div>
              ) : (
                (selectedPerson.shifts || selectedPerson.allShifts || []).map(
                  (shift, i) => (
                    <div
                      key={shift.id || i}
                      className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex justify-between items-center text-slate-200"
                    >
                      <div>
                        <span className="font-bold text-white">
                          {formatDate(shift.date)}
                        </span>{" "}
                        — Tour: {shift.tour} ({shift.kfz})
                      </div>
                    </div>
                  ),
                )
              )}
            </div>
            <div className="p-4 bg-slate-900 border-t border-slate-700 text-right">
              <button
                onClick={() => setSelectedPerson(null)}
                className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm font-medium transition cursor-pointer"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}

      {showFuelModal && (
        <FuelAnalyticsModal
          driverShifts={driverShifts}
          onClose={() => setShowFuelModal(false)}
        />
      )}
      {showAvgConsumptionModal && (
        <AvgConsumptionAnalyticsModal
          driverShifts={driverShifts}
          onClose={() => setShowAvgConsumptionModal(false)}
        />
      )}
      {showDrivenModal && (
        <DrivenAnalyticsModal
          driverShifts={driverShifts}
          onClose={() => setShowDrivenModal(false)}
        />
      )}
    </div>
  );
}
