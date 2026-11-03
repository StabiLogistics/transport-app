import React, { useState, useEffect } from "react";
import axios from "axios";
import {
  ShieldAlert,
  X,
  Camera,
  Truck,
  Calendar,
  CheckCircle2,
} from "lucide-react";

export function DamageReportsView() {
  const [damages, setDamages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState(null);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);

  const fetchDamages = async () => {
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(
        "http://localhost:5001/api/admin/vehicle-damages",
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (res.data.success) {
        setDamages(res.data.damages || []);
      }
    } catch (err) {
      console.error("Error loading damage reports:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDamages();
  }, []);

  if (loading) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-8 text-center text-slate-400">
        Lade Schadensmeldungen...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-xl flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-red-600/20 text-red-400 border border-red-500/30 rounded-lg">
            <ShieldAlert size={28} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">
              Fahrzeugschäden & Inspektionen
            </h2>
            <p className="text-slate-400 text-sm">
              Übersicht aller gemeldeten Fahrzeugschäden und Mängelberichte von
              Fahrern.
            </p>
          </div>
        </div>
        <span className="text-xs bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg text-slate-300 font-bold">
          {damages.length} Meldungen gesamt
        </span>
      </div>

      {damages.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-12 text-center text-slate-400 space-y-2">
          <CheckCircle2 size={40} className="mx-auto text-emerald-500/60" />
          <p className="text-base font-semibold text-white">
            Keine Schadensmeldungen
          </p>
          <p className="text-xs text-slate-500">
            Es wurden keine aktiven Fahrzeugschäden im System erfasst.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {damages.map((item) => (
            <div
              key={item.id}
              className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-4 shadow-xl hover:border-red-500/40 transition"
            >
              <div className="flex items-center justify-between border-b border-slate-700 pb-3">
                <span className="font-bold text-white flex items-center gap-2 text-base">
                  <Truck size={18} className="text-red-400" /> KFZ: {item.kfz}
                </span>
                <span className="bg-red-500/20 text-red-300 border border-red-500/30 px-2.5 py-1 rounded-full text-xs font-bold">
                  {item.driver_name || "Mitarbeiter"}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <p className="text-slate-300 bg-slate-900/80 p-3 rounded-lg border border-slate-700/60 leading-relaxed">
                  <strong>Schadensbeschreibung:</strong> <br />"
                  {item.damage_notes || "Keine zusätzlichen Details angegeben."}
                  "
                </p>

                <div className="flex items-center justify-between pt-2 text-slate-400">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Calendar size={14} className="text-slate-400" />
                    Datum: {new Date(item.date).toLocaleDateString("de-DE")}
                  </span>

                  {item.damage_photo_url ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPhotoUrl(item.damage_photo_url);
                        setIsPhotoModalOpen(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-semibold transition cursor-pointer shadow"
                    >
                      <Camera size={14} /> Foto ansehen
                    </button>
                  ) : (
                    <span className="text-slate-500 italic">
                      Kein Foto angehängt
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Image Preview Modal */}
      {isPhotoModalOpen && selectedPhotoUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-3xl w-full space-y-4 shadow-2xl relative text-white">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-sm font-bold flex items-center gap-2">
                <Camera size={16} className="text-blue-400" /> Schadensfoto
                Vorschau
              </h4>
              <button
                onClick={() => setIsPhotoModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex justify-center bg-black/60 rounded-xl p-3 max-h-[75vh] overflow-hidden border border-slate-800">
              <img
                src={selectedPhotoUrl}
                alt="Vehicle damage inspection"
                className="max-h-[70vh] w-auto object-contain rounded-lg shadow-lg"
              />
            </div>

            <div className="text-right">
              <button
                onClick={() => setIsPhotoModalOpen(false)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminDamageAlertsWidget({ activeView, onViewChange }) {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const checkUnread = async () => {
      try {
        const token = localStorage.getItem("token");
        const res = await axios.get(
          "http://localhost:5001/api/admin/vehicle-damages",
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        if (res.data.success) {
          const list = res.data.damages || [];
          const dismissed = JSON.parse(
            localStorage.getItem("dismissed_damages") || "[]",
          );
          const activeUnread = list.filter(
            (item) => !dismissed.includes(item.id),
          );
          setUnreadCount(activeUnread.length);
        }
      } catch (err) {
        console.error("Error checking damages:", err);
      }
    };
    checkUnread();
  }, [activeView]);

  const handleClick = () => {
    // Mark as read/dismissed when clicked
    axios
      .get("http://localhost:5001/api/admin/vehicle-damages", {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      })
      .then((res) => {
        if (res.data.success) {
          const allIds = (res.data.damages || []).map((d) => d.id);
          localStorage.setItem("dismissed_damages", JSON.stringify(allIds));
          setUnreadCount(0);
        }
      })
      .catch(() => {});

    onViewChange("damages");
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`px-3 py-1.5 rounded-md font-medium text-xs cursor-pointer transition flex items-center gap-1.5 ${
        activeView === "damages"
          ? "bg-blue-600 text-white"
          : "text-slate-400 hover:text-white"
      }`}
    >
      <ShieldAlert
        size={14}
        className={unreadCount > 0 ? "text-red-400 animate-pulse" : ""}
      />
      <span>Schadensmeldungen</span>
      {unreadCount > 0 && (
        <span className="px-1.5 py-0.2 bg-red-600 text-white text-[10px] font-extrabold rounded-full shadow">
          {unreadCount}
        </span>
      )}
    </button>
  );
}
