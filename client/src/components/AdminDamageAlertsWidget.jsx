import React, { useState, useEffect } from "react";
import axios from "axios";
import { ExternalLink, CheckCircle2, ShieldAlert } from "lucide-react";

export default function AdminDamageAlertsWidget() {
  const [damages, setDamages] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDamages = async () => {
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get("http://localhost:5001/api/admin/damages", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.data.success) {
        setDamages(res.data.damages);
      }
    } catch (err) {
      console.error("Error loading damage alerts:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDamages();
    // Poll for new alerts every 30 seconds
    const interval = setInterval(fetchDamages, 30000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 text-xs text-slate-400">
        Loading damage reports...
      </div>
    );
  }

  if (damages.length === 0) {
    return (
      <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-5 text-xs text-slate-400 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="text-emerald-400" size={18} />
          <span>No active vehicle damage reports. All fleet units clear.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-red-950/30 border border-red-500/40 rounded-2xl p-5 text-white space-y-4 shadow-xl">
      <div className="flex items-center justify-between border-b border-red-500/20 pb-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="text-red-400 animate-pulse" size={20} />
          <h3 className="font-bold text-sm text-red-200">
            Active Vehicle Damage Alerts ({damages.length})
          </h3>
        </div>
        <span className="text-[10px] bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded-full font-bold">
          Action Required
        </span>
      </div>

      <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
        {damages.map((item) => (
          <div
            key={item.id}
            className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3 text-xs space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200">
                {item.driver_name}
              </span>
              <span className="bg-red-500/10 text-red-400 font-mono font-bold px-2 py-0.5 rounded border border-red-500/20 text-[11px]">
                {item.kfz}
              </span>
            </div>

            <p className="text-slate-300 italic bg-slate-950/60 p-2 rounded-lg border border-slate-800">
              "
              {item.damage_notes ||
                "Damage flagged during pre-shift inspection."}
              "
            </p>

            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span>
                Datum: {new Date(item.date).toLocaleDateString("de-DE")}
              </span>

              {item.damage_photo_url && (
                <a
                  href={item.damage_photo_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-blue-400 hover:text-blue-300 font-semibold transition"
                >
                  <ExternalLink size={12} /> Foto Ansehen
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
