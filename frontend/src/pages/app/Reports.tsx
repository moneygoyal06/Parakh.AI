import { useState, useEffect } from "react";
import { Link } from "react-router";
import { FileText, Download, Printer, Eye, RefreshCw } from "lucide-react";
import { inspectionsApi, reportsApi } from "../../services/api";
import type { InspectionSummaryResponse } from "../../types/api";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

const REPORT_TYPES = [
  { id: "inspection", label: "Inspection Reports", desc: "Individual inspection records with findings and decisions" },
  { id: "risk", label: "Risk Reports", desc: "High-risk inspection flagging and prioritization" },
  { id: "verified", label: "Verified Reports", desc: "Formally reviewed and signed off inspections" },
];

export default function Reports() {
  const [activeType, setActiveType] = useState("inspection");
  const [inspections, setInspections] = useState<InspectionSummaryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await inspectionsApi.getAll(0, 100);
      setInspections(data);
    } catch (err: any) {
      setError(err.message || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredInspections = inspections.filter(ins => {
    if (activeType === "risk") return ins.risk_level === "HIGH";
    if (activeType === "verified") return ins.status === "VERIFIED" || ins.review_status === "COMPLETED";
    return true;
  });

  const handleDownloadReport = async (inspectionId: string) => {
    try {
      const report = await reportsApi.getReport(inspectionId);
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `PARAKH_Report_${inspectionId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert("Failed to download report: " + (err.message || "Unknown error"));
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold mb-1" style={{ color: N }}>Reports Center</h1>
          <p className="text-sm" style={{ color: TXT2 }}>Inspection reports, statutory findings, and official audit records</p>
        </div>
        <button
          onClick={loadData}
          className="p-2.5 rounded-lg border bg-white hover:bg-gray-50 transition-colors"
          style={{ borderColor: BORDER, color: TXT2 }}
          title="Refresh"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl text-sm font-medium bg-red-50 text-red-700 border border-red-200">
          {error}
        </div>
      )}

      <div className="grid md:grid-cols-4 gap-6">
        {/* Report type selector */}
        <div className="md:col-span-1">
          <div className="solid-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b text-xs font-bold uppercase tracking-wider" style={{ borderColor: "#E2E8F0", color: TXT2, background: "#F8FAFC" }}>
              REPORT CATEGORIES
            </div>
            {REPORT_TYPES.map(type => {
              const count = type.id === "risk"
                ? inspections.filter(i => i.risk_level === "HIGH").length
                : type.id === "verified"
                ? inspections.filter(i => i.status === "VERIFIED" || i.review_status === "COMPLETED").length
                : inspections.length;
              return (
                <button
                  key={type.id}
                  onClick={() => setActiveType(type.id)}
                  className="w-full px-4 py-3 border-b text-left transition-colors hover:bg-blue-50 last:border-0"
                  style={{
                    borderColor: "#F0F4F8",
                    background: activeType === type.id ? "#EFF6FF" : "white",
                  }}
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-xs font-semibold" style={{ color: activeType === type.id ? B : TXT }}>
                      {type.label}
                    </span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${activeType === type.id ? "pill-blue" : "solid-tag"}`}>
                      {count}
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: TXT2 }}>{type.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Report list */}
        <div className="md:col-span-3 space-y-4">
          <div className="space-y-3">
            {loading ? (
              <div className="solid-card rounded-2xl p-8 text-center text-xs text-gray-500">
                <div className="inline-block w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
                Loading reports from backend...
              </div>
            ) : filteredInspections.length === 0 ? (
              <div className="solid-card rounded-2xl p-8 text-center text-sm text-gray-500">
                No reports found in this category.
              </div>
            ) : (
              filteredInspections.map((ins) => {
                const dateStr = ins.created_at ? new Date(ins.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Today";
                return (
                  <div key={ins.inspection_id} className="solid-card rounded-2xl p-4 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 solid-icon-badge badge-blue flex-shrink-0">
                        <FileText size={18} strokeWidth={2} style={{ color: B }} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-sm font-semibold" style={{ color: TXT }}>{ins.product_name || "Packaged Commodity"}</span>
                          <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${ins.risk_level === "HIGH" ? "pill-high" : ins.risk_level === "MEDIUM" ? "pill-medium" : "pill-low"}`}>
                            {ins.risk_level || "LOW"}
                          </span>
                        </div>
                        <div className="text-xs" style={{ color: TXT2 }}>
                          {ins.inspection_id} &bull; {ins.category || "General"} &bull; {dateStr}
                        </div>
                        <div className="text-xs mt-1" style={{ color: ins.findings_count > 0 ? "#C62828" : "#16803C" }}>
                          {ins.findings_count > 0 ? `${ins.findings_count} Finding(s)` : "Fully Compliant"}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Link
                        to={`/app/report/${ins.inspection_id}`}
                        className="p-1.5 rounded border no-underline transition-colors hover:bg-blue-50"
                        style={{ borderColor: BORDER, color: B }}
                        title="View Report"
                      >
                        <Eye size={13} />
                      </Link>
                      <button
                        onClick={() => handleDownloadReport(ins.inspection_id)}
                        className="p-1.5 rounded border transition-colors hover:bg-gray-50 cursor-pointer"
                        style={{ borderColor: BORDER, color: TXT2 }}
                        title="Download JSON Report"
                      >
                        <Download size={13} />
                      </button>
                      <Link
                        to={`/app/report/${ins.inspection_id}`}
                        className="p-1.5 rounded border transition-colors hover:bg-gray-50 no-underline"
                        style={{ borderColor: BORDER, color: TXT2 }}
                        title="Print"
                      >
                        <Printer size={13} />
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
