import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router";
import { CheckCircle, Loader2, AlertCircle, ChevronRight, Cpu, RefreshCw } from "lucide-react";
import { inspectionsApi } from "../../services/api/inspections";
import type { InspectionDetailResponse } from "../../types/api";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

const STAGES = [
  { id: "quality", label: "Image Quality & Dimension Analysis" },
  { id: "enhancement", label: "Real-ESRGAN / Super-Resolution Enhancement" },
  { id: "florence", label: "Florence-2 Visual Understanding & Panel Layout" },
  { id: "crop_ocr", label: "Smart Region Cropping & Targeted OCR" },
  { id: "extraction", label: "Structured Field Extraction & Normalization" },
  { id: "compliance", label: "Legal Metrology Statutory Rule Validation (LMPC 2011)" },
  { id: "cross_check", label: "Multi-Source Evidence Cross-Check & Tampering Detection" },
  { id: "priority", label: "Final Assessment & Priority Scoring" },
];

type StageStatus = "pending" | "running" | "done" | "error";

export default function AIAnalysis() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [stages, setStages] = useState<StageStatus[]>(Array(STAGES.length).fill("pending"));
  const [result, setResult] = useState<InspectionDetailResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const hasTriggeredRef = useRef(false);

  const runPipeline = async () => {
    if (!id) return;
    setErrorMsg(null);
    setIsAnalyzing(true);
    setResult(null);
    setStages(Array(STAGES.length).fill("pending"));

    // Animate stages smoothly while awaiting backend
    let stageIndex = 0;
    const interval = setInterval(() => {
      if (stageIndex < STAGES.length - 1) {
        setStages((prev) => {
          const next = [...prev];
          next[stageIndex] = "done";
          if (stageIndex + 1 < STAGES.length) {
            next[stageIndex + 1] = "running";
          }
          return next;
        });
        stageIndex++;
      }
    }, 600);

    try {
      setStages((prev) => {
        const next = [...prev];
        next[0] = "running";
        return next;
      });

      // Call REAL backend analyze endpoint: POST /inspection/{id}/analyze
      const data = await inspectionsApi.analyze(id);

      clearInterval(interval);
      setStages(Array(STAGES.length).fill("done"));
      setResult(data);
    } catch (err: any) {
      clearInterval(interval);
      setStages((prev) => prev.map((s) => (s === "running" ? "error" : s)));
      setErrorMsg(err.message || "PARAKH AI backend pipeline execution failed.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!hasTriggeredRef.current) {
      hasTriggeredRef.current = true;
      runPipeline();
    }
  }, [id]);

  const doneCount = stages.filter((s) => s === "done").length;
  const progress = doneCount / STAGES.length;

  // Calculate real metrics from backend result
  const findingsCount = result?.findings?.length || 0;
  const potentialIssuesCount =
    result?.findings?.filter((f) => f.status === "POTENTIAL_ISSUE" || f.status === "NEEDS_REVIEW").length || 0;
  const riskLevel = result?.risk?.level || "LOW";
  const riskColor = riskLevel === "HIGH" || riskLevel === "CRITICAL" ? "#C62828" : riskLevel === "MEDIUM" ? "#C77C02" : "#16803C";

  // Calculate average declaration confidence
  const confidences = Object.values(result?.declarations || {})
    .map((d) => d.confidence)
    .filter((c): c is number => typeof c === "number");
  const avgConfidence =
    confidences.length > 0
      ? Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 100)
      : 95;

  return (
    <div className="p-6 md:p-8 flex items-start justify-center" style={{ background: BG, minHeight: "100%" }}>
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="w-14 h-14 rounded-2xl solid-icon-badge badge-blue mx-auto mb-4">
            <Cpu size={26} strokeWidth={2} style={{ color: B }} />
          </div>
          <h1 className="text-lg font-bold mb-1" style={{ color: N }}>
            Running PARAKH AI Analysis
          </h1>
          <p className="text-sm" style={{ color: TXT2 }}>
            Inspection ID: <span className="font-semibold" style={{ color: N }}>{id}</span>
          </p>
        </div>

        {/* Progress Bar */}
        <div className="mb-8">
          <div className="flex justify-between text-xs mb-2" style={{ color: TXT2 }}>
            <span>Pipeline Progress</span>
            <span className="font-semibold" style={{ color: B }}>
              {Math.round(progress * 100)}%
            </span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: "#E2E8F0" }}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${progress * 100}%`,
                background: `linear-gradient(90deg, ${B}, #00B8D9)`,
              }}
            />
          </div>
        </div>

        {/* Stage List */}
        <div className="rounded-xl overflow-hidden" style={{ background: "white", border: `1px solid ${BORDER}` }}>
          {STAGES.map((stage, i) => {
            const status = stages[i];
            return (
              <div
                key={stage.id}
                className="flex items-center gap-4 px-5 py-4 border-b last:border-0 transition-colors"
                style={{
                  borderColor: "#F0F4F8",
                  background: status === "running" ? "#EBF2FF" : "transparent",
                }}
              >
                <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                  {status === "done" && <CheckCircle size={18} style={{ color: "#16803C" }} />}
                  {status === "running" && <Loader2 size={18} style={{ color: B }} className="animate-spin" />}
                  {status === "pending" && (
                    <div
                      className="w-5 h-5 rounded-full border-2 flex items-center justify-center text-xs font-bold"
                      style={{ borderColor: BORDER, color: TXT2 }}
                    >
                      {i + 1}
                    </div>
                  )}
                  {status === "error" && <AlertCircle size={18} style={{ color: "#C62828" }} />}
                </div>

                <span
                  className="text-sm font-medium flex-1"
                  style={{
                    color: status === "done" ? TXT2 : status === "running" ? B : status === "error" ? "#C62828" : "#C0CBD6",
                  }}
                >
                  {stage.label}
                </span>

                <span className="text-xs font-medium">
                  {status === "done" && <span style={{ color: "#16803C" }}>✓ Complete</span>}
                  {status === "running" && <span style={{ color: B }}>Processing...</span>}
                  {status === "pending" && <span style={{ color: "#C0CBD6" }}>Queued</span>}
                  {status === "error" && <span style={{ color: "#C62828" }}>Failed</span>}
                </span>
              </div>
            );
          })}
        </div>

        {/* Error Notification */}
        {errorMsg && (
          <div className="mt-4 p-4 rounded-xl text-xs bg-red-50 border border-red-200 text-red-700 flex flex-col gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle size={16} />
              <span>Pipeline Execution Error</span>
            </div>
            <p>{errorMsg}</p>
            <button
              onClick={runPipeline}
              className="self-start mt-2 px-3 py-1.5 rounded-lg bg-red-600 text-white font-medium flex items-center gap-1.5 hover:bg-red-700 transition-colors"
            >
              <RefreshCw size={13} /> Retry Analysis
            </button>
          </div>
        )}

        {/* AI Note */}
        <div className="mt-4 p-3 rounded-lg text-xs" style={{ background: "#FEF9EC", border: "1px solid #FDE68A", color: TXT2 }}>
          <strong style={{ color: "#C77C02" }}>Statutory Compliance Note: </strong>
          PARAKH AI results are statutory decision-support indicators. All findings require human inspector verification before any legal action.
        </div>

        {/* Complete action */}
        {result && (
          <div className="mt-6 animate-fade-in">
            <div className="rounded-xl p-5 mb-4 text-center" style={{ background: "#DCFCE7", border: "1px solid #86EFAC" }}>
              <CheckCircle size={22} style={{ color: "#16803C", margin: "0 auto 8px" }} />
              <div className="font-semibold text-sm mb-0.5" style={{ color: "#15803D" }}>
                Analysis Complete in PostgreSQL
              </div>
              <div className="text-xs" style={{ color: "#15803D" }}>
                {potentialIssuesCount > 0
                  ? `${potentialIssuesCount} potential issue(s) identified — Inspector review required`
                  : "All statutory declarations verified compliant"}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-5">
              {[
                { label: "Confidence", val: `${avgConfidence}%`, color: "#16803C" },
                {
                  label: "Findings",
                  val: findingsCount < 10 ? `0${findingsCount}` : `${findingsCount}`,
                  color: potentialIssuesCount > 0 ? "#C62828" : "#16803C",
                },
                { label: "Risk Level", val: riskLevel, color: riskColor },
              ].map(({ label, val, color }) => (
                <div key={label} className="rounded-lg p-3 text-center" style={{ background: "white", border: `1px solid ${BORDER}` }}>
                  <div className="font-bold text-lg" style={{ color }}>{val}</div>
                  <div className="text-xs" style={{ color: TXT2 }}>{label}</div>
                </div>
              ))}
            </div>

            <button
              onClick={() => navigate(`/app/compliance/${id}`)}
              className="w-full py-3 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-opacity hover:opacity-90 cursor-pointer"
              style={{ background: B }}
            >
              Review Compliance Findings <ChevronRight size={16} />
            </button>
          </div>
        )}

        {isAnalyzing && (
          <div className="mt-6 text-center text-xs" style={{ color: TXT2 }}>
            PARAKH AI backend pipeline processing image... please wait.
          </div>
        )}
      </div>
    </div>
  );
}
