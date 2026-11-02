import React, { useState } from "react";
import Login from "./components/Login";
import UnifiedEmployeeDashboard from "./components/UnifiedEmployeeDashboard";
import AdminDashboard from "./components/AdminDashboard";
import { LogOut, User, Shield, Truck } from "lucide-react";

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

  // If not logged in, show Login Screen
  if (!user) {
    return <Login onLoginSuccess={(userData) => setUser(userData)} />;
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col">
      {/* Top Navigation Bar */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-4 flex justify-between items-center shadow-md">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-blue-600 rounded-lg text-white">
            <Truck size={24} />
          </div>
          <div>
            <h1 className="font-bold text-lg">Transport Manager Portal</h1>
            <p className="text-xs text-slate-400 uppercase tracking-wider">
              Role:{" "}
              <span className="text-blue-400 font-semibold">{user.role}</span>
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
            className="flex items-center space-x-1 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 px-3 py-1.5 rounded-lg text-sm transition"
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content Area Using the Unified Employee Dashboard */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
        {(user.role === "fahrer" ||
          user.role === "driver" ||
          user.role === "coDriver" ||
          user.role === "beifahrer" ||
          user.role === "codriver") && <UnifiedEmployeeDashboard user={user} />}
        {user.role === "admin" && <AdminDashboard />}
      </main>
    </div>
  );
}
