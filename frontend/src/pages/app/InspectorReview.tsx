import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  Shield,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { inspectionsApi } from "../../services/api/inspections";
import { findingsApi } from "../../services/api/findings";
import type { InspectionDetailResponse, BackendFinding } from "../../types/api";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

type DecisionType = "VERIFIED" | "REJECTED" | "FALSE_POSITIVE" | "NEEDS_FURTHER_REVIEW";

function DecisionButton({
  value,
  current,
  onSelect,
  icon: Icon,
  label,
  desc,
  color,
  bg,
}: {
  value: DecisionType;
  current?: string;
  onSelect: (v: DecisionType) => void;
  icon: any;
  label: string;
  desc: string;
  color: string;
  bg: string;
}) {
  const active = current === value;
  return (
    <button
      type="button"
      onClick={() => onSelect(value)}
      className="w-full flex items-start gap-3 p-4 rounded-xl border-2 text-left transition-all duration-150 cursor-pointer hover:shadow-sm active:scale-[0.99]"
      style={{
        borderColor: active ? color : "#CBD5E1",
        background: active ? bg : "white",
        boxShadow: active
          ? `inset 0 1px 0 #FFFFFF, 0 2px 8px ${color}22`
          : "inset 0 1px 0 #FFFFFF, 0 1px 2px rgba(10,37,64,0.04)",
      }}
    >
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
        style={{
          background: active ? color : "#F1F5F9",
          border: `1px solid ${active ? color : "#CBD5E1"}`,
        }}
      >
        <Icon size={15} style={{ color: active ? "white" : "#64748B" }} />
      </div>
      <div>
        <div className="font-bold text-sm" style={{ color: active ? color : TXT }}>
          {label}
        </div>
        <div className="text-xs mt-0.5 font-medium" style={{ color: TXT2 }}>
          {desc}
        </div>
      </div>
    </button>
  );
}

