import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  Users,
  Search,
  KeyRound,
  UserPlus,
  RefreshCw,
  X,
  Shield,
  Truck,
  UserCheck,
} from "lucide-react";

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Create User Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "fahrer",
  });
  const [createMsg, setCreateMsg] = useState({ error: "", success: "" });

  // Reset Password Modal State
  const [resetTargetUser, setResetTargetUser] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetMsg, setResetMsg] = useState({ error: "", success: "" });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get("http://localhost:5001/api/admin/users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(res.data.users || []);
    } catch (err) {
      console.error("Error fetching users:", err);
      setError(err.response?.data?.error || "Failed to load user registry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Handle Create User
  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateMsg({ error: "", success: "" });

    try {
      const token = localStorage.getItem("token");
      await axios.post("http://localhost:5001/api/admin/users", newUserForm, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setCreateMsg({
        error: "",
        success: `User "${newUserForm.name}" created successfully!`,
      });
      setNewUserForm({ name: "", email: "", password: "", role: "fahrer" });
      fetchUsers();

      setTimeout(() => {
        setShowCreateModal(false);
        setCreateMsg({ error: "", success: "" });
      }, 1500);
    } catch (err) {
      setCreateMsg({
        error: err.response?.data?.error || "Failed to create user.",
        success: "",
      });
    }
  };

  // Handle Reset Password
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetMsg({ error: "", success: "" });

    try {
      const token = localStorage.getItem("token");
      await axios.put(
        `http://localhost:5001/api/admin/users/${resetTargetUser.id}/reset-password`,
        { newPassword },
        { headers: { Authorization: `Bearer ${token}` } },
      );

      setResetMsg({
        error: "",
        success: `Password for ${resetTargetUser.name} reset successfully!`,
      });
      setTimeout(() => {
        setResetTargetUser(null);
        setNewPassword("");
        setResetMsg({ error: "", success: "" });
      }, 1500);
    } catch (err) {
      setResetMsg({
        error: err.response?.data?.error || "Failed to reset password.",
        success: "",
      });
    }
  };

  // Filter users by name, email, or role
  const filteredUsers = users.filter((u) => {
    const query = searchQuery.toLowerCase();
    return (
      u.name?.toLowerCase().includes(query) ||
      u.email?.toLowerCase().includes(query) ||
      u.role?.toLowerCase().includes(query)
    );
  });

  // Badge helper for role colors
  const getRoleBadge = (role) => {
    switch (role) {
      case "admin":
        return (
          <span className="px-2.5 py-1 bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded-lg text-xs font-semibold flex items-center gap-1 w-max">
            <Shield size={12} /> Admin
          </span>
        );
      case "fahrer":
        return (
          <span className="px-2.5 py-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-lg text-xs font-semibold flex items-center gap-1 w-max">
            <Truck size={12} /> Fahrer
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 bg-teal-500/10 text-teal-400 border border-teal-500/20 rounded-lg text-xs font-semibold flex items-center gap-1 w-max">
            <UserCheck size={12} /> {role}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-xl">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-blue-600 rounded-lg text-white">
            <Users size={28} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Benutzerverwaltung</h2>
            <p className="text-slate-400 text-sm">
              Mitarbeiter suchen, neue Fahrer registrieren und Zugangsdaten
              zurücksetzen.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer"
          >
            <UserPlus size={16} />
            <span>Neuen Benutzer hinzufügen</span>
          </button>

          <button
            onClick={fetchUsers}
            disabled={loading}
            className="flex items-center justify-center space-x-2 bg-slate-700 hover:bg-slate-600 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            <span>Aktualisieren</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/40 text-red-400 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Search Bar & Table Container */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl shadow-xl overflow-hidden">
        {/* Search Input Header */}
        <div className="p-4 bg-slate-800/80 border-b border-slate-700 flex items-center gap-3">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Search driver by name, email, or role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          <span className="text-xs text-slate-400 font-medium">
            {filteredUsers.length} von {users.length} Benutzern werden angezeigt
          </span>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-900/80 text-xs text-slate-400 uppercase border-b border-slate-700">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Rolle</th>
                <th className="px-4 py-3 text-right">Aktionen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/60">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan="5"
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Keine passenden Benutzer gefunden. "{searchQuery}".
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    className="hover:bg-slate-700/30 transition"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      #{user.id}
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">
                      {user.name}
                    </td>
                    <td className="px-4 py-3 text-slate-400">{user.email}</td>
                    <td className="px-4 py-3">{getRoleBadge(user.role)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setResetTargetUser(user)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-medium transition cursor-pointer"
                      >
                        <KeyRound size={14} />
                        <span>Passwort zurücksetzen</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE USER MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6">
            <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <UserPlus size={18} className="text-blue-400" />
                Neuen Benutzer registrieren
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {createMsg.error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/40 text-red-400 rounded-lg text-xs">
                {createMsg.error}
              </div>
            )}
            {createMsg.success && (
              <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 rounded-lg text-xs">
                {createMsg.success}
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
                  placeholder="driver@company.de"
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
                  <option value="fahrer">Fahrer</option>
                  <option value="coDriver">Beifahrer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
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

      {/* RESET PASSWORD MODAL */}
      {resetTargetUser && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6">
            <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <KeyRound size={18} className="text-amber-400" />
                Passwort zurücksetzen für {resetTargetUser.name}
              </h3>
              <button
                onClick={() => setResetTargetUser(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {resetMsg.error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/40 text-red-400 rounded-lg text-xs">
                {resetMsg.error}
              </div>
            )}
            {resetMsg.success && (
              <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 rounded-lg text-xs">
                {resetMsg.success}
              </div>
            )}

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Neues temporäres Passwort
                </label>
                <input
                  type="text"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setResetTargetUser(null)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Passwort zurücksetzen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
