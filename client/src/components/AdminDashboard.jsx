import React, { useState, useEffect, useCallback } from "react";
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
} from "lucide-react";
import UserManagement from "./UserManagement";
import DrivenAnalyticsModal from "./DrivenAnalyticsModal";
import FuelAnalyticsModal from "./FuelAnalyticsModal";
import AvgConsumptionAnalyticsModal from "./AvgConsumptionAnalyticsModal";
import ShiftLogsPage from "./ShiftLogsPage";
import PendingLeaveKpiCard from "./PendingLeaveKpiCard.jsx";
import AttendanceTrendWidget from "./AttendanceTrendWidget";
import ShiftCalendarWidget from "./ShiftCalendarWidget.jsx";
import AdminDamageAlertsWidget from "./AdminDamageAlertsWidget";

// Format ISO string to DD.MM.YYYY
const formatDate = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

export default function AdminDashboard() {
  const [driverShifts, setDriverShifts] = useState([]);
  const [coDriverShifts, setCoDriverShifts] = useState([]);
  const [kpis, setKpis] = useState({
    totalKm: 0,
    totalFuel: 0,
    totalDriverShifts: 0,
    totalCoDriverShifts: 0,
    avgFuelConsumption: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("driverShifts");
  const [adminView, setAdminView] = useState("dashboard"); // 'dashboard' | 'users'
  const [showFuelModal, setShowFuelModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "fahrer",
  });
  const [userError, setUserError] = useState("");
  const [userSuccess, setUserSuccess] = useState("");
  const [showAvgConsumptionModal, setShowAvgConsumptionModal] = useState(false);
  const [showShiftLogsModal, setShowShiftLogsModal] = useState(false);
  const [adminSubView, setAdminSubView] = useState("dashboard");

  //Person Details Modal state
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [adminModalTab, setAdminModalTab] = useState("calendar");

  // Edit Shift Modal state
  const [editingShift, setEditingShift] = useState(null);
  const [editFormData, setEditFormData] = useState({});

  // Calculate current month's fuel liters
  const currentYearMonthFuel = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  const currentMonthFuel = driverShifts
    .filter((s) => s.date && s.date.startsWith(currentYearMonthFuel))
    .reduce((acc, s) => acc + parseFloat(s.liters || 0), 0);

  // 1. Current Year-Month string
  const currentYearMonthAvg = `${new Date().getFullYear()}-${String(
    new Date().getMonth() + 1,
  ).padStart(2, "0")}`;

  // 2. Filter driver shifts for current month
  const currentMonthShiftsAvg = driverShifts.filter(
    (s) => s.date && s.date.startsWith(currentYearMonthAvg),
  );

  // 3. Current Month Total Distance (km)
  const currentMonthKmAvg = currentMonthShiftsAvg.reduce(
    (acc, s) => acc + (s.drove_km || s.ankunft_km - s.abfahrt_km || 0),
    0,
  );

  // 4. Current Month Total Fuel (liters)
  const currentMonthAvgFuel = currentMonthShiftsAvg.reduce(
    (acc, s) => acc + parseFloat(s.liters || 0),
    0,
  );

  // 5. Current Month Average Efficiency Rate (L/100km)
  const monthlyAvgConsumptionRate =
    currentMonthKmAvg > 0
      ? ((currentMonthAvgFuel / currentMonthKmAvg) * 100).toFixed(1)
      : "0.0";

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("token");
      const response = await axios.get("http://localhost:5001/api/admin/kpis", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = response.data;
      const summary = data.companySummary || {};
      const driverData = data.driverShifts || [];
      const coDriverData = data.coDriverShifts || [];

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

  // Inside AdminDashboard component state:
  const [showDrivenModal, setShowDrivenModal] = useState(false);

  // Calculate Current Month's KM dynamically from driverShifts
  const currentYearMonth = `${new Date().getFullYear()}-${String(
    new Date().getMonth() + 1,
  ).padStart(2, "0")}`;

  const currentMonthKm = driverShifts
    .filter((shift) => shift.date && shift.date.startsWith(currentYearMonth))
    .reduce(
      (acc, s) => acc + (s.drove_km || s.ankunft_km - s.abfahrt_km || 0),
      0,
    );

  // DELETE handler
  const handleDeleteShift = async (id, type) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this shift record? This action cannot be undone.",
      )
    )
      return;

    try {
      const token = localStorage.getItem("token");
      const url = `http://localhost:5001/api/admin/${
        type === "driver" ? "driver-shifts" : "codriver-shifts"
      }/${id}`;

      await axios.delete(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      fetchAdminData();
      if (selectedPerson) setSelectedPerson(null);
    } catch (err) {
      alert(err.response?.data?.error || "Failed to delete shift record.");
    }
  };

  // EDIT open handler
  const handleStartEdit = (shift, type) => {
    setEditingShift({ shift, type });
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
    });
  };

  // EDIT Submit handler
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("token");
      const { id } = editingShift.shift;
      const { type } = editingShift;

      const url = `http://localhost:5001/api/admin/${
        type === "driver" ? "driver-shifts" : "codriver-shifts"
      }/${id}`;

      await axios.put(url, editFormData, {
        headers: { Authorization: `Bearer ${token}` },
      });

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
      setNewUserForm({ name: "", email: "", password: "", role: "fahrer" });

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

  // Month key for current month
  const currentYearMonthShift = `${new Date().getFullYear()}-${String(
    new Date().getMonth() + 1,
  ).padStart(2, "0")}`;

  // Current month driver and co-driver counts
  const currentMonthDriverShiftsCount = driverShifts.filter(
    (s) => s.date && s.date.startsWith(currentYearMonthShift),
  ).length;

  const currentMonthCoDriverShiftsCount = coDriverShifts.filter(
    (s) => s.date && s.date.startsWith(currentYearMonthShift),
  ).length;

  const currentMonthTotalShiftsCount =
    currentMonthDriverShiftsCount + currentMonthCoDriverShiftsCount;

  // In your view rendering logic:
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
      {/* Top Header & View Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-xl">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-blue-600 rounded-lg text-white">
            <Shield size={28} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">
              Admin Command Center
            </h2>
            <p className="text-slate-400 text-sm">
              Vollständige Verwaltungsrechte zum Bearbeiten und Löschen.
            </p>
          </div>
          <AdminDamageAlertsWidget />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* View Toggles */}
          <div className="flex gap-2 bg-slate-900/60 p-1 rounded-lg border border-slate-700">
            <button
              onClick={() => setAdminView("dashboard")}
              className={`px-3 py-1.5 rounded-md font-medium text-xs cursor-pointer transition ${
                adminView === "dashboard"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Command Center
            </button>
            <button
              onClick={() => setAdminView("users")}
              className={`px-3 py-1.5 rounded-md font-medium text-xs cursor-pointer transition ${
                adminView === "users"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Benutzer verwalten
            </button>
          </div>

          <button
            onClick={() => setShowUserModal(true)}
            className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer"
          >
            <UserPlus size={14} />
            <span>Benutzer hinzufügen</span>
          </button>

          <button
            onClick={fetchAdminData}
            disabled={loading}
            className="flex items-center justify-center space-x-2 bg-slate-700 hover:bg-slate-600 text-white px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>{loading ? "Loading..." : "Aktualisieren"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/40 text-red-400 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Render Component Based on Selected View */}
      {adminView === "users" ? (
        <UserManagement />
      ) : (
        <>
          {/* KPI Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Clickable Total Driven Card */}
            <div
              onClick={() => setShowDrivenModal(true)}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg flex items-center justify-between cursor-pointer hover:border-blue-500/50 hover:bg-slate-700/20 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-blue-400 transition">
                  Gesamte Fahrstrecke (diesen Monat) 📊
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {Number(currentMonthKm).toLocaleString()}{" "}
                  <span className="text-sm font-normal text-slate-400">km</span>
                </h3>
                <span className="text-[10px] text-blue-400 underline underline-offset-2 mt-1 block">
                  Klicken, um alle Monate und benutzerdefinierte Zeiträume
                  anzuzeigen
                </span>
              </div>
              <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl border border-blue-500/20">
                <Gauge size={24} />
              </div>
            </div>
            {/* Clickable Total Fuel KPI Card */}
            <div
              onClick={() => setShowFuelModal(true)}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg flex items-center justify-between cursor-pointer hover:border-amber-500/50 hover:bg-slate-700/20 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-amber-400 transition">
                  Total Fuel (This Month) ⛽
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {currentMonthFuel.toFixed(1)}{" "}
                  <span className="text-sm font-normal text-slate-400">L</span>
                </h3>
                <span className="text-[10px] text-amber-400 underline underline-offset-2 mt-1 block">
                  Click for monthly diagrams & vehicle/driver breakdown
                </span>
              </div>
              <div className="p-3 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
                <Fuel size={24} />
              </div>
            </div>
            {/* Clickable Avg Consumption KPI Card */}
            <div
              onClick={() => setShowAvgConsumptionModal(true)}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg flex items-center justify-between cursor-pointer hover:border-emerald-500/50 hover:bg-slate-700/20 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-emerald-400 transition">
                  Avg Consumption (This Month) 📈
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {monthlyAvgConsumptionRate}{" "}
                  <span className="text-sm font-normal text-slate-400">
                    L/100km
                  </span>
                </h3>
                <span className="text-[10px] text-emerald-400 underline underline-offset-2 mt-1 block">
                  Click for efficiency diagrams & vehicle/driver breakdown
                </span>
              </div>
              <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
                <TrendingUp size={24} />
              </div>
            </div>

            {/* Clickable Total Shift Logs KPI Card */}
            <div
              onClick={() => setAdminSubView("shiftLogsPage")}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg flex items-center justify-between cursor-pointer hover:border-teal-500/50 transition group"
            >
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider group-hover:text-teal-400 transition">
                  Total Shift Logs (This Month) 📋
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-1">
                  {currentMonthTotalShiftsCount}{" "}
                  <span className="text-xs font-normal text-slate-400">
                    ({currentMonthDriverShiftsCount} Driver /{" "}
                    {currentMonthCoDriverShiftsCount} Co-Driver)
                  </span>
                </h3>
                <span className="text-[10px] text-teal-400 underline underline-offset-2 mt-1 block">
                  Click to inspect user attendance, holidays & sick leaves
                </span>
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

          {/* Tabs & Table Section */}
          <div className="bg-slate-800 border border-slate-700 rounded-xl shadow-xl overflow-hidden">
            <div className="flex border-b border-slate-700 bg-slate-800/80">
              <button
                onClick={() => setActiveTab("driverShifts")}
                className={`flex items-center space-x-2 px-6 py-4 font-semibold text-sm border-b-2 transition cursor-pointer ${
                  activeTab === "driverShifts"
                    ? "border-blue-500 text-blue-400 bg-slate-900/40"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Truck size={18} />
                <span>Fahrer-Schichtprotokolle ({kpis.totalDriverShifts})</span>
              </button>

              <button
                onClick={() => setActiveTab("coDriverShifts")}
                className={`flex items-center space-x-2 px-6 py-4 font-semibold text-sm border-b-2 transition cursor-pointer ${
                  activeTab === "coDriverShifts"
                    ? "border-teal-500 text-teal-400 bg-slate-900/40"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Users size={18} />
                <span>
                  Beifahrer-Schichtprotokolle ({kpis.totalCoDriverShifts})
                </span>
              </button>
            </div>

            {/* Helper Function to Group Multi-day Leaves in Tables */}
            {(() => {
              const processShiftsForTable = (shifts, isCoDriver = false) => {
                if (!shifts || shifts.length === 0) return [];

                // 1. Filter out REJECTED requests completely
                const validShifts = shifts.filter(
                  (s) => (s.approval_status || "").toLowerCase() !== "rejected",
                );

                // 2. Map shifts with a normalized user key & YYYY-MM-DD date string
                const normalized = validShifts.map((s) => {
                  const userName = isCoDriver
                    ? s.codriver_name ||
                      s.users?.name ||
                      `Co-Driver ID: ${s.codriver_id}`
                    : s.driver_name ||
                      s.users?.name ||
                      `Driver ID: ${s.driver_id}`;

                  const dateStr =
                    s.date instanceof Date
                      ? s.date.toISOString().split("T")[0]
                      : String(s.date).split("T")[0];

                  const remark = (s.bemerkung || "").toLowerCase();
                  const isHoliday =
                    s.shift_type === "urlaub" ||
                    s.tour === "Urlaub" ||
                    remark.includes("urlaub");
                  const isSick =
                    s.shift_type === "krank" ||
                    s.tour === "Krankmeldung" ||
                    remark.includes("krank");

                  return { ...s, userName, dateStr, isHoliday, isSick };
                });

                // 3. Sort by User Name first, then Date ASCENDING
                normalized.sort((a, b) => {
                  if (a.userName !== b.userName)
                    return a.userName.localeCompare(b.userName);
                  return a.dateStr.localeCompare(b.dateStr);
                });

                const result = [];
                let i = 0;

                while (i < normalized.length) {
                  const current = normalized[i];

                  // Standard work shifts remain individual rows
                  if (!current.isHoliday && !current.isSick) {
                    result.push({ ...current, isGroup: false });
                    i++;
                    continue;
                  }

                  // Collect ALL contiguous leave days for this user
                  const leaveGroup = [current];
                  let j = i + 1;

                  while (j < normalized.length) {
                    const next = normalized[j];

                    const sameUser = current.userName === next.userName;
                    const sameType =
                      (current.isHoliday && next.isHoliday) ||
                      (current.isSick && next.isSick);

                    // Check date difference
                    const prevDate = new Date(
                      `${leaveGroup[leaveGroup.length - 1].dateStr}T00:00:00Z`,
                    );
                    const nextDate = new Date(`${next.dateStr}T00:00:00Z`);
                    const diffDays = Math.round(
                      (nextDate - prevDate) / (1000 * 60 * 60 * 24),
                    );

                    if (
                      sameUser &&
                      sameType &&
                      (diffDays === 1 || diffDays === 0)
                    ) {
                      // Skip exact duplicate dates if present in DB
                      if (diffDays === 1) leaveGroup.push(next);
                      j++;
                    } else {
                      break;
                    }
                  }

                  if (leaveGroup.length > 1) {
                    const startDate = leaveGroup[0].dateStr;
                    const endDate = leaveGroup[leaveGroup.length - 1].dateStr;

                    result.push({
                      ...current,
                      isGroup: true,
                      totalDays: leaveGroup.length,
                      dateDisplay: `${formatDate(startDate)} bis ${formatDate(endDate)} (${leaveGroup.length} Tage)`,
                      groupItems: leaveGroup,
                    });
                  } else {
                    result.push({ ...current, isGroup: false });
                  }

                  // CRITICAL: Jump index to next unprocessed item
                  i = j;
                }

                // Newest ranges first
                return result.reverse();
              };

              const processedDriverShifts = processShiftsForTable(
                driverShifts,
                false,
              );
              const processedCoDriverShifts = processShiftsForTable(
                coDriverShifts,
                true,
              );

              return (
                <>
                  {/* Driver Shift Table */}
                  {activeTab === "driverShifts" && (
                    <div className="overflow-y-auto max-h-[420px] pr-2 custom-scrollbar">
                      <table className="w-full text-left text-sm text-slate-300">
                        <thead className="bg-slate-900/80 text-xs text-slate-400 uppercase border-b border-slate-700">
                          <tr>
                            <th className="px-4 py-3">Datum / Zeitraum</th>
                            <th className="px-4 py-3">Fahrer</th>
                            <th className="px-4 py-3">Tour</th>
                            <th className="px-4 py-3">KFZ</th>
                            <th className="px-4 py-3">Zeiten</th>
                            <th className="px-4 py-3">Gefahrene Kilometer</th>
                            <th className="px-4 py-3">Kraftstoff</th>
                            <th className="px-4 py-3">Bemerkung</th>
                            <th className="px-4 py-3 text-right">Aktionen</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-700/60">
                          {processedDriverShifts.length === 0 ? (
                            <tr>
                              <td
                                colSpan="9"
                                className="px-4 py-8 text-center text-slate-500"
                              >
                                Bisher wurden keine Fahrer-Schichtprotokolle
                                erfasst.
                              </td>
                            </tr>
                          ) : (
                            processedDriverShifts.map((shift, idx) => {
                              const isLeave = shift.isHoliday || shift.isSick;
                              const drove =
                                shift.drove_km ||
                                shift.ankunft_km - shift.abfahrt_km ||
                                0;

                              return (
                                <tr
                                  key={shift.id || idx}
                                  className={`transition ${
                                    shift.isHoliday
                                      ? "bg-amber-500/5 hover:bg-amber-500/10"
                                      : shift.isSick
                                        ? "bg-red-500/5 hover:bg-red-500/10"
                                        : "hover:bg-slate-700/30"
                                  }`}
                                >
                                  <td className="px-4 py-3 font-medium text-white">
                                    {shift.isGroup ? (
                                      <span className="font-bold text-amber-400">
                                        {shift.dateDisplay}
                                      </span>
                                    ) : (
                                      formatDate(shift.date)
                                    )}
                                  </td>
                                  <td className="px-4 py-3 font-semibold text-blue-400">
                                    <button
                                      onClick={() => {
                                        const filteredShifts =
                                          driverShifts.filter(
                                            (s) =>
                                              (s.driver_name ||
                                                s.users?.name ||
                                                s.driver_id) === shift.userName,
                                          );
                                        handleOpenPersonDetails(
                                          shift.userName,
                                          "Driver",
                                          filteredShifts,
                                        );
                                      }}
                                      className="text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer underline underline-offset-2"
                                    >
                                      {shift.userName}{" "}
                                      <ChevronRight size={14} />
                                    </button>
                                  </td>
                                  <td className="px-4 py-3 text-slate-200 font-medium">
                                    {shift.isHoliday ? (
                                      <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded text-xs font-bold">
                                        URLAUB
                                      </span>
                                    ) : shift.isSick ? (
                                      <span className="px-2 py-0.5 bg-red-500/20 text-red-400 rounded text-xs font-bold">
                                        KRANKMELDUNG
                                      </span>
                                    ) : (
                                      shift.tour
                                    )}
                                  </td>
                                  <td className="px-4 py-3">
                                    {isLeave ? "—" : shift.kfz}
                                  </td>
                                  <td className="px-4 py-3 text-xs text-slate-400">
                                    {isLeave
                                      ? "—"
                                      : `${shift.shift_start || "00:00"} - ${shift.shift_end || "00:00"}`}
                                  </td>
                                  <td className="px-4 py-3 font-bold text-emerald-400">
                                    {isLeave ? "—" : `+${drove} km`}
                                  </td>
                                  <td className="px-4 py-3 text-amber-400 font-medium">
                                    {isLeave ? "—" : `${shift.liters || 0} L`}
                                  </td>
                                  <td className="px-4 py-3 text-xs text-slate-400 max-w-xs truncate">
                                    {shift.bemerkung || "-"}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <div className="flex items-center justify-end space-x-2">
                                      <button
                                        onClick={() =>
                                          handleStartEdit(shift, "driver")
                                        }
                                        className="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded-lg transition"
                                        title="Edit Record"
                                      >
                                        <Edit2 size={16} />
                                      </button>
                                      <button
                                        onClick={() => {
                                          if (shift.isGroup) {
                                            shift.groupItems.forEach((item) =>
                                              handleDeleteShift(
                                                item.id,
                                                "driver",
                                              ),
                                            );
                                          } else {
                                            handleDeleteShift(
                                              shift.id,
                                              "driver",
                                            );
                                          }
                                        }}
                                        className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-lg transition"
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
                  )}

                  {/* Co-Driver Shift Table */}
                  {activeTab === "coDriverShifts" && (
                    <div className="overflow-y-auto max-h-[420px] pr-2 custom-scrollbar">
                      <table className="w-full text-left text-sm text-slate-300">
                        <thead className="bg-slate-900/80 text-xs text-slate-400 uppercase border-b border-slate-700">
                          <tr>
                            <th className="px-4 py-3">Datum / Zeitraum</th>
                            <th className="px-4 py-3">Beifahrer</th>
                            <th className="px-4 py-3">Tour</th>
                            <th className="px-4 py-3">KFZ</th>
                            <th className="px-4 py-3">Zeiten</th>
                            <th className="px-4 py-3">Bemerkung</th>
                            <th className="px-4 py-3 text-right">Aktionen</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-700/60">
                          {processedCoDriverShifts.length === 0 ? (
                            <tr>
                              <td
                                colSpan="7"
                                className="px-4 py-8 text-center text-slate-500"
                              >
                                Bisher wurden keine Beifahrer-Schichtprotokolle
                                erfasst.
                              </td>
                            </tr>
                          ) : (
                            processedCoDriverShifts.map((shift, idx) => {
                              const isLeave = shift.isHoliday || shift.isSick;

                              return (
                                <tr
                                  key={shift.id || idx}
                                  className={`transition ${
                                    shift.isHoliday
                                      ? "bg-amber-500/5 hover:bg-amber-500/10"
                                      : shift.isSick
                                        ? "bg-red-500/5 hover:bg-red-500/10"
                                        : "hover:bg-slate-700/30"
                                  }`}
                                >
                                  <td className="px-4 py-3 font-medium text-white">
                                    {shift.isGroup ? (
                                      <span className="font-bold text-amber-400">
                                        {shift.dateDisplay}
                                      </span>
                                    ) : (
                                      formatDate(shift.date)
                                    )}
                                  </td>
                                  <td className="px-4 py-3 font-semibold text-teal-400">
                                    <button
                                      onClick={() => {
                                        const filteredShifts =
                                          coDriverShifts.filter(
                                            (s) =>
                                              (s.codriver_name ||
                                                s.users?.name ||
                                                s.codriver_id) ===
                                              shift.userName,
                                          );
                                        handleOpenPersonDetails(
                                          shift.userName,
                                          "Co-Driver",
                                          filteredShifts,
                                        );
                                      }}
                                      className="text-teal-400 hover:text-teal-300 font-semibold flex items-center gap-1 cursor-pointer underline underline-offset-2"
                                    >
                                      {shift.userName}{" "}
                                      <ChevronRight size={14} />
                                    </button>
                                  </td>
                                  <td className="px-4 py-3 text-slate-200 font-medium">
                                    {shift.isHoliday ? (
                                      <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded text-xs font-bold">
                                        URLAUB
                                      </span>
                                    ) : shift.isSick ? (
                                      <span className="px-2 py-0.5 bg-red-500/20 text-red-400 rounded text-xs font-bold">
                                        KRANKMELDUNG
                                      </span>
                                    ) : (
                                      shift.tour
                                    )}
                                  </td>
                                  <td className="px-4 py-3">
                                    {isLeave ? "—" : shift.kfz}
                                  </td>
                                  <td className="px-4 py-3 text-xs text-slate-400">
                                    {isLeave
                                      ? "—"
                                      : `${shift.shift_start || "00:00"} - ${shift.shift_end || "00:00"}`}
                                  </td>
                                  <td className="px-4 py-3 text-xs text-slate-400 max-w-xs truncate">
                                    {shift.bemerkung || "-"}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <div className="flex items-center justify-end space-x-2">
                                      <button
                                        onClick={() =>
                                          handleStartEdit(shift, "codriver")
                                        }
                                        className="p-1.5 text-teal-400 hover:bg-teal-500/10 rounded-lg transition"
                                        title="Edit Record"
                                      >
                                        <Edit2 size={16} />
                                      </button>
                                      <button
                                        onClick={() => {
                                          if (shift.isGroup) {
                                            shift.groupItems.forEach((item) =>
                                              handleDeleteShift(
                                                item.id,
                                                "codriver",
                                              ),
                                            );
                                          } else {
                                            handleDeleteShift(
                                              shift.id,
                                              "codriver",
                                            );
                                          }
                                        }}
                                        className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-lg transition"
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
                  )}
                </>
              );
            })()}
          </div>
        </>
      )}

      {/* ADMIN USER DETAIL & HISTORY MODAL */}
      {selectedPerson && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* MODAL HEADER */}
            <div className="p-6 bg-slate-900 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div
                  className={`p-3 rounded-xl text-white ${
                    selectedPerson.role === "Driver" ||
                    selectedPerson.role === "Fahrer"
                      ? "bg-blue-600"
                      : "bg-teal-600"
                  }`}
                >
                  {selectedPerson.role === "Driver" ||
                  selectedPerson.role === "Fahrer" ? (
                    <Truck size={24} />
                  ) : (
                    <Users size={24} />
                  )}
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">
                    {selectedPerson.name}
                  </h3>
                  <p className="text-slate-400 text-xs">
                    Rolle:{" "}
                    <span className="text-white font-medium">
                      {selectedPerson.role}
                    </span>{" "}
                    | Einträge gesamt:{" "}
                    <span className="text-white font-medium">
                      {
                        (
                          selectedPerson.shifts ||
                          selectedPerson.allShifts ||
                          []
                        ).length
                      }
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

            {/* VIEW SWITCHER TABS (Kalender / Liste) */}
            <div className="p-4 bg-slate-900/60 border-b border-slate-700 flex items-center justify-start gap-2 text-xs">
              <button
                type="button"
                onClick={() => setAdminModalTab("calendar")}
                className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
                  adminModalTab === "calendar"
                    ? "bg-blue-600 text-white shadow-md"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
                }`}
              >
                <Calendar size={15} /> Visueller Kalender
              </button>
              <button
                type="button"
                onClick={() => setAdminModalTab("list")}
                className={`px-4 py-2 rounded-xl font-semibold flex items-center gap-2 transition cursor-pointer ${
                  adminModalTab === "list"
                    ? "bg-blue-600 text-white shadow-md"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
                }`}
              >
                <List size={15} /> Listenansicht
              </button>
            </div>

            {/* MODAL BODY */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {adminModalTab === "calendar" ? (
                /* TAB 1: VISUELLER KALENDER (Interactive Calendar Widget) */
                <div className="bg-slate-900 p-4 rounded-xl border border-slate-700/60">
                  <h4 className="text-xs font-bold text-slate-400 mb-2 uppercase tracking-wider">
                    Anwesenheitsübersicht (Klick auf ein Datum für Details)
                  </h4>
                  <ShiftCalendarWidget
                    shifts={
                      selectedPerson?.shifts || selectedPerson?.allShifts || []
                    }
                  />
                </div>
              ) : /* TAB 2: LISTENANSICHT (Grouped History List) */
              (selectedPerson.shifts || selectedPerson.allShifts || [])
                  .length === 0 ? (
                <p className="text-slate-500 text-center py-8 text-xs">
                  Keine Einträge für diesen Nutzer gefunden.
                </p>
              ) : (
                (selectedPerson.shifts || selectedPerson.allShifts || []).map(
                  (shift, i) => {
                    const remark = (shift.bemerkung || "").toLowerCase();
                    const isHoliday =
                      shift.shift_type === "urlaub" ||
                      shift.tour === "Urlaub" ||
                      remark.includes("urlaub");
                    const isSick =
                      shift.shift_type === "krank" ||
                      shift.tour === "Krankmeldung" ||
                      remark.includes("krank");

                    const drove =
                      shift.drove_km ||
                      shift.ankunft_km - shift.abfahrt_km ||
                      0;

                    return (
                      <div
                        key={shift.id || i}
                        className={`border rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
                          isHoliday
                            ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                            : isSick
                              ? "bg-red-500/10 border-red-500/30 text-red-300"
                              : "bg-slate-900 border-slate-700 text-slate-200"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2.5 py-0.5 bg-slate-800 text-slate-300 rounded text-xs font-semibold flex items-center gap-1 border border-slate-700">
                              <Calendar size={12} className="text-slate-400" />{" "}
                              {formatDate ? formatDate(shift.date) : shift.date}
                            </span>

                            {!isHoliday && !isSick && (
                              <span className="px-2.5 py-0.5 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded text-xs font-semibold flex items-center gap-1">
                                <MapPin size={12} /> {shift.tour}
                              </span>
                            )}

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

                            {shift.approval_status && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                  shift.approval_status === "approved"
                                    ? "bg-emerald-500/20 text-emerald-400"
                                    : shift.approval_status === "rejected"
                                      ? "bg-red-500/20 text-red-400"
                                      : "bg-yellow-500/20 text-yellow-400"
                                }`}
                              >
                                {shift.approval_status}
                              </span>
                            )}
                          </div>

                          {!isHoliday && !isSick && (
                            <p className="text-xs text-slate-400 flex items-center gap-1 pt-1">
                              <Clock size={12} /> Schicht: {shift.shift_start} -{" "}
                              {shift.shift_end} (KFZ: {shift.kfz})
                            </p>
                          )}

                          {shift.bemerkung && (
                            <p className="text-xs text-slate-300 pt-1 italic">
                              Bemerkung: "{shift.bemerkung}"
                            </p>
                          )}
                        </div>

                        {!isHoliday &&
                          !isSick &&
                          (selectedPerson.role === "Driver" ||
                            selectedPerson.role === "Fahrer") && (
                            <div className="flex items-center gap-4 bg-slate-800/80 px-4 py-2 rounded-lg border border-slate-700 text-sm">
                              <div>
                                <span className="text-slate-400 text-xs block">
                                  Strecke:
                                </span>
                                <span className="font-bold text-emerald-400">
                                  +{drove} km
                                </span>
                              </div>
                              <div className="border-l border-slate-700 pl-4">
                                <span className="text-slate-400 text-xs block">
                                  Kraftstoff:
                                </span>
                                <span className="font-bold text-amber-400">
                                  {shift.liters || 0} L
                                </span>
                              </div>
                            </div>
                          )}
                      </div>
                    );
                  },
                )
              )}
            </div>

            {/* MODAL FOOTER */}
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

      {/* FUEL ANALYTICS MODAL */}
      {showFuelModal && (
        <FuelAnalyticsModal
          driverShifts={driverShifts}
          onClose={() => setShowFuelModal(false)}
        />
      )}

      {/* AVG CONSUMPTION ANALYTICS MODAL */}
      {showAvgConsumptionModal && (
        <AvgConsumptionAnalyticsModal
          driverShifts={driverShifts}
          onClose={() => setShowAvgConsumptionModal(false)}
        />
      )}

      {/* EDIT SHIFT MODAL */}
      {editingShift && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl p-6">
            <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Edit2 size={18} className="text-blue-400" />
                Bearbeiten
                {editingShift.type === "driver" ? "Driver" : "Co-Driver"}
                Schicht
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

              {editingShift.type === "driver" && (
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
              )}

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
      {/* DRIVEN ANALYTICS MODAL */}
      {showDrivenModal && (
        <DrivenAnalyticsModal
          driverShifts={driverShifts}
          onClose={() => setShowDrivenModal(false)}
        />
      )}

      {/* CREATE USER MODAL */}
      {showUserModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6">
            <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Users size={18} className="text-blue-400" />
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
                  placeholder="e.g. Max Mustermann"
                  value={newUserForm.name}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, name: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  E-Mail-Adresse
                </label>
                <input
                  type="email"
                  placeholder="driver@company.de"
                  value={newUserForm.email}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, email: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Passwort
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={newUserForm.password}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, password: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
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
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="fahrer">Fahrer</option>
                  <option value="coDriver">Beifahrer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded text-sm cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm font-semibold cursor-pointer"
                >
                  Benutzer erstellen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
