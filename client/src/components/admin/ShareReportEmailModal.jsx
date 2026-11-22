import React, { useState } from "react";
import { Mail, X, CheckCircle2, Send } from "lucide-react";
import { shareAttendanceReport } from "../../api/adminApi";

export default function ShareReportEmailModal({
  isOpen,
  onClose,
  timeFilter,
  selectedMonth,
  summaryPayload,
}) {
  const [recipientEmail, setRecipientEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!recipientEmail) {
      setError("Please enter a valid email address.");
      return;
    }

    setSending(true);
    try {
      const data = await shareAttendanceReport({
        recipientEmail,
        period: timeFilter,
        selectedMonth,
        summaryData: summaryPayload,
      });

      if (data.success) {
        setSuccess("Attendance report sent successfully!");
        setRecipientEmail("");
      }
    } catch (err) {
      setError(
        err.response?.data?.error || "Failed to send email. Please try again.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4 text-white">
        <div className="flex items-center justify-between border-b border-slate-700 pb-3">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Mail size={18} className="text-blue-400" /> Bericht teilen (HR /
            Steuerberater)
          </h3>
          <button
            onClick={onClose}
            className="p-1 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {success && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-lg text-xs flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>{success}</span>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-slate-300 text-xs font-medium mb-1.5">
              Empfänger E-Mail-Adresse (HR / Lohnbuchhaltung)
            </label>
            <input
              type="email"
              required
              placeholder="z.B. hr@stabi-logistics.de"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={sending}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Send size={14} />
              <span>{sending ? "Senden..." : "Bericht Senden"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
