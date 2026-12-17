import React, { useState, useEffect, useCallback } from "react";
import "./App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { LogOut, User, ShieldAlert } from "lucide-react";
import stabiLogo from "./assets/stabi_logistics_logo.jpg";

import Login from "./pages/Login";
import UnifiedEmployeeDashboard from "./pages/UnifiedEmployeeDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import NotFound from "./pages/NotFound";

const isTabletApp = import.meta.env.VITE_APP_MODE === "tablet";

export default function App() {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    if (!savedUser) return null;
    try {
      const parsed = JSON.parse(savedUser);
      if (isTabletApp && parsed?.role === "admin") {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [tabletAdminBlocked, setTabletAdminBlocked] = useState(false);

  const handleLogout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  }, []);

  useEffect(() => {
    if (isTabletApp && user?.role === "admin") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setUser(null);
      setTabletAdminBlocked(true);
    }
  }, [user]);

  const handleLoginSuccess = (userData) => {
    if (isTabletApp && userData?.role === "admin") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setUser(null);
      setTabletAdminBlocked(true);
      return;
    }
    setTabletAdminBlocked(false);
    setUser(userData);
  };

  return (
    <BrowserRouter>
      <Routes>
        {/* Login Route */}
        <Route
          path="/login"
          element={
            !user ? (
              <div className="min-h-screen bg-slate-900 flex flex-col justify-center">
                {tabletAdminBlocked && (
                  <div className="max-w-md mx-auto mt-6 px-4 w-full">
                    <div className="bg-red-950/90 border-2 border-red-500 text-red-100 rounded-2xl p-4 flex items-start gap-3 shadow-xl">
                      <ShieldAlert
                        size={22}
                        className="text-red-400 shrink-0 mt-0.5"
                      />
                      <div className="text-xs sm:text-sm">
                        <p className="font-extrabold text-red-300">
                          Admin-Zugriff auf Fahrzeug-Tablet gesperrt
                        </p>
                        <p className="mt-1 text-red-200">
                          Der Admin-Bereich ist auf diesem Tablet deaktiviert.
                          Bitte melden Sie sich mit einem Mitarbeiter-Konto
                          (Fahrer / Beifahrer) an.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                <Login onLoginSuccess={handleLoginSuccess} />
              </div>
            ) : (
              <Navigate to="/" replace />
            )
          }
        />

        {/* Main Dashboard Route */}
        <Route
          path="/"
          element={
            !user ? (
              <Navigate to="/login" replace />
            ) : (
              <div className="min-h-screen bg-slate-900 text-white flex flex-col pt-[env(safe-area-inset-top)]">
                <header className="bg-slate-800 border-b border-slate-700 px-4 sm:px-6 py-4 flex flex-wrap justify-between items-center gap-3 shadow-md">
                  <div className="flex items-center space-x-4 bg-slate-900/90 border border-blue-900/50 rounded-2xl p-3 px-4 shadow-[0_0_20px_rgba(30,58,138,0.25)] backdrop-blur-md">
                    <div className="relative p-1 bg-gradient-to-tr from-blue-900 via-blue-700 to-slate-600 rounded-2xl shadow-lg animate-logo-glow group cursor-pointer">
                      <div className="bg-slate-950 p-2 rounded-xl flex items-center justify-center">
                        <img
                          src={stabiLogo}
                          alt="STABI Logistics Logo"
                          className="h-10 w-auto object-contain transition-transform duration-700 group-hover:scale-110 group-hover:rotate-3"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs uppercase tracking-widest font-extrabold bg-gradient-to-r from-blue-400 to-slate-300 bg-clip-text text-transparent">
                          STABI Logistics
                        </span>
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping" />
                      </div>
                      <h1 className="text-lg font-black tracking-tight text-white flex items-center gap-1.5">
                        {!isTabletApp && user.role === "admin"
                          ? "Command Center"
                          : "Operations Portal"}
                      </h1>
                      <p className="text-[11px] text-slate-400 font-medium">
                        {!isTabletApp && user.role === "admin"
                          ? "Zentrale Flotten- & Verwaltungssteuerung"
                          : `Eingeloggt als ${user?.name || "Mitarbeiter"}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 sm:space-x-4">
                    <div className="flex items-center space-x-2 bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-700">
                      <User size={16} className="text-slate-400" />
                      <span className="text-sm font-medium">{user.name}</span>
                    </div>
                    <button
                      onClick={handleLogout}
                      className="flex items-center space-x-1 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 px-3 py-1.5 rounded-lg text-sm transition cursor-pointer"
                    >
                      <LogOut size={16} />
                      <span>Logout</span>
                    </button>
                  </div>
                </header>

                <main className="flex-1 p-4 sm:p-6 max-w-7xl mx-auto w-full">
                  {!isTabletApp && user.role === "admin" ? (
                    <AdminDashboard onLogout={handleLogout} />
                  ) : (
                    <UnifiedEmployeeDashboard
                      user={user}
                      onLogout={handleLogout}
                    />
                  )}
                </main>
              </div>
            )
          }
        />

        {/* 404 Not Found Route */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
