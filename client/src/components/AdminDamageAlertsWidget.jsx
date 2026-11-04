import React, { useState, useEffect, useMemo } from "react";
import axios from "axios";
import {
  AlertTriangle,
  ShieldAlert,
  RefreshCw,
  Sparkles,
  Droplets,
  Lightbulb,
  Disc,
  Image as ImageIcon,
  X,
} from "lucide-react";

const getEmployeeName = (s) => {
  return (
    s.employee_name ||
    s.driver_name ||
    s.codriver_name ||
    s.name ||
    (s.employee_id ? `ID: ${s.employee_id}` : "Mitarbeiter")
  );
};

const isShiftChecklistFailed = (s) => {
  const data = s.inspection_data || s;
  if (!data || typeof data !== "object") return false;
  return (
    data.cleanliness_ok === false ||
    data.cleanliness_ok === "false" ||
    data.cleanliness === false ||
    data.lights_ok === false ||
    data.lights_ok === "false" ||
    data.lights === false ||
    data.fluids_ok === false ||
    data.fluids_ok === "false" ||
    data.fluids === false ||
    data.tires_ok === false ||
    data.tires_ok === "false" ||
    data.tires === false ||
    data.has_damage === true ||
    data.has_damage === "true"
  );
};

export default function AdminDamageAlertsWidget({ activeView, onViewChange }) {
  const [damages, setDamages] = useState([]);
  const [vehicleInspections, setVehicleInspections] = useState([]);
  const [shifts, setShifts] = useState([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const token = localStorage.getItem("token");
        const [damagesRes, shiftsRes] = await Promise.all([
          axios
            .get("http://localhost:5001/api/admin/vehicle-damages", {
              headers: { Authorization: `Bearer ${token}` },
            })
            .catch(() => null),
          axios
            .get("http://localhost:5001/api/admin/kpis", {
              headers: { Authorization: `Bearer ${token}` },
            })
            .catch(() => null),
        ]);

        if (damagesRes?.data) {
          const list = Array.isArray(damagesRes.data.damages)
            ? damagesRes.data.damages
            : [];
          setDamages(list);
          if (damagesRes.data.vehicleInspections) {
            setVehicleInspections(damagesRes.data.vehicleInspections);
          }
        }
        if (shiftsRes?.data?.shifts) setShifts(shiftsRes.data.shifts);
      } catch (err) {
        console.error("Error fetching alerts badge data:", err);
      }
    };
    fetchData();
  }, []);

  const openDamagesCount = useMemo(() => {
    return damages.filter((d) => (d.status || "").toLowerCase() !== "repaired")
      .length;
  }, [damages]);

  const inspectionFailuresCount = useMemo(() => {
    const combined = [...shifts, ...vehicleInspections];
    return combined.filter((s) => isShiftChecklistFailed(s)).length;
  }, [shifts, vehicleInspections]);

  const totalAlerts = openDamagesCount + inspectionFailuresCount;

  return (
    <button
      onClick={() => onViewChange("damages")}
      className={`relative px-4 py-2 rounded-xl font-bold text-xs cursor-pointer transition flex items-center gap-2 border ${
        activeView === "damages"
          ? "bg-red-600/20 text-red-400 border-red-500/50 shadow-lg"
          : "bg-slate-900/80 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white"
      }`}
    >
      <AlertTriangle
        size={15}
        className={totalAlerts > 0 ? "text-amber-400 animate-bounce" : ""}
      />
      <span>Schadensmeldungen & Mängel</span>
      {totalAlerts > 0 && (
        <span className="bg-red-500 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow">
          {totalAlerts}
        </span>
      )}
    </button>
  );
}

