import React, { useState } from "react";
import { X, AlertCircle, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { reportService } from "../services/api";
import type { ReportItem } from "../types/auth";

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  inspectionId?: string;
  defaultProductName?: string;
  onSuccess?: (report: ReportItem) => void;
}

const VIOLATION_REASONS = [
  "Misleading MRP / Overcharging (Rule 4)",
  "Missing Mandatory Declarations",
  "Tampered or Missing Manufacturing / Expiry Date (Rule 6)",
  "Incorrect Net Quantity / Underweight Package",
  "Missing Consumer Care Helpline Information",
  "Non-Standard Measurement Units",
  "Other Packaging Non-Compliance",
];

export default function ReportModal({
  isOpen,
  onClose,
  inspectionId,
  defaultProductName = "",
  onSuccess,
}: ReportModalProps) {
  const [reason, setReason] = useState(VIOLATION_REASONS[0]);
  const [productName, setProductName] = useState(defaultProductName);
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submittedReport, setSubmittedReport] = useState<ReportItem | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError("Please enter a description of the observed issue.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await reportService.createReport({
        reason,
        description: description.trim(),
        product_name: productName.trim() || undefined,
        location: location.trim() || undefined,
        inspection_id: inspectionId || undefined,
      });
      setSubmittedReport(result);
      if (onSuccess) {
        onSuccess(result);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to submit report. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSubmittedReport(null);
    setDescription("");
    setLocation("");
    setError("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div
        className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden"
        style={{ fontFamily: "Inter, sans-serif" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 icon-box-3d-red">
              <ShieldAlert size={18} className="drop-shadow-xs" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">File Consumer Packaging Report</h2>
              <p className="text-xs text-slate-300">Legal Metrology Consumer Protection Division</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="text-slate-400 hover:text-white p-1 rounded transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {submittedReport ? (
          /* Confirmation View */
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-green-100 text-green-700 mx-auto flex items-center justify-center">
              <CheckCircle2 size={28} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Report Successfully Submitted</h3>
              <p className="text-xs text-slate-500 mt-1">
                Your report has been securely registered in the Legal Metrology database.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-left text-xs space-y-2">
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500 font-medium">Tracking ID:</span>
                <span className="font-mono font-bold text-slate-900">{submittedReport.report_id}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500 font-medium">Status:</span>
                <span className="font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                  {submittedReport.status}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500 font-medium">Category:</span>
                <span className="font-semibold text-slate-800">{submittedReport.reason}</span>
              </div>
              {submittedReport.product_name && (
                <div className="flex justify-between border-b border-slate-200 pb-2">
                  <span className="text-slate-500 font-medium">Product:</span>
                  <span className="font-semibold text-slate-800">{submittedReport.product_name}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Filed On:</span>
                <span className="text-slate-700">
                  {new Date(submittedReport.created_at).toLocaleString()}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="w-full py-2.5 px-4 bg-slate-900 text-white rounded-lg text-sm font-semibold hover:bg-slate-800 transition-colors"
            >
              Done
            </button>
          </div>
        ) : (
          /* Submission Form */
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg text-xs bg-red-50 text-red-700 border border-red-200">
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Violation Category <span className="text-red-500">*</span>
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-blue-600"
              >
                {VIOLATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Product Name / Brand
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Takatak 100g"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Store / Retailer Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Connaught Place, Delhi"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Description of Violation <span className="text-red-500">*</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                required
                placeholder="Describe what you observed (e.g. price charged is higher than printed MRP, manufacturing date is smudged or missing, unit sale price missing)..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
              />
            </div>

            {inspectionId && (
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-[11px] text-slate-600 flex items-center justify-between">
                <span>Associated Inspection:</span>
                <span className="font-mono font-bold text-slate-800">{inspectionId}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleReset}
                disabled={loading}
                className="btn-solid-secondary px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn-solid-red px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 size={13} className="animate-spin" /> Submitting...
                  </>
                ) : (
                  "Submit Report"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
