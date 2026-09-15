import { useState, useEffect } from "react";
import { useParams, Link } from "react-router";
import {
  ArrowLeft,
  ChevronRight,
  Shield,
  AlertTriangle,
  CheckCircle,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { inspectionsApi } from "../../services/api/inspections";
import type { InspectionDetailResponse, BackendRisk } from "../../types/api";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

function RiskGauge({ score, level }: { score: number; level: string }) {
  const colorMap: Record<string, string> = {
    CRITICAL: "#C62828",
    HIGH: "#C62828",
    MEDIUM: "#C77C02",
    LOW: "#16803C",
  };
  const color = colorMap[level] || "#16803C";
  const circumference = 2 * Math.PI * 42;
  const offset = circumference - (circumference * score) / 100;

  return (
    <div className="relative w-40 h-40 mx-auto">
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r="42" fill="none" stroke="#F0F4F8" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-1000"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-bold text-4xl leading-none" style={{ color: TXT }}>
          {score}
        </span>
        <span className="font-bold text-sm" style={{ color }}>
          {level}
        </span>
        <span className="text-xs" style={{ color: TXT2 }}>
          Risk Score
        </span>
      </div>
    </div>
  );
}

export default function RiskAssessment() {
  const { id } = useParams<{ id: string }>();
  const [inspection, setInspection] = useState<InspectionDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setIsLoading(true);
    inspectionsApi
      .getById(id)
      .then(setInspection)
      .catch((err) => setErrorMsg(err.message || "Failed to load risk assessment."))
      .finally(() => setIsLoading(false));
  }, [id]);

  if (isLoading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center gap-3" style={{ background: BG, minHeight: "100%" }}>
        <Loader2 size={32} className="animate-spin text-blue-600" />
        <span className="text-sm font-semibold text-slate-700">Calculating risk metrics from PostgreSQL...</span>
      </div>
    );
  }

  if (errorMsg || !inspection) {
    return (
      <div className="p-8 max-w-lg mx-auto" style={{ background: BG, minHeight: "100%" }}>
        <div className="solid-card rounded-2xl p-6 text-center space-y-4">
          <AlertCircle size={32} className="mx-auto text-red-600" />
          <h2 className="font-bold text-base text-slate-900">Risk Assessment Unavailable</h2>
          <p className="text-xs text-slate-600">{errorMsg || "Inspection not found."}</p>
          <Link to={`/app/compliance/${id}`} className="btn-primary px-4 py-2 text-xs inline-block no-underline">
            Back to Compliance
          </Link>
        </div>
      </div>
    );
  }

  const risk = inspection.risk || { score: 0, level: "LOW" };
  const findings = inspection.findings || [];

  const potentialIssues = findings.filter((f) => f.status === "POTENTIAL_ISSUE");
  const needsReview = findings.filter((f) => f.status === "NEEDS_REVIEW");
  const compliantCount = findings.filter((f) => f.status === "PASS" || f.status === "CLEAR").length;

  const levelConfig: Record<string, { bg: string; color: string; border: string; desc: string }> = {
    CRITICAL: {
      bg: "#FEF2F2",
      color: "#C62828",
      border: "#FECACA",
      desc: "Immediate statutory inspector intervention required. Severe statutory declaration omissions detected.",
    },
    HIGH: {
      bg: "#FEF2F2",
      color: "#C62828",
      border: "#FECACA",
      desc: "Priority inspector review required. Potential significant statutory declaration non-compliances detected.",
    },
    MEDIUM: {
      bg: "#FFFBEB",
      color: "#C77C02",
      border: "#FDE68A",
      desc: "Inspector review recommended. One or more statutory declarations require visual manual verification.",
    },
    LOW: {
      bg: "#F0FDF4",
      color: "#16803C",
      border: "#86EFAC",
      desc: "Routine compliance detected. Statutory declarations verified with high confidence.",
    },
  };

  const lc = levelConfig[risk.level] || levelConfig["LOW"];

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      <Link
        to={`/app/compliance/${id}`}
        className="inline-flex items-center gap-1 text-xs font-medium no-underline cursor-pointer"
        style={{ color: TXT2 }}
      >
        <ArrowLeft size={13} /> Compliance Results
      </Link>

      <div>
        <div className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: TXT2 }}>
          RISK ASSESSMENT
        </div>
        <h1 className="text-xl font-bold mb-1" style={{ color: N }}>
          Inspection Risk Analysis
        </h1>
        <p className="text-sm" style={{ color: TXT2 }}>
          ID: {inspection.inspection_id} — {inspection.product?.name || "Packaged Commodity"}
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Risk Score Card */}
        <div className="md:col-span-1">
          <div className="solid-card rounded-2xl p-6 text-center">
            <div className="text-xs font-bold uppercase tracking-wider mb-5" style={{ color: TXT2 }}>
              INSPECTION RISK SCORE
            </div>
            <RiskGauge score={risk.score} level={risk.level} />

            <div
              className="mt-5 p-3 rounded-xl text-sm font-bold"
              style={{ background: lc.bg, color: lc.color, border: `1px solid ${lc.border}` }}
            >
              {risk.level} RISK LEVEL
            </div>
            <p className="mt-2 text-xs leading-relaxed" style={{ color: TXT2 }}>
              {lc.desc}
            </p>

            <div className="mt-6 pt-4 border-t flex flex-col gap-2" style={{ borderColor: "#E2E8F0" }}>
              <Link
                to={`/app/review/${id}`}
                className="btn-primary w-full py-2 text-xs flex items-center justify-center gap-1.5 no-underline"
              >
                <Shield size={13} /> Proceed to Review Findings
              </Link>
            </div>
          </div>
        </div>

        {/* Risk Breakdown & Factors */}
        <div className="md:col-span-2 space-y-6">
          <div className="solid-card rounded-2xl p-6">
            <h2 className="font-semibold text-sm mb-4" style={{ color: N }}>
              Risk Metrics Breakdown
            </h2>
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 rounded-xl text-center bg-red-50 border border-red-200">
                <div className="text-2xl font-bold text-red-700">{potentialIssues.length}</div>
                <div className="text-xs font-semibold text-red-800 mt-1">Potential Issues</div>
              </div>
              <div className="p-4 rounded-xl text-center bg-amber-50 border border-amber-200">
                <div className="text-2xl font-bold text-amber-700">{needsReview.length}</div>
                <div className="text-xs font-semibold text-amber-800 mt-1">Review Required</div>
              </div>
              <div className="p-4 rounded-xl text-center bg-emerald-50 border border-emerald-200">
                <div className="text-2xl font-bold text-emerald-700">{compliantCount}</div>
                <div className="text-xs font-semibold text-emerald-800 mt-1">Compliant Checks</div>
              </div>
            </div>
          </div>

          <div className="solid-card rounded-2xl p-6">
            <h2 className="font-semibold text-sm mb-3" style={{ color: N }}>
              Detected Statutory Risk Factors ({findings.length})
            </h2>
            {findings.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">
                No negative risk factors detected. Package meets statutory declarations.
              </div>
            ) : (
              <div className="space-y-2">
                {findings.map((f) => (
                  <div
                    key={f.finding_id}
                    className="p-3 rounded-xl border flex items-start justify-between gap-3 text-xs"
                    style={{ borderColor: BORDER, background: "#F8FAFC" }}
                  >
                    <div className="flex items-start gap-2.5">
                      {f.status === "POTENTIAL_ISSUE" ? (
                        <AlertTriangle size={15} className="text-red-600 mt-0.5 flex-shrink-0" />
                      ) : (
                        <CheckCircle size={15} className="text-emerald-600 mt-0.5 flex-shrink-0" />
                      )}
                      <div>
                        <div className="font-semibold text-slate-800 capitalize">
                          {f.field.replace(/_/g, " ")} — {f.status.replace(/_/g, " ")}
                        </div>
                        <div className="text-slate-600 mt-0.5">{f.reason}</div>
                      </div>
                    </div>
                    <span className="font-bold text-slate-500 flex-shrink-0">{f.severity}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
