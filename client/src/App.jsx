import React, { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import axios from "axios";
import Login from "./components/Login";
import UnifiedEmployeeDashboard from "./components/UnifiedEmployeeDashboard";
import AdminDashboard from "./components/AdminDashboard";
import NotFound from "./components/NotFound";
import { LogOut, User, Truck } from "lucide-react";

// Setup global Axios response interceptor for token expiration auto-logout
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      alert("Your session has expired. You have been logged out.");
      window.location.href = "/";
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
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-blue-600 rounded-lg text-white">
                      <Truck size={24} />
                    </div>
                    <div>
                      <h1 className="font-bold text-lg">
                        Transport Manager Portal
                      </h1>
                      <p className="text-xs text-slate-400">
                        {user.role === "admin"
                          ? "Administrator Portal"
                          : "Employee Portal"}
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
