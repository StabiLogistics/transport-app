import React from "react";
import { Truck, Users } from "lucide-react";

export default function RolePromptModal({ isOpen, onSelectRole }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6 text-center space-y-6">
        <div>
          <h2 className="text-xl font-extrabold text-white">
            Als welche Rolle möchtest du heute buchen?
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Bitte wähle deine Tätigkeit aus, um fortzufahren.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onSelectRole("driver")}
            className="p-4 bg-blue-600/25 hover:bg-blue-600/35 border border-blue-500/50 rounded-xl flex flex-col items-center justify-center gap-2 cursor-pointer transition"
          >
            <Truck size={28} className="text-blue-400" />
            <span className="font-bold text-sm text-blue-200">Fahrer</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectRole("codriver")}
            className="p-4 bg-teal-600/25 hover:bg-teal-600/35 border border-teal-500/50 rounded-xl flex flex-col items-center justify-center gap-2 cursor-pointer transition"
          >
            <Users size={28} className="text-teal-400" />
            <span className="font-bold text-sm text-teal-200">Beifahrer</span>
          </button>
        </div>
      </div>
    </div>
  );
}
