import React, { useState } from "react";
import { Truck, Lock, Mail, Eye, EyeOff, LogIn } from "lucide-react";
import stabiLogo from "../assets/stabi_logistics_logo.jpg";
import { loginUser } from "../api/authApi";

export default function Login({ onLoginSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await loginUser({ email, password });

      if (data?.success) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        onLoginSuccess(data.user);
      } else {
        setError(
          data?.error || "Failed to login. Please check your credentials.",
        );
      }
    } catch (err) {
      setError(
        err.response?.data?.error ||
          err.response?.data?.message ||
          "Failed to login. Please check your credentials.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col lg:flex-row overflow-hidden">
      {/* Left Split-Screen Highway & Fleet Panel */}
      <div className="relative lg:w-3/5 min-h-[240px] lg:min-h-screen flex flex-col justify-between p-8 lg:p-12 overflow-hidden bg-slate-900">
        <div
          className="absolute inset-0 bg-cover bg-center scale-105"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=1600&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-blue-950/75 to-slate-900/85" />

        {/* Top Company Logo & Name */}
        <div className="relative z-10 flex items-center gap-4">
          <div className="p-1 bg-gradient-to-tr from-blue-900 via-blue-600 to-slate-500 rounded-2xl shadow-xl">
            <div className="bg-slate-950 p-2.5 rounded-xl flex items-center justify-center">
              <img
                src={stabiLogo}
                alt="STABI Logistics Logo"
                className="h-12 w-auto object-contain"
              />
            </div>
          </div>
          <div>
            <span className="text-xs uppercase tracking-widest font-extrabold text-blue-400 block">
              STABI Logistics
            </span>
            <span className="text-sm text-slate-300 font-medium">
              Fleet & Operations Portal
            </span>
          </div>
        </div>

        {/* Center Hero Headline */}
        <div className="relative z-10 max-w-xl space-y-4 my-auto pt-6 lg:pt-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-xs font-semibold">
            <Truck size={14} />
            <span>Digitale Flotten-, Schicht- & Tourensteuerung</span>
          </div>
          <h2 className="text-3xl lg:text-5xl font-black tracking-tight text-white leading-tight">
            Zuverlässig auf jeder Strecke.
          </h2>
          <p className="text-sm lg:text-base text-slate-300 leading-relaxed">
            Zentrales Portal für Fahrer, Beifahrer und Disposition —
            Schichterfassung, Fahrzeug-Checks, Tankprotokolle und
            Urlaubsverwaltung in Echtzeit.
          </p>
        </div>

        <div className="relative z-10 hidden lg:flex items-center justify-between text-xs text-slate-400 border-t border-slate-800/80 pt-4">
          <span>© {new Date().getFullYear()} STABI Logistics</span>
          <span>Fleet & Operations Management</span>
        </div>
      </div>

      {/* Right Split-Screen Login Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 bg-slate-900">
        <div className="max-w-md w-full bg-slate-800/90 backdrop-blur-xl rounded-2xl shadow-2xl p-8 border border-slate-700 space-y-6">
          {/* STABI Logistics Logo Header */}
          <div className="text-center space-y-3">
            <div className="inline-flex p-1.5 bg-gradient-to-tr from-blue-900 via-blue-700 to-slate-600 rounded-2xl shadow-[0_0_25px_rgba(30,58,138,0.45)]">
              <div className="bg-slate-950 px-4 py-3 rounded-xl flex items-center justify-center">
                <img
                  src={stabiLogo}
                  alt="STABI Logistics Logo"
                  className="h-14 w-auto object-contain"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-center gap-2">
                <span className="text-xs uppercase tracking-widest font-extrabold bg-gradient-to-r from-blue-400 to-slate-300 bg-clip-text text-transparent">
                  STABI Logistics
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping" />
              </div>
              <h1 className="text-2xl font-bold text-white mt-0.5">
                Willkommen zurück
              </h1>
              <p className="text-slate-400 text-xs mt-1">
                Melde dich mit deinen Zugangsdaten an
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/50 text-red-400 text-sm rounded-lg text-center">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-3 top-3 text-slate-400"
                  size={20}
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="absolute left-3 top-3 text-slate-400"
                  size={20}
                />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-10 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-lg transition duration-200 shadow-md disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              <LogIn size={18} />
              <span>{loading ? "Signing in..." : "Sign In"}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
