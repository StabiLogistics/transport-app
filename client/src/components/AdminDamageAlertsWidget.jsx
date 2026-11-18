import React, { useState, useEffect, useMemo, useCallback } from "react";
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
  Edit2,
  Trash2,
  CheckCircle2,
  BellOff,
  Save,
  Truck,
  Calendar,
  User,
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

// Strictly evaluates the 4 pre-trip checklist items (returns true ONLY if at least one failed)
const getChecklistDefects = (s) => {
  const data =
    s?.inspection_data && typeof s.inspection_data === "object"
      ? s.inspection_data
      : s;

  if (!data || typeof data !== "object") {
    return {
      hasDefect: false,
      cleanlinessFailed: false,
      fluidsFailed: false,
      lightsFailed: false,
      tiresFailed: false,
    };
  }

  const isFailed = (val, altVal) => {
    const check = val !== undefined ? val : altVal;
    if (check === false || check === 0) return true;
    if (typeof check === "string") {
      const normalized = check.trim().toLowerCase();
      return (
        normalized === "false" ||
        normalized === "0" ||
        normalized === "no" ||
        normalized === "nein" ||
        normalized === "nicht ok" ||
        normalized === "mangelhaft"
      );
    }
    return false;
  };

  const cleanlinessFailed = isFailed(data.cleanliness_ok, data.cleanliness);
  const fluidsFailed = isFailed(data.fluids_ok, data.fluids);
  const lightsFailed = isFailed(data.lights_ok, data.lights);
  const tiresFailed = isFailed(data.tires_ok, data.tires);

  return {
    hasDefect: cleanlinessFailed || fluidsFailed || lightsFailed || tiresFailed,
    cleanlinessFailed,
    fluidsFailed,
    lightsFailed,
    tiresFailed,
  };
};

const DISMISSED_STORAGE_KEY = "admin_dismissed_damage_alerts_v1";
const REPAIRED_STORAGE_KEY = "admin_repaired_damage_ids_v1";

const getStoredArray = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const addStoredId = (key, id) => {
  const current = getStoredArray(key);
  const updated = Array.from(new Set([...current, String(id)]));
  localStorage.setItem(key, JSON.stringify(updated));
  return updated;
};

const removeStoredId = (key, id) => {
  const current = getStoredArray(key);
  const updated = current.filter((item) => String(item) !== String(id));
  localStorage.setItem(key, JSON.stringify(updated));
  return updated;
};

