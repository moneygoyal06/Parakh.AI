import { useState, useEffect } from "react";
import { useParams, Link } from "react-router";
import {
  ArrowLeft,
  Download,
  Printer,
  Share2,
  CheckCircle,
  AlertTriangle,
  FileText,
  Shield,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { reportsApi } from "../../services/api/reports";
import type { ReportResponse } from "../../types/api";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

export default function InspectionReport() {
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchReport = async () => {
    if (!id) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await reportsApi.getReport(id);
      setReport(data);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load report from backend.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [id]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `PARAKH_Report_${report.report_metadata.inspection_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center gap-3" style={{ background: BG, minHeight: "100%" }}>
        <Loader2 size={32} className="animate-spin text-blue-600" />
        <span className="text-sm font-semibold text-slate-700">Generating compliance report from database...</span>
      </div>
    );
  }

  if (errorMsg || !report) {
    return (
      <div className="p-8 max-w-lg mx-auto" style={{ background: BG, minHeight: "100%" }}>
        <div className="solid-card rounded-2xl p-6 text-center space-y-4">
          <AlertCircle size={32} className="mx-auto text-red-600" />
          <h2 className="font-bold text-base text-slate-900">Report Unavailable</h2>
          <p className="text-xs text-slate-600">{errorMsg || "Inspection report not found."}</p>
          <button
            onClick={fetchReport}
            className="btn-primary px-4 py-2 text-xs flex items-center gap-2 mx-auto cursor-pointer"
          >
            <RefreshCw size={13} /> Retry Generating Report
          </button>
        </div>
      </div>
    );
  }

  const meta = report.report_metadata;
  const product = report.product_details;
  const declarations = report.statutory_declarations || {};
  const findings = report.findings_summary || [];
  const risk = report.risk_assessment || { score: 0, level: "LOW" };

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      <Link
        to={`/app/compliance/${id}`}
        className="inline-flex items-center gap-1 text-xs font-medium no-underline cursor-pointer"
        style={{ color: TXT2 }}
      >
        <ArrowLeft size={13} /> Compliance Results
      </Link>

      {/* Action bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: TXT2 }}>
            INSPECTION ASSESSMENT REPORT
          </div>
          <h1 className="text-xl font-bold" style={{ color: N }}>
            Official Statutory Record
          </h1>
          <p className="text-xs text-slate-500">Inspection ID: {meta.inspection_id} — Generated at {meta.generated_at}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="btn-secondary px-4 py-2 text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={14} /> Download JSON Artifact
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="btn-primary px-4 py-2 text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Printer size={14} /> Print / Save PDF
          </button>
        </div>
      </div>

      {/* Report Document Sheet */}
      <div className="max-w-3xl mx-auto solid-card rounded-2xl overflow-hidden shadow-lg border border-slate-200 bg-white">
        {/* Government Header */}
        <div className="px-8 py-6 border-b" style={{ borderColor: "#E2E8F0", background: N }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="text-white font-bold text-lg tracking-wider">PARAKH AI</div>
              <div className="pl-3 border-l border-white/20">
                <div className="text-white font-semibold text-xs">Official Statutory Inspection Record</div>
                <div className="text-xs text-blue-200">Legal Metrology Compliance & Assessment Platform</div>
              </div>
            </div>
            <div className="text-right text-xs text-blue-200 font-mono">
              <div>Ref: {meta.inspection_id}</div>
              <div>Status: {report.inspection_status}</div>
            </div>
          </div>
        </div>

        <div className="p-8 space-y-6">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-6 border-b border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 font-medium">Inspection Type</span>
              <div className="font-bold text-slate-900 mt-0.5">{meta.inspection_type}</div>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Location</span>
              <div className="font-bold text-slate-900 mt-0.5">{meta.location || "On-site"}</div>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Inspector ID</span>
              <div className="font-bold text-slate-900 mt-0.5">{meta.inspector_id || "101"}</div>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Review Status</span>
              <div className="font-bold text-emerald-700 mt-0.5">{report.inspector_review?.status || "COMPLETED"}</div>
            </div>
          </div>

          {/* Product Details */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              1. Product & Package Details
            </h2>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-slate-500">Product Name</span>
                <div className="font-bold text-slate-900 mt-0.5">{product?.name || "Packaged Food / Commodity"}</div>
              </div>
              <div>
                <span className="text-slate-500">Declared Category</span>
                <div className="font-bold text-slate-900 mt-0.5">{product?.category || "Standard Package"}</div>
              </div>
              <div>
                <span className="text-slate-500">Declared Net Quantity</span>
                <div className="font-bold text-slate-900 mt-0.5">{product?.pack_size || declarations.net_quantity?.value || "N/A"}</div>
              </div>
            </div>
          </div>

          {/* Statutory Declarations */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              2. Mandatory Statutory Declarations
            </h2>
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-3">Statutory Field</th>
                    <th className="p-3">Extracted Value</th>
                    <th className="p-3 text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {Object.entries(declarations).map(([field, decl]) => (
                    <tr key={field} className="hover:bg-slate-50/50">
                      <td className="p-3 font-semibold text-slate-800 capitalize">{field.replace(/_/g, " ")}</td>
                      <td className="p-3 text-slate-700">{decl.value || "Not Detected"}</td>
                      <td className="p-3 text-right font-mono font-medium">
                        {typeof decl.confidence === "number" ? `${Math.round(decl.confidence * 100)}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Compliance Findings & Inspector Determinations */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              3. Statutory Findings & Inspector Decisions ({findings.length})
            </h2>
            {findings.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                No non-compliances detected. All statutory declarations verified.
              </div>
            ) : (
              <div className="space-y-3">
                {findings.map((f) => (
                  <div key={f.finding_id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 capitalize">
                        {f.field.replace(/_/g, " ")} — #{f.finding_id}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-500">{f.rule_reference}</span>
                        <span
                          className={`font-bold px-2 py-0.5 rounded-full ${
                            f.status === "POTENTIAL_ISSUE" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {f.status}
                        </span>
                      </div>
                    </div>
                    <p className="text-slate-600">{f.reason}</p>
                    {f.decisions && f.decisions.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-blue-900 font-semibold">
                        <span>Inspector Decision: {f.decisions[f.decisions.length - 1].decision}</span>
                        {f.decisions[f.decisions.length - 1].note && (
                          <span className="text-slate-600 font-normal italic">
                            "{f.decisions[f.decisions.length - 1].note}"
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Risk Summary */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              4. Prototype Risk Determination
            </h2>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-500">Assessed Risk Score</span>
                <div className="text-2xl font-bold text-slate-900 mt-0.5">{risk.score} / 100</div>
              </div>
              <div className="text-right">
                <span className="text-slate-500">Risk Severity Level</span>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{risk.level}</div>
              </div>
            </div>
          </div>

          {/* Footer signature line */}
          <div className="pt-8 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <div>PARAKH AI Platform — Legal Metrology Compliance</div>
            <div>Digitally verified by Inspector ID {meta.inspector_id || 101}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
