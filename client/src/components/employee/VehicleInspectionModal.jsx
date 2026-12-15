import React, { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Camera,
  ShieldCheck,
  X,
  Trash2,
} from "lucide-react";
import { uploadDamagePhoto } from "../../api/employeeApi";

export default function VehicleInspectionModal({
  isOpen,
  onClose,
  kfz,
  onComplete,
}) {
  const [checklist, setChecklist] = useState({
    tires_ok: true,
    lights_ok: true,
    fluids_ok: true,
    cleanliness_ok: true,
    has_damage: false,
    damage_notes: "",
  });

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  if (!isOpen) return null;

  const handleToggle = (key) => {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
      setUploadError("");
    }
  };

  const handleClearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
  };

  const handleSubmit = async () => {
    setUploadError("");

    if (checklist.has_damage && !checklist.damage_notes.trim()) {
      setUploadError("Bitte eine kurze Schadensbeschreibung eingeben.");
      return;
    }

    setUploading(true);
    let damage_photo_url = null;

    try {
      if (checklist.has_damage && photoFile) {
        const formData = new FormData();
        formData.append("damage_photo", photoFile);

        const uploadRes = await uploadDamagePhoto(formData);
        if (!uploadRes?.success) {
          throw new Error(uploadRes?.error || "Foto-Upload fehlgeschlagen.");
        }
        damage_photo_url = uploadRes.photo_url;
      }

      onComplete({
        ...checklist,
        damage_photo_url,
      });

      onClose();
    } catch (err) {
      console.error("Error saving vehicle inspection:", err);
      setUploadError(
        err.response?.data?.error ||
          err.message ||
          "Fehler beim Hochladen des Fotos. Bitte erneut versuchen.",
      );
    } finally {
      setUploading(false);
    }
  };

  const inspectionItems = [
    { id: "tires_ok", label: "Reifen / Druck", sub: "Tires" },
    { id: "lights_ok", label: "Lichter & Blinker", sub: "Lights" },
    { id: "fluids_ok", label: "Öl / Flüssigkeiten", sub: "Fluids" },
    { id: "cleanliness_ok", label: "Fahrzeug Sauber", sub: "Cleanliness" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto">
      <div className="bg-slate-900 border-2 border-slate-600 rounded-2xl w-full max-w-xl p-5 sm:p-7 shadow-2xl space-y-6 text-white my-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-500/20 text-teal-300 rounded-xl border-2 border-teal-500/40 shrink-0">
              <ShieldCheck size={26} />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-white">
                Fahrzeug-Check
              </h3>
              <p className="text-sm text-slate-300 mt-0.5">
                Fahrzeug KFZ:{" "}
                <span className="font-extrabold text-teal-300 uppercase">
                  {kfz || "N/A"}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl border border-slate-600 cursor-pointer"
          >
            <X size={22} />
          </button>
        </div>

        {/* Checklist Grid */}
        <div className="space-y-2.5">
          <p className="text-xs uppercase tracking-wider font-extrabold text-slate-400">
            1. Zustand prüfen (Tippen zum Umschalten)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {inspectionItems.map((item) => {
              const isOk = checklist[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleToggle(item.id)}
                  className={`p-4 rounded-xl border-2 flex items-center justify-between text-left transition cursor-pointer min-h-[64px] ${
                    isOk
                      ? "bg-emerald-950/50 border-emerald-500 text-white shadow-md"
                      : "bg-red-950/70 border-red-500 text-red-100 shadow-md"
                  }`}
                >
                  <div>
                    <span className="block text-base font-extrabold">
                      {item.label}
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        isOk ? "text-emerald-300" : "text-red-300"
                      }`}
                    >
                      {isOk ? "OK" : "Mangel festgestellt"}
                    </span>
                  </div>
                  {isOk ? (
                    <CheckCircle2
                      size={26}
                      className="text-emerald-400 shrink-0"
                    />
                  ) : (
                    <XCircle size={26} className="text-red-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* New Damage Toggle */}
        <div className="border-t-2 border-slate-800 pt-4">
          <button
            type="button"
            onClick={() =>
              setChecklist((prev) => ({
                ...prev,
                has_damage: !prev.has_damage,
              }))
            }
            className={`w-full flex items-center justify-between p-4 rounded-xl border-2 transition cursor-pointer ${
              checklist.has_damage
                ? "bg-amber-950/70 border-amber-400 text-amber-100"
                : "bg-slate-950 border-slate-600 text-slate-200 hover:border-slate-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <AlertTriangle
                size={24}
                className={
                  checklist.has_damage ? "text-amber-400" : "text-slate-400"
                }
              />
              <div className="text-left">
                <span className="block text-base font-extrabold">
                  Neuer Schaden vorhanden?
                </span>
                <span className="text-xs text-slate-300 font-medium">
                  {checklist.has_damage
                    ? "Ja — bitte Schaden unten beschreiben"
                    : "Nein — kein neuer Schaden"}
                </span>
              </div>
            </div>
            <span
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold uppercase ${
                checklist.has_damage
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              {checklist.has_damage ? "JA" : "NEIN"}
            </span>
          </button>
        </div>

        {/* Damage Details & Photo */}
        {checklist.has_damage && (
          <div className="space-y-4 bg-slate-950 border-2 border-amber-500/80 p-4 sm:p-5 rounded-2xl">
            <div>
              <label className="block text-sm text-amber-300 font-extrabold mb-2">
                Schadensbeschreibung *
              </label>
              <textarea
                rows={3}
                value={checklist.damage_notes}
                onChange={(e) =>
                  setChecklist({ ...checklist, damage_notes: e.target.value })
                }
                placeholder="z.B. Kratzer vorne rechts, Delle Fahrertür..."
                className="w-full bg-slate-900 border-2 border-slate-600 rounded-xl p-3.5 text-base font-semibold text-white placeholder-slate-400 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/40 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm text-amber-300 font-extrabold mb-2">
                Foto aufnehmen / hochladen
              </label>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2.5 px-4 py-3.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-sm font-extrabold cursor-pointer shadow-md transition">
                  <Camera size={20} />
                  <span>Foto aufnehmen / Wählen</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                {photoPreview && (
                  <div className="relative inline-flex items-center">
                    <img
                      src={photoPreview}
                      alt="Damage Preview"
                      className="w-16 h-16 object-cover rounded-xl border-2 border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={handleClearPhoto}
                      aria-label="Foto entfernen"
                      className="ml-2 p-2 bg-red-950 border border-red-500 text-red-300 hover:text-white rounded-xl cursor-pointer"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {uploadError && (
          <div className="p-3.5 bg-red-950/90 border-2 border-red-500 text-red-200 rounded-xl text-sm font-bold flex items-center gap-2.5">
            <AlertTriangle size={20} className="text-red-400 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3.5 px-4 bg-slate-800 hover:bg-slate-700 border-2 border-slate-600 text-slate-200 hover:text-white text-base font-extrabold rounded-xl transition cursor-pointer"
          >
            Abbrechen
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={handleSubmit}
            className="w-full py-3.5 px-5 bg-teal-400 hover:bg-teal-300 text-slate-950 font-extrabold text-base rounded-xl shadow-lg transition disabled:opacity-50 cursor-pointer"
          >
            {uploading ? "Wird gespeichert..." : "Check Bestätigen"}
          </button>
        </div>
      </div>
    </div>
  );
}