export default function InspectorReview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [inspection, setInspection] = useState<InspectionDetailResponse | null>(null);
  const [decisions, setDecisions] = useState<Record<string, DecisionType>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setIsLoading(true);
    inspectionsApi
      .getById(id)
      .then((data) => {
        setInspection(data);
        // Pre-populate any existing decisions from PostgreSQL
        const initialDecisions: Record<string, DecisionType> = {};
        const initialNotes: Record<string, string> = {};
        data.findings.forEach((f) => {
          if (f.decisions && f.decisions.length > 0) {
            const last = f.decisions[f.decisions.length - 1];
            initialDecisions[f.finding_id] = last.decision as DecisionType;
            if (last.note) initialNotes[f.finding_id] = last.note;
          }
        });
        setDecisions(initialDecisions);
        setNotes(initialNotes);
      })
      .catch((err) => setErrorMsg(err.message || "Failed to load findings."))
      .finally(() => setIsLoading(false));
  }, [id]);

  const handleSubmitAll = async () => {
    if (!id || !inspection) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      // Submit each decision to POST /finding/{id}/verify
      for (const f of inspection.findings) {
        const decision = decisions[f.finding_id] || "VERIFIED";
        const note = notes[f.finding_id] || undefined;
        await findingsApi.verify(f.finding_id, {
          inspector_id: 101,
          decision,
          note,
        });
      }

      setSubmitted(true);
      setTimeout(() => {
        navigate(`/app/report/${id}`);
      }, 1200);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to persist inspector decisions in PostgreSQL.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center gap-3" style={{ background: BG, minHeight: "100%" }}>
        <Loader2 size={32} className="animate-spin text-blue-600" />
        <span className="text-sm font-semibold text-slate-700">Loading findings for review...</span>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="p-8 flex items-center justify-center" style={{ minHeight: "100%", background: BG }}>
        <div className="text-center solid-card p-8 rounded-2xl max-w-sm">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 bg-emerald-100">
            <CheckCircle size={28} className="text-emerald-700" />
          </div>
          <h2 className="text-lg font-bold mb-2 text-slate-900">Decisions Saved in PostgreSQL</h2>
          <p className="text-xs text-slate-600 mb-4">Inspection status marked as VERIFIED. Redirecting to official report...</p>
          <Loader2 size={18} className="animate-spin mx-auto text-blue-600" />
        </div>
      </div>
    );
  }

  if (errorMsg || !inspection) {
    return (
      <div className="p-8 max-w-lg mx-auto" style={{ background: BG, minHeight: "100%" }}>
        <div className="solid-card rounded-2xl p-6 text-center space-y-4">
          <AlertCircle size={32} className="mx-auto text-red-600" />
          <h2 className="font-bold text-base text-slate-900">Unable to Load Review</h2>
          <p className="text-xs text-slate-600">{errorMsg || "Inspection not found."}</p>
          <Link to={`/app/compliance/${id}`} className="btn-primary px-4 py-2 text-xs inline-block no-underline">
            Back to Compliance
          </Link>
        </div>
      </div>
    );
  }

  const findings: BackendFinding[] = inspection.findings || [];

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
          INSPECTOR REVIEW
        </div>
        <h1 className="text-xl font-bold mb-1" style={{ color: N }}>
          Human-in-the-Loop Statutory Verification
        </h1>
        <p className="text-sm" style={{ color: TXT2 }}>
          ID: {inspection.inspection_id} — {inspection.product?.name || "Packaged Commodity"}
        </p>
      </div>

      <div className="solid-card rounded-2xl p-4 flex items-center gap-3 bg-blue-50 border border-blue-200">
        <Shield size={20} className="text-blue-700 flex-shrink-0" />
        <div className="text-xs text-blue-900">
          <strong>Official Duty Notice:</strong> Under Legal Metrology statutory rules, AI outputs are
          strictly advisory. Your verification decisions here represent the official legal determination.
        </div>
      </div>

      {findings.length === 0 ? (
        <div className="solid-card rounded-2xl p-10 text-center space-y-3">
          <CheckCircle size={32} className="mx-auto text-emerald-600" />
          <h3 className="font-bold text-base text-slate-900">No Pending Issues to Review</h3>
          <p className="text-xs text-slate-600">All declarations were extracted and verified compliant.</p>
          <Link to={`/app/report/${id}`} className="btn-primary px-4 py-2 text-xs inline-block no-underline">
            View Assessment Report
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {findings.map((f, idx) => {
            const currentDecision = decisions[f.finding_id] || "VERIFIED";
            const currentNote = notes[f.finding_id] || "";

            return (
              <div key={f.finding_id} className="solid-card rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: "#E2E8F0" }}>
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-700">
                      {idx + 1}
                    </span>
                    <h2 className="font-bold text-sm text-slate-900 capitalize">
                      {f.field.replace(/_/g, " ")} — Finding #{f.finding_id}
                    </h2>
                  </div>
                  <span className="text-xs font-mono font-semibold text-slate-500">
                    Rule: {f.rule_reference || "PCR-Rule-6(1)"}
                  </span>
                </div>

                <div className="text-xs p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                  <strong>AI Evaluator Note: </strong>
                  {f.reason || "Field requires statutory confirmation."} (Severity: {f.severity})
                </div>

                <div className="grid md:grid-cols-2 gap-3 pt-2">
                  <DecisionButton
                    value="VERIFIED"
                    current={currentDecision}
                    onSelect={(v) => setDecisions((p) => ({ ...p, [f.finding_id]: v }))}
                    icon={CheckCircle}
                    label="Confirm Statutory Issue"
                    desc="Inspector verifies anomaly is present on physical package."
                    color="#C62828"
                    bg="#FEF2F2"
                  />
                  <DecisionButton
                    value="REJECTED"
                    current={currentDecision}
                    onSelect={(v) => setDecisions((p) => ({ ...p, [f.finding_id]: v }))}
                    icon={XCircle}
                    label="Reject / False Positive"
                    desc="Declaration exists and complies on actual physical package."
                    color="#16803C"
                    bg="#F0FDF4"
                  />
                  <DecisionButton
                    value="NEEDS_FURTHER_REVIEW"
                    current={currentDecision}
                    onSelect={(v) => setDecisions((p) => ({ ...p, [f.finding_id]: v }))}
                    icon={Clock}
                    label="Needs Laboratory / Legal Audit"
                    desc="Requires standard laboratory weight check or legal inquiry."
                    color="#C77C02"
                    bg="#FFFBEB"
                  />
                </div>

                <div className="pt-2">
                  <label className="block text-xs font-semibold mb-1 text-slate-700">
                    Inspector Statutory Observation / Note
                  </label>
                  <textarea
                    rows={2}
                    value={currentNote}
                    onChange={(e) =>
                      setNotes((p) => ({ ...p, [f.finding_id]: e.target.value }))
                    }
                    placeholder="Enter observation notes for official audit trail..."
                    className="w-full text-xs p-2.5 rounded-lg border outline-none font-medium"
                    style={{ borderColor: BORDER, color: TXT, resize: "none" }}
                  />
                </div>
              </div>
            );
          })}

          <div className="pt-4 flex justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmitAll}
              className="btn-primary px-8 py-3 text-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Submitting to PostgreSQL...</span>
                </>
              ) : (
                <>
                  <Shield size={16} />
                  <span>Submit All Decisions & Finalize</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