export default function AdminDamageAlertsWidget({ activeView, onViewChange }) {
  const [damages, setDamages] = useState([]);
  const [vehicleInspections, setVehicleInspections] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [dismissedIds, setDismissedIds] = useState(() =>
    getStoredArray(DISMISSED_STORAGE_KEY),
  );
  const [repairedIds, setRepairedIds] = useState(() =>
    getStoredArray(REPAIRED_STORAGE_KEY),
  );

  const fetchBadgeData = useCallback(async () => {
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
      if (shiftsRes?.data?.shifts) {
        setShifts(shiftsRes.data.shifts);
      }
      setDismissedIds(getStoredArray(DISMISSED_STORAGE_KEY));
      setRepairedIds(getStoredArray(REPAIRED_STORAGE_KEY));
    } catch (err) {
      console.error("Error fetching alerts badge data:", err);
    }
  }, []);

  useEffect(() => {
    fetchBadgeData();

    const handleSync = () => fetchBadgeData();
    window.addEventListener("damage-alerts-updated", handleSync);
    return () =>
      window.removeEventListener("damage-alerts-updated", handleSync);
  }, [fetchBadgeData]);

  const openDamagesCount = useMemo(() => {
    return damages.filter((d) => {
      const isLocallyRepaired = repairedIds.includes(String(d.id));
      const status = isLocallyRepaired
        ? "repaired"
        : (d.status || "open").toLowerCase();
      const alertKey = `dmg-${d.id}`;
      return (
        status !== "repaired" &&
        status !== "resolved" &&
        !dismissedIds.includes(alertKey)
      );
    }).length;
  }, [damages, dismissedIds, repairedIds]);

  const inspectionFailuresCount = useMemo(() => {
    const uniqueMap = new Map();
    [...vehicleInspections, ...shifts].forEach((s) => {
      const defects = getChecklistDefects(s);
      if (!defects.hasDefect) return;
      const key = `chk-${s.kfz || "unknown"}-${String(s.date || "").slice(0, 10)}-${s.id}`;
      if (!dismissedIds.includes(key)) {
        uniqueMap.set(key, s);
      }
    });
    return uniqueMap.size;
  }, [shifts, vehicleInspections, dismissedIds]);

  const totalAlerts = openDamagesCount + inspectionFailuresCount;

  return (
    <button
      onClick={() => onViewChange("damages")}
      className={`relative flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs cursor-pointer transition-all duration-200 ${
        activeView === "damages"
          ? "bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md shadow-red-500/25"
          : "text-slate-400 hover:text-white hover:bg-slate-800/80"
      }`}
    >
      <AlertTriangle
        size={15}
        className={
          totalAlerts > 0
            ? activeView === "damages"
              ? "text-white"
              : "text-amber-400 animate-pulse"
            : ""
        }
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
  const [editingDamage, setEditingDamage] = useState(null);
  const [editForm, setEditForm] = useState({
    kfz: "",
    damage_notes: "",
    status: "open",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [processingId, setProcessingId] = useState(null);
  const [dismissedIds, setDismissedIds] = useState(() =>
    getStoredArray(DISMISSED_STORAGE_KEY),
  );
  const [repairedIds, setRepairedIds] = useState(() =>
    getStoredArray(REPAIRED_STORAGE_KEY),
  );

  const notifyBadgeSync = () => {
    window.dispatchEvent(new Event("damage-alerts-updated"));
  };

  const fetchReports = useCallback(async () => {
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

      const storedRepaired = getStoredArray(REPAIRED_STORAGE_KEY);
      setRepairedIds(storedRepaired);

      if (damagesRes?.data) {
        const rawDamages = Array.isArray(damagesRes.data.damages)
          ? damagesRes.data.damages
          : [];
        const allInspections = Array.isArray(damagesRes.data.vehicleInspections)
          ? damagesRes.data.vehicleInspections
          : [];

        // Keep both active damages and items previously marked as repaired (even if backend sets has_damage = false)
        const mergedMap = new Map();
        rawDamages.forEach((d) => mergedMap.set(String(d.id), d));
        allInspections.forEach((vi) => {
          const isRepairedItem =
            storedRepaired.includes(String(vi.id)) ||
            (vi.status || "").toLowerCase() === "repaired" ||
            (vi.damage_notes &&
              String(vi.damage_notes).trim() !== "" &&
              !mergedMap.has(String(vi.id)));
          if (isRepairedItem) {
            mergedMap.set(String(vi.id), vi);
          }
        });

        const normalizedList = Array.from(mergedMap.values()).map((item) => {
          if (storedRepaired.includes(String(item.id))) {
            return { ...item, status: "repaired", has_damage: false };
          }
          return item;
        });

        setDamages(normalizedList);
        setVehicleInspections(allInspections);
      }

      if (shiftsRes?.data?.shifts) {
        setShifts(shiftsRes.data.shifts);
      }
      notifyBadgeSync();
    } catch (err) {
      console.error("Error loading damage reports view:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Only vehicles where at least one of the 4 inspection items actually failed
  const failedChecklistInspections = useMemo(() => {
    const uniqueMap = new Map();

    vehicleInspections.forEach((vi) => {
      const defects = getChecklistDefects(vi);
      if (!defects.hasDefect) return;
      const dedupeKey = `${String(vi.kfz || "")
        .trim()
        .toUpperCase()}_${String(vi.date || "").slice(0, 10)}_${vi.id}`;
      uniqueMap.set(dedupeKey, {
        ...vi,
        _source: "vehicle_inspections",
        _defects: defects,
      });
    });

    shifts.forEach((s) => {
      if (!s.inspection_data) return;
      const defects = getChecklistDefects(s);
      if (!defects.hasDefect) return;
      const dedupeKey = `${String(s.kfz || "")
        .trim()
        .toUpperCase()}_${String(s.date || "").slice(0, 10)}_shift_${s.id}`;
      uniqueMap.set(dedupeKey, {
        ...s,
        _source: "shifts",
        _defects: defects,
      });
    });

    return Array.from(uniqueMap.values());
  }, [shifts, vehicleInspections]);

  const handleClearAllNotifications = () => {
    const allKeys = [
      ...damages.map((d) => `dmg-${d.id}`),
      ...failedChecklistInspections.map(
        (s) =>
          `chk-${s.kfz || "unknown"}-${String(s.date || "").slice(0, 10)}-${s.id}`,
      ),
    ];
    const merged = Array.from(new Set([...dismissedIds, ...allKeys]));
    localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(merged));
    setDismissedIds(merged);
    notifyBadgeSync();
  };

  const handleOpenEdit = (damage) => {
    setEditingDamage(damage);
    const currentStatus = repairedIds.includes(String(damage.id))
      ? "repaired"
      : damage.status || "open";
    setEditForm({
      kfz: damage.kfz || "",
      damage_notes: damage.damage_notes || damage.description || "",
      status: currentStatus,
    });
  };

  const handleSaveDamageEdit = async (e) => {
    e.preventDefault();
    if (!editingDamage) return;
    setSavingEdit(true);

    const isNowRepaired =
      editForm.status === "repaired" || editForm.status === "resolved";

    // Sync local repaired tracking
    if (isNowRepaired) {
      setRepairedIds(addStoredId(REPAIRED_STORAGE_KEY, editingDamage.id));
      setDismissedIds(
        addStoredId(DISMISSED_STORAGE_KEY, `dmg-${editingDamage.id}`),
      );
    } else {
      setRepairedIds(removeStoredId(REPAIRED_STORAGE_KEY, editingDamage.id));
      setDismissedIds(
        removeStoredId(DISMISSED_STORAGE_KEY, `dmg-${editingDamage.id}`),
      );
    }

    // Optimistic UI update
    setDamages((prev) =>
      prev.map((item) =>
        String(item.id) === String(editingDamage.id)
          ? { ...item, ...editForm, has_damage: !isNowRepaired }
          : item,
      ),
    );

    try {
      const token = localStorage.getItem("token");
      await axios.put(
        `http://localhost:5001/api/admin/vehicle-damages/${editingDamage.id}`,
        editForm,
        { headers: { Authorization: `Bearer ${token}` } },
      );
    } catch (err) {
      console.warn(
        "Backend PUT /vehicle-damages/:id not available or failed, persisted locally:",
        err?.message,
      );
    } finally {
      setSavingEdit(false);
      setEditingDamage(null);
      notifyBadgeSync();
    }
  };

  // Fixed Green Checkmark Button Handler
  const handleQuickMarkRepaired = async (e, damage) => {
    if (e) e.stopPropagation();
    if (!damage || processingId === damage.id) return;

    setProcessingId(damage.id);

    // 1. Immediately persist repaired state & dismiss notification badge
    const updatedRepaired = addStoredId(REPAIRED_STORAGE_KEY, damage.id);
    const updatedDismissed = addStoredId(
      DISMISSED_STORAGE_KEY,
      `dmg-${damage.id}`,
    );
    setRepairedIds(updatedRepaired);
    setDismissedIds(updatedDismissed);

    // 2. Optimistically update card UI to "Repariert"
    setDamages((prev) =>
      prev.map((item) =>
        String(item.id) === String(damage.id)
          ? { ...item, status: "repaired", has_damage: false }
          : item,
      ),
    );
    notifyBadgeSync();

    // 3. Persist to backend database
    try {
      const token = localStorage.getItem("token");
      await axios.put(
        `http://localhost:5001/api/admin/vehicle-damages/${damage.id}`,
        {
          kfz: damage.kfz,
          damage_notes: damage.damage_notes || damage.description || "",
          status: "repaired",
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
    } catch (err) {
      console.warn(
        "Backend update error (saved in local admin state):",
        err?.message,
      );
    } finally {
      setProcessingId(null);
      notifyBadgeSync();
    }
  };

  const handleDeleteDamage = async (e, damage) => {
    if (e) e.stopPropagation();
    if (
      !window.confirm(
        `Möchtest du die Schadensmeldung für ${damage.kfz || "dieses Fahrzeug"} wirklich dauerhaft löschen?`,
      )
    ) {
      return;
    }

    setProcessingId(damage.id);
    try {
      const token = localStorage.getItem("token");
      await axios.delete(
        `http://localhost:5001/api/admin/vehicle-damages/${damage.id}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setRepairedIds(removeStoredId(REPAIRED_STORAGE_KEY, damage.id));
      setDamages((prev) =>
        prev.filter((item) => String(item.id) !== String(damage.id)),
      );
      notifyBadgeSync();
    } catch (err) {
      alert(
        err.response?.data?.error || "Fehler beim Löschen der Schadensmeldung.",
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeleteChecklistFailure = async (item) => {
    if (
      !window.confirm(
        `Möchtest du diesen Mängel-Eintrag für ${item.kfz || "dieses Fahrzeug"} wirklich löschen?`,
      )
    ) {
      return;
    }

    try {
      const token = localStorage.getItem("token");
      if (item._source === "vehicle_inspections") {
        await axios.delete(
          `http://localhost:5001/api/admin/vehicle-damages/${item.id}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        setVehicleInspections((prev) =>
          prev.filter((v) => String(v.id) !== String(item.id)),
        );
      } else {
        await axios.delete(
          `http://localhost:5001/api/admin/shifts/${item.id}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        setShifts((prev) =>
          prev.filter((s) => String(s.id) !== String(item.id)),
        );
      }
      notifyBadgeSync();
    } catch (err) {
      alert(
        err.response?.data?.error ||
          "Fehler beim Löschen des Kontrolleintrags.",
      );
    }
  };

  const getStatusBadge = (statusVal) => {
    const s = (statusVal || "open").toLowerCase();
    if (s === "repaired" || s === "resolved") {
      return (
        <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-full font-bold border border-emerald-500/30 flex items-center gap-1">
          <CheckCircle2 size={11} /> Repariert
        </span>
      );
    }
    if (s === "in_progress" || s === "in bearbeitung") {
      return (
        <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2.5 py-1 rounded-full font-bold border border-amber-500/30">
          In Bearbeitung
        </span>
      );
    }
    return (
      <span className="text-[10px] bg-red-500/20 text-red-300 px-2.5 py-1 rounded-full font-bold border border-red-500/30">
        Offen
      </span>
    );
  };

  return (
    <div className="space-y-6 text-white">
      {/* Gemeldete Fahrzeugschäden Section */}
      <div className="bg-slate-800 border border-slate-700/80 rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-700 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400">
              <ShieldAlert size={22} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Gemeldete Fahrzeugschäden
              </h3>
              <p className="text-xs text-slate-400">
                Schadensberichte bearbeiten, als repariert markieren oder
                löschen ({damages.length} Einträge)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleClearAllNotifications}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-700 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
              title="Alle bisherigen Zähler im Header-Badge zurücksetzen"
            >
              <BellOff size={14} /> Benachrichtigungen leeren
            </button>

            <button
              type="button"
              onClick={fetchReports}
              className="px-3.5 py-2 bg-slate-700 hover:bg-slate-600 rounded-xl text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />{" "}
              Aktualisieren
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {damages.length === 0 ? (
            <div className="col-span-full p-10 text-center text-slate-500 text-xs bg-slate-900/50 rounded-2xl border border-slate-800">
              Keine Schadensmeldungen in der Datenbank gefunden.
            </div>
          ) : (
            damages.map((d, index) => {
              const photoUrl = d.damage_photo_url;
              const driverName = getEmployeeName(d);
              const effectiveStatus = repairedIds.includes(String(d.id))
                ? "repaired"
                : d.status || "open";
              const isRepaired =
                effectiveStatus.toLowerCase() === "repaired" ||
                effectiveStatus.toLowerCase() === "resolved";

              return (
                <div
                  key={d.id || d._id || index}
                  className={`bg-slate-900 border rounded-2xl p-4 space-y-3.5 flex flex-col justify-between shadow-lg transition ${
                    isRepaired
                      ? "border-emerald-500/40 bg-slate-900/75"
                      : "border-slate-700/90 hover:border-red-500/40"
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top Row: KFZ + Status + Admin Actions */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-1 bg-blue-500/15 border border-blue-500/30 rounded-lg font-extrabold text-blue-400 text-xs tracking-wide flex items-center gap-1.5">
                          <Truck size={13} />
                          {d.kfz || "Unbekanntes KFZ"}
                        </span>
                        {getStatusBadge(effectiveStatus)}
                      </div>

                      {/* Admin Quick Repair (Green Check), Edit & Delete Controls */}
                      <div className="flex items-center gap-1 shrink-0">
                        {!isRepaired && (
                          <button
                            type="button"
                            disabled={processingId === d.id}
                            onClick={(e) => handleQuickMarkRepaired(e, d)}
                            className="p-1.5 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500 hover:text-white border border-emerald-500/30 rounded-lg transition cursor-pointer disabled:opacity-50"
                            title="Als repariert markieren"
                          >
                            <CheckCircle2 size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(d)}
                          className="p-1.5 text-blue-400 hover:bg-blue-500/15 rounded-lg transition cursor-pointer"
                          title="Schadensmeldung bearbeiten"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          type="button"
                          disabled={processingId === d.id}
                          onClick={(e) => handleDeleteDamage(e, d)}
                          className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition cursor-pointer disabled:opacity-50"
                          title="Schadensmeldung löschen"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    {/* Damage Description */}
                    <p className="text-xs text-slate-300 bg-slate-950/90 p-3 rounded-xl border border-slate-800 leading-relaxed">
                      {d.damage_notes ||
                        d.description ||
                        "Keine Beschreibung angegeben."}
                    </p>
                  </div>

                  {/* Bottom Row: Photo Button + Metadata */}
                  <div className="pt-2.5 space-y-3 border-t border-slate-800/80">
                    {photoUrl ? (
                      <button
                        type="button"
                        onClick={() => setActivePhotoModal(photoUrl)}
                        className="w-full py-2 bg-blue-600/15 hover:bg-blue-600/25 text-blue-300 border border-blue-500/30 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <ImageIcon size={15} /> Schadensfoto ansehen
                      </button>
                    ) : (
                      <div className="w-full py-2 bg-slate-950/40 text-slate-500 rounded-xl text-[11px] text-center italic border border-slate-800/80">
                        Kein Foto beigefügt
                      </div>
                    )}

                    <div className="text-[11px] text-slate-400 flex justify-between items-center">
                      <span className="flex items-center gap-1">
                        <User size={12} className="text-slate-500" />
                        <strong className="text-slate-200">{driverName}</strong>
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar size={12} className="text-slate-500" />
                        {d.created_at || d.date
                          ? new Date(d.created_at || d.date).toLocaleDateString(
                              "de-DE",
                            )
                          : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Fehlgeschlagene Fahrzeugkontrollen Section (Strictly Filtered) */}
      <div className="bg-slate-800 border border-slate-700/80 rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-700 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <AlertTriangle size={22} />
            </div>
            <div>
              <h3 className="text-base font-bold text-amber-400">
                Fehlgeschlagene Fahrzeugkontrollen (Checkliste Mängel)
              </h3>
              <p className="text-xs text-slate-400">
                Zeigt ausschließlich Fahrzeuge mit gemeldeten Mängeln
                (Sauberkeit, Flüssigkeiten, Beleuchtung oder Reifen)
              </p>
            </div>
          </div>
          <span className="px-3 py-1 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-full text-xs font-bold self-start sm:self-auto">
            {failedChecklistInspections.length} Mängelberichte
          </span>
        </div>

        <div className="space-y-3">
          {failedChecklistInspections.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs bg-slate-900/50 rounded-2xl border border-slate-800">
              Keine fehlgeschlagenen Kontrollpunkte gemeldet. Alle geprüften
              Fahrzeuge sind in Ordnung.
            </div>
          ) : (
            failedChecklistInspections.map((s, idx) => {
              const empName = getEmployeeName(s);
              const {
                cleanlinessFailed,
                fluidsFailed,
                lightsFailed,
                tiresFailed,
              } = s._defects || getChecklistDefects(s);

              return (
                <div
                  key={`${s._source}-${s.id || idx}`}
                  className="bg-slate-900 border border-amber-500/30 p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs shadow-md"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 bg-blue-500/15 border border-blue-500/30 rounded-lg font-extrabold text-blue-400 text-xs">
                      {s.kfz || "Unbekanntes KFZ"}
                    </span>
                    <span className="text-slate-300 font-semibold">
                      Fahrer: <span className="text-white">{empName}</span>
                    </span>
                    <span className="text-slate-500">
                      •{" "}
                      {s.date
                        ? new Date(s.date).toLocaleDateString("de-DE")
                        : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {cleanlinessFailed && (
                      <span className="px-2.5 py-1 bg-amber-500/20 border border-amber-500/40 text-amber-300 rounded-lg flex items-center gap-1 font-semibold">
                        <Sparkles size={12} /> Sauberkeit: Mangelhaft
                      </span>
                    )}
                    {fluidsFailed && (
                      <span className="px-2.5 py-1 bg-blue-500/20 border border-blue-500/40 text-blue-300 rounded-lg flex items-center gap-1 font-semibold">
                        <Droplets size={12} /> Flüssigkeiten: Nicht OK
                      </span>
                    )}
                    {lightsFailed && (
                      <span className="px-2.5 py-1 bg-amber-500/20 border border-amber-500/40 text-amber-300 rounded-lg flex items-center gap-1 font-semibold">
                        <Lightbulb size={12} /> Beleuchtung: Mangelhaft
                      </span>
                    )}
                    {tiresFailed && (
                      <span className="px-2.5 py-1 bg-red-500/20 border border-red-500/40 text-red-300 rounded-lg flex items-center gap-1 font-semibold">
                        <Disc size={12} /> Reifen: Nicht OK
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteChecklistFailure(s)}
                      className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition cursor-pointer ml-1"
                      title="Mangel-Eintrag löschen"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Edit Damage Modal */}
      {editingDamage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-700 pb-3">
              <h4 className="font-bold text-base text-white flex items-center gap-2">
                <Edit2 size={18} className="text-blue-400" />
                Schadensmeldung bearbeiten
              </h4>
              <button
                type="button"
                onClick={() => setEditingDamage(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveDamageEdit} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  KFZ-Kennzeichen
                </label>
                <input
                  type="text"
                  value={editForm.kfz}
                  onChange={(e) =>
                    setEditForm({ ...editForm, kfz: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Status
                </label>
                <select
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm({ ...editForm, status: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="open">Offen</option>
                  <option value="in_progress">In Bearbeitung</option>
                  <option value="repaired">Repariert (Erledigt)</option>
                </select>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Schadensbeschreibung / Notizen
                </label>
                <textarea
                  rows="3"
                  value={editForm.damage_notes}
                  onChange={(e) =>
                    setEditForm({ ...editForm, damage_notes: e.target.value })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white resize-none focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setEditingDamage(null)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save size={14} />
                  {savingEdit ? "Speichert..." : "Speichern"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Preview Modal */}
      {activePhotoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 max-w-2xl w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="font-bold text-sm text-white flex items-center gap-2">
                <ImageIcon size={18} className="text-blue-400" /> Schadensfoto
                Vorschau
              </h4>
              <button
                type="button"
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
                type="button"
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
