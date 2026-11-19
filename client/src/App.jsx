import React, { useState } from "react";
import "./App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import axios from "axios";
import Login from "./components/Login";
import UnifiedEmployeeDashboard from "./components/UnifiedEmployeeDashboard";
import AdminDashboard from "./components/AdminDashboard";
import NotFound from "./components/NotFound";
import { LogOut, User } from "lucide-react";
import stabiLogo from "./assets/stabi_logistics_logo.jpg";

// Setup global Axios response interceptor for token expiration auto-logout
let isRedirectingToLogin = false;

axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || "";
    const msg = (
      error.response?.data?.error ||
      error.response?.data?.message ||
      ""
    ).toLowerCase();

    const isExpiredToken403 =
      status === 403 &&
      !requestUrl.includes("/api/admin/") &&
      (msg.includes("token") ||
        msg.includes("expired") ||
        msg.includes("invalid") ||
        msg.includes("jwt") ||
        msg === "");

    if ((status === 401 || isExpiredToken403) && !isRedirectingToLogin) {
      isRedirectingToLogin = true;
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  },
);

export default function App() {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  };

  return (
    <BrowserRouter>
      <Routes>
        {/* Login Route */}
        <Route
          path="/login"
          element={
            !user ? (
              <Login onLoginSuccess={(userData) => setUser(userData)} />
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
              <div className="min-h-screen bg-slate-900 text-white flex flex-col">
                <header className="bg-slate-800 border-b border-slate-700 px-6 py-4 flex justify-between items-center shadow-md">
                  {/* Logo & Brand Container matched to Logo Navy & Slate Palette */}
                  <div className="flex items-center space-x-4 bg-slate-900/90 border border-blue-900/50 rounded-2xl p-3 px-4 shadow-[0_0_20px_rgba(30,58,138,0.25)] backdrop-blur-md">
                    <div className="relative p-1 bg-gradient-to-tr from-blue-900 via-blue-700 to-slate-600 rounded-2xl shadow-lg logo-glow-pulse group cursor-pointer">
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
                        {user.role === "admin"
                          ? "Command Center"
                          : "Operations Portal"}
                      </h1>
                      <p className="text-[11px] text-slate-400 font-medium">
                        {user.role === "admin"
                          ? "Zentrale Flotten- & Verwaltungssteuerung"
                          : `Eingeloggt als ${user?.name || "Mitarbeiter"}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-4">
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

                <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
                  {user.role === "admin" ? (
                    <AdminDashboard />
                  ) : (
                    <UnifiedEmployeeDashboard user={user} />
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
