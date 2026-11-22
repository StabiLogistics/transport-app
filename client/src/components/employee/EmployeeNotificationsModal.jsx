import React from "react";
import { Bell, X, CheckCheck } from "lucide-react";

export default function EmployeeNotificationsModal({
  isOpen,
  onClose,
  adminNotifications = [],
  groupedLeaveUpdates = [],
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl p-6 shadow-2xl space-y-4 flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Bell className="text-amber-400" size={20} />
            <h3 className="text-base font-bold text-white">
              Admin-Änderungen & Meldungen
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 space-y-3 max-h-96 pr-1">
          {adminNotifications.length === 0 &&
          groupedLeaveUpdates.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              Keine neuen Meldungen oder Änderungen vorhanden.
            </div>
          ) : (
            <>
              {adminNotifications.map((notif, idx) => (
                <div
                  key={notif.id || idx}
                  className="bg-slate-800 border border-blue-500/30 p-3.5 rounded-xl space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-300 flex items-center gap-1.5">
                      <CheckCheck size={14} className="text-blue-400" />
                      {notif.title || "Admin-Aktualisierung"}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {notif.created_at
                        ? new Date(notif.created_at).toLocaleString("de-DE", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : ""}
                    </span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">
                    {notif.message}
                  </p>
                </div>
              ))}

              {adminNotifications.length === 0 &&
                groupedLeaveUpdates.map((item, idx) => {
                  const isApproved =
                    (item.approval_status || "").toLowerCase() === "approved";
                  return (
                    <div
                      key={item.id || idx}
                      className="bg-slate-800 border border-slate-700 p-3.5 rounded-xl space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-white block">
                            {item.displayDate} — {item.tour || item.shift_type}
                          </span>
                          <span className="text-slate-400 text-[11px]">
                            {item.bemerkung || "Urlaub/Krankmeldung Antrag"}
                          </span>
                        </div>
                        <div>
                          {isApproved ? (
                            <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-400 rounded font-bold text-[10px]">
                              Genehmigt
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 bg-red-500/20 text-red-400 rounded font-bold text-[10px]">
                              Abgelehnt
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