export function DamageReportsView() {
  const [damages, setDamages] = useState([]);
  const [vehicleInspections, setVehicleInspections] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activePhotoModal, setActivePhotoModal] = useState(null);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const [damagesRes, shiftsRes] = await Promise.all([
        axios
          .get("http://localhost:5001/api/admin/vehicle-damages", {
            headers: { Authorization: `Bearer ${token}` },
          })
          .catch(() => null),
        axios
          .get("http://localhost:5001/api/admin/kpis", {
            headers: { Authorization: `Bearer ${token}` },
          })
          .catch(() => null),
      ]);

      if (damagesRes?.data) {
        const list = Array.isArray(damagesRes.data.damages)
          ? damagesRes.data.damages
          : [];
        setDamages(list);
        if (damagesRes.data.vehicleInspections) {
          setVehicleInspections(damagesRes.data.vehicleInspections);
        }
      }
      if (shiftsRes?.data?.shifts) setShifts(shiftsRes.data.shifts);
    } catch (err) {
      console.error("Error loading damage reports view:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const failedChecklistInspections = useMemo(() => {
    // Kombiniert alle Inspektionen und entfernt Duplikate anhand der ID
    const combined = [...shifts, ...vehicleInspections];
    const uniqueMap = new Map();
    combined.forEach((s) => {
      if (s.id) uniqueMap.set(s.id, s);
    });
    return Array.from(uniqueMap.values()).filter((s) =>
      isShiftChecklistFailed(s),
    );
  }, [shifts, vehicleInspections]);

  return (
    <div className="space-y-6 text-white">
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-700 pb-3">
          <h3 className="text-base font-bold flex items-center gap-2">
            <ShieldAlert className="text-red-400" size={20} />
            Gemeldete Fahrzeugschäden (mit Foto)
          </h3>
          <button
            onClick={fetchReports}
            className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-xl text-slate-300 text-xs flex items-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />{" "}
            Aktualisieren
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {damages.length === 0 ? (
            <div className="col-span-full p-8 text-center text-slate-500 text-xs">
              Keine Schadensmeldungen in der Datenbank gefunden.
            </div>
          ) : (
            damages.map((d, index) => {
              const photoUrl = d.damage_photo_url;
              const driverName = getEmployeeName(d);

              return (
                <div
                  key={d.id || d._id || index}
                  className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-blue-400 text-sm">
                        {d.kfz || "Unbekanntes KFZ"}
                      </span>
                      <span className="text-[10px] bg-red-500/20 text-red-300 px-2.5 py-0.5 rounded-full font-bold border border-red-500/30">
                        {d.status || "Offen"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 italic bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                      "
                      {d.damage_notes ||
                        d.description ||
                        "Keine Beschreibung angegeben."}
                      "
                    </p>
                  </div>

                  <div className="pt-2 space-y-3 border-t border-slate-800">
                    {photoUrl ? (
                      <button
                        onClick={() => setActivePhotoModal(photoUrl)}
                        className="w-full py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <ImageIcon size={15} /> Foto anzeigen (Modal)
                      </button>
                    ) : (
                      <div className="w-full py-2 bg-slate-950/50 text-slate-500 rounded-xl text-xs text-center italic border border-slate-800">
                        Kein Bild hinterlegt
                      </div>
                    )}

                    <div className="text-[11px] text-slate-400 flex justify-between items-center">
                      <span>
                        Fahrer:{" "}
                        <strong className="text-white">{driverName}</strong>
                      </span>
                      <span>
                        {d.created_at
                          ? new Date(d.created_at).toLocaleDateString("de-DE")
                          : ""}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="border-b border-slate-700 pb-3">
          <h3 className="text-base font-bold text-amber-400 flex items-center gap-2">
            <AlertTriangle size={20} />
            Fehlgeschlagene Fahrzeugkontrollen (Checkliste Mängel)
          </h3>
          <p className="text-xs text-slate-400">
            Vom Mitarbeiter vor Fahrantritt als nicht in Ordnung gemeldet
            (Sauberkeit, Flüssigkeiten, Beleuchtung, Reifen)
          </p>
        </div>

        <div className="space-y-3">
          {failedChecklistInspections.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              Keine fehlgeschlagenen Kontrollpunkte gemeldet. Alle Fahrzeuge
              sind in Ordnung.
            </div>
          ) : (
            failedChecklistInspections.map((s, idx) => {
              const empName = getEmployeeName(s);
              const data = s.inspection_data || s;
              const isCleanlinessFailed =
                data.cleanliness_ok === false ||
                data.cleanliness_ok === "false" ||
                data.cleanliness === false;
              const isFluidsFailed =
                data.fluids_ok === false ||
                data.fluids_ok === "false" ||
                data.fluids === false;
              const isLightsFailed =
                data.lights_ok === false ||
                data.lights_ok === "false" ||
                data.lights === false;
              const isTiresFailed =
                data.tires_ok === false ||
                data.tires_ok === "false" ||
                data.tires === false;

              return (
                <div
                  key={s.id || idx}
                  className="bg-slate-900 border border-amber-500/30 p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs shadow-md"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-blue-400 text-sm">
                        {s.kfz || "Unbekanntes KFZ"}
                      </span>
                      <span className="text-slate-300 font-semibold">
                        — Fahrer: <span className="text-white">{empName}</span>
                      </span>
                      <span className="text-slate-500">
                        (
                        {s.date
                          ? new Date(s.date).toLocaleDateString("de-DE")
                          : ""}
                        )
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {isCleanlinessFailed && (
                      <span className="px-2.5 py-1 bg-amber-500/20 border border-amber-500/40 text-amber-300 rounded-lg flex items-center gap-1 font-semibold">
                        <Sparkles size={12} /> Sauberkeit: Mangelhaft
                      </span>
                    )}
                    {isFluidsFailed && (
                      <span className="px-2.5 py-1 bg-blue-500/20 border border-blue-500/40 text-blue-300 rounded-lg flex items-center gap-1 font-semibold">
                        <Droplets size={12} /> Flüssigkeiten: Nicht OK
                      </span>
                    )}
                    {isLightsFailed && (
                      <span className="px-2.5 py-1 bg-amber-500/20 border border-amber-500/40 text-amber-300 rounded-lg flex items-center gap-1 font-semibold">
                        <Lightbulb size={12} /> Beleuchtung: Mangelhaft
                      </span>
                    )}
                    {isTiresFailed && (
                      <span className="px-2.5 py-1 bg-red-500/20 border border-red-500/40 text-red-300 rounded-lg flex items-center gap-1 font-semibold">
                        <Disc size={12} /> Reifen: Nicht OK
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {activePhotoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 max-w-2xl w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="font-bold text-sm text-white flex items-center gap-2">
                <ImageIcon size={18} className="text-blue-400" /> Schadensfoto
                Vorschau
              </h4>
              <button
                onClick={() => setActivePhotoModal(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex justify-center bg-slate-950 p-2 rounded-xl border border-slate-800">
              <img
                src={activePhotoModal}
                alt="Großansicht Schaden"
                className="max-h-[70vh] object-contain rounded-lg"
              />
            </div>
            <div className="text-right">
              <button
                onClick={() => setActivePhotoModal(null)}
                className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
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
