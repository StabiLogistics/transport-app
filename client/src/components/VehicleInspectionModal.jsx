import React, { useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Camera,
  ShieldCheck,
  X,
} from "lucide-react";
import { supabase } from "../supabaseClient"; // ✅ Import your Supabase client instance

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
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  if (!isOpen) return null;

  const handleToggle = (key) => {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async () => {
    setUploading(true);
    let damage_photo_url = null;

    try {
      // Upload damage photo if attached
      if (checklist.has_damage && photoFile) {
        const fileExt = photoFile.name.split(".").pop();
        const safeKfz = (kfz || "vehicle").replace(/[^a-zA-Z0-9]/g, "_");
        const fileName = `damage_${Date.now()}_${safeKfz}.${fileExt}`;

        // Upload to the correct 'damages' bucket
        const { error: uploadError } = await supabase.storage
          .from("damages") // ✅ Matches the Supabase storage bucket name
          .upload(fileName, photoFile, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) throw uploadError;

        // Get public URL
        const { data: urlData } = supabase.storage
          .from("damages")
          .getPublicUrl(fileName);

        damage_photo_url = urlData.publicUrl;
      }

      // Return payload to parent component / shift form
      onComplete({
        ...checklist,
        damage_photo_url,
      });

      onClose();
    } catch (err) {
      console.error("Error saving vehicle inspection:", err);
      alert(
        "Failed to upload damage photo or save inspection. Please try again.",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-6 text-white">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-teal-500/10 text-teal-400 rounded-xl border border-teal-500/20">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold">
                Fahrzeug-Check (Pre-Shift Inspection)
              </h3>
              <p className="text-xs text-slate-400">
                Vehicle KFZ:{" "}
                <span className="font-semibold text-teal-300">
                  {kfz || "N/A"}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* 30-Second Quick Checklist Options */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { id: "tires_ok", label: "Reifen / Druck (Tires)" },
            { id: "lights_ok", label: "Lichter & Blinker (Lights)" },
            { id: "fluids_ok", label: "Öl / Flüssigkeiten (Fluids)" },
            { id: "cleanliness_ok", label: "Fahrzeug Sauber (Clean)" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleToggle(item.id)}
              className={`p-3 rounded-xl border flex items-center justify-between text-xs font-semibold transition cursor-pointer ${
                checklist[item.id]
                  ? "bg-slate-800 border-teal-500/50 text-teal-300"
                  : "bg-red-500/10 border-red-500/40 text-red-400"
              }`}
            >
              <span>{item.label}</span>
              <CheckCircle2
                size={16}
                className={
                  checklist[item.id]
                    ? "text-teal-400"
                    : "text-red-400 opacity-40"
                }
              />
            </button>
          ))}
        </div>

        {/* Damage Check Toggle */}
        <div className="border-t border-slate-800 pt-4">
          <label className="flex items-center gap-3 cursor-pointer bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
            <input
              type="checkbox"
              checked={checklist.has_damage}
              onChange={(e) =>
                setChecklist({ ...checklist, has_damage: e.target.checked })
              }
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
            <div className="flex items-center gap-2">
              <AlertTriangle
                size={18}
                className={
                  checklist.has_damage ? "text-amber-400" : "text-slate-500"
                }
              />
              <span className="text-sm font-medium">
                Neuer Schaden vorhanden? (New Damage Found?)
              </span>
            </div>
          </label>
        </div>

        {/* Conditional Damage Report & Photo Attachment */}
        {checklist.has_damage && (
          <div className="space-y-3 bg-amber-500/5 border border-amber-500/20 p-4 rounded-xl">
            <div>
              <label className="block text-xs text-amber-300 font-medium mb-1">
                Schadensbeschreibung (Damage Notes)
              </label>
              <textarea
                rows={2}
                value={checklist.damage_notes}
                onChange={(e) =>
                  setChecklist({ ...checklist, damage_notes: e.target.value })
                }
                placeholder="z.B. Kratzer vorne rechts, Delle Fahrertür..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-amber-300 font-medium mb-1">
                Foto hochladen (Attach Photo)
              </label>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-xs font-medium cursor-pointer text-slate-200">
                  <Camera size={16} className="text-amber-400" />
                  Foto aufnehmen / Wählen
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                {photoPreview && (
                  <img
                    src={photoPreview}
                    alt="Damage Preview"
                    className="w-10 h-10 object-cover rounded-lg border border-amber-400"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
          >
            Abbrechen (Cancel)
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={handleSubmit}
            className="px-5 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition disabled:opacity-50 cursor-pointer"
          >
            {uploading ? "Speichern..." : "Check Bestätigen (Confirm Check)"}
          </button>
        </div>
      </div>
    </div>
  );
}
