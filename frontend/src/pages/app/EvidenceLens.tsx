import { useState, useEffect } from "react";
import { useParams, Link, useSearchParams } from "react-router";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ArrowLeft,
  AlertTriangle,
  CheckCircle,
  Loader2,
  AlertCircle,
  Crop,
  Shield,
  Camera,
} from "lucide-react";
import { inspectionsApi } from "../../services/api/inspections";
import { findingsApi } from "../../services/api/findings";
import { apiClient } from "../../services/api/client";
import type { InspectionDetailResponse, BackendFinding, BackendEvidence } from "../../types/api";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

export default function EvidenceLens() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const initialFindingId = searchParams.get("finding") || "";

  const [inspection, setInspection] = useState<InspectionDetailResponse | null>(null);
  const [selectedFindingId, setSelectedFindingId] = useState<string>(initialFindingId);
  const [zoom, setZoom] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const fetchInspection = async () => {
    if (!id) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await inspectionsApi.getById(id);
      setInspection(data);
      if (!selectedFindingId && data.findings?.length > 0) {
        setSelectedFindingId(data.findings[0].finding_id);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load evidence details from backend.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchInspection();
  }, [id]);

  const findings: BackendFinding[] = inspection?.findings || [];
  const evidenceList: BackendEvidence[] = inspection?.evidence || [];

  const activeFinding = findings.find((f) => f.finding_id === selectedFindingId) || findings[0];
  const activeEvidence = evidenceList.find((e) => e.finding_id === activeFinding?.finding_id);
  const activeImage = inspection?.images?.find((img) => img.id === activeEvidence?.image_id);
  const activeAngle = activeFinding?.image_type || activeImage?.image_type || "";

  const handleDecision = async (decision: string) => {
    if (!activeFinding) return;
    setIsVerifying(true);
    try {
      await findingsApi.verify(activeFinding.finding_id, {
        inspector_id: 101,
        decision,
      });
      await fetchInspection();
    } catch (err: any) {
      alert(err.message || "Failed to submit inspector decision.");
    } finally {
      setIsVerifying(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center gap-3" style={{ background: BG, minHeight: "100%" }}>
        <Loader2 size={32} className="animate-spin text-blue-600" />
        <span className="text-sm font-semibold text-slate-700">Loading evidence regions from server...</span>
      </div>
    );
  }

  if (errorMsg || !inspection) {
    return (
      <div className="p-8 max-w-lg mx-auto" style={{ background: BG, minHeight: "100%" }}>
        <div className="solid-card rounded-2xl p-6 text-center space-y-4">
          <AlertCircle size={32} className="mx-auto text-red-600" />
          <h2 className="font-bold text-base text-slate-900">Evidence Not Available</h2>
          <p className="text-xs text-slate-600">{errorMsg || "Inspection not found."}</p>
          <Link to={`/app/compliance/${id}`} className="btn-primary px-4 py-2 text-xs inline-block no-underline">
            Back to Compliance
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      {/* Back */}
      <Link
        to={`/app/compliance/${id}`}
        className="inline-flex items-center gap-1 text-xs font-medium no-underline cursor-pointer"
        style={{ color: TXT2 }}
      >
        <ArrowLeft size={13} /> Compliance Results
      </Link>

      {/* Header */}
      <div>
        <div className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: B }}>
          EVIDENCE LENS
        </div>
        <h1 className="text-xl font-bold" style={{ color: N }}>
          Visual Evidence Review
        </h1>
        <p className="text-sm mt-0.5" style={{ color: TXT2 }}>
          ID: {inspection.inspection_id} — {inspection.product?.name || "Packaged Commodity"}
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Evidence Viewer */}
        <div className="md:col-span-2 space-y-4">
          <div className="rounded-xl overflow-hidden" style={{ background: "white", border: `1px solid ${BORDER}` }}>
            {/* Toolbar */}
            <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: BORDER, background: BG }}>
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: TXT }}>
                <Crop size={14} className="text-blue-600" />
                <span>
                  Region for:{" "}
                  <strong className="capitalize text-slate-900">
                    {activeFinding ? activeFinding.field.replace(/_/g, " ") : "Finding"}
                  </strong>
                </span>
                {activeAngle && (
                  <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded uppercase ml-1">
                    {activeAngle} Panel
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  className="p-1.5 rounded hover:bg-gray-100 transition-colors cursor-pointer"
                  style={{ color: TXT2 }}
                  title="Zoom out"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="text-xs font-medium px-2 py-0.5 rounded" style={{ background: "#EBF2FF", color: B }}>
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                  className="p-1.5 rounded hover:bg-gray-100 transition-colors cursor-pointer"
                  style={{ color: TXT2 }}
                  title="Zoom in"
                >
                  <ZoomIn size={14} />
                </button>
                <button
                  onClick={() => setZoom(1)}
                  className="p-1.5 rounded hover:bg-gray-100 transition-colors cursor-pointer"
                  style={{ color: TXT2 }}
                  title="Reset zoom"
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            </div>

            {/* Canvas */}
            <div
              className="overflow-hidden relative flex items-center justify-center p-6"
              style={{ minHeight: "380px", background: "#0F1923" }}
            >
              {activeEvidence && activeEvidence.crop_path ? (
                <div
                  className="transition-transform duration-200 ease-out"
                  style={{ transform: `scale(${zoom})`, transformOrigin: "center center" }}
                >
                  <div className="relative rounded-lg overflow-hidden border-2 border-emerald-400 shadow-2xl bg-black">
                    <img
                      src={apiClient.getStorageUrl(activeEvidence.crop_path)}
                      alt="Evidence Crop"
                      className="max-h-80 max-w-full object-contain"
                    />
                    <div className="absolute top-2 left-2 bg-emerald-700/90 text-white text-xs px-2 py-0.5 rounded font-mono flex items-center gap-2">
                      <span>BBox: [{activeEvidence.bbox.join(", ")}]</span>
                      {activeAngle && <span className="bg-emerald-900/80 px-1 rounded uppercase font-sans font-bold">{activeAngle}</span>}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center p-8 space-y-2 text-slate-400">
                  <Crop size={36} className="mx-auto text-slate-500 opacity-60" />
                  <div className="text-sm font-semibold text-slate-200">No Direct Crop Region for this Finding</div>
                  <div className="text-xs max-w-sm">
                    This declaration was analyzed across the full package panel. You may review the primary uploaded package images below.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* All Packaging Angles Gallery */}
          {inspection?.images && inspection.images.length > 0 && (
            <div className="solid-card rounded-2xl p-4 space-y-3 bg-white border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Camera size={14} className="text-blue-600" />
                  All Packaging Angles ({inspection.images.length})
                </span>
                <span className="text-[11px] text-slate-500">
                  Captured faces analyzed by AI
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {inspection.images.map((img, idx) => (
                  <div
                    key={img.image_id || idx}
                    className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-square flex items-center justify-center shadow-sm"
                  >
                    <img
                      src={apiClient.getStorageUrl(img.file_name?.includes("storage") ? img.file_name : `storage/images/${img.file_name}`)}
                      alt={img.image_type}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-1.5 left-1.5 bg-black/75 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded uppercase backdrop-blur-sm">
                      {img.image_type}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Inspector verification bar */}
          {activeFinding && (
            <div className="solid-card rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Shield size={16} className="text-blue-600" />
                <span>Verify Finding #{activeFinding.finding_id}:</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isVerifying}
                  onClick={() => handleDecision("VERIFIED")}
                  className="btn-primary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle size={12} /> Confirm Issue
                </button>
                <button
                  type="button"
                  disabled={isVerifying}
                  onClick={() => handleDecision("REJECTED")}
                  className="btn-secondary px-3 py-1.5 text-xs cursor-pointer disabled:opacity-50"
                >
                  Reject / False Positive
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right — Finding Selector List */}
        <div className="space-y-4">
          <div className="text-xs font-semibold" style={{ color: TXT }}>
            Findings in this Inspection ({findings.length})
          </div>
          <div className="space-y-2">
            {findings.map((f) => {
              const isSelected = f.finding_id === activeFinding?.finding_id;
              const hasCrop = evidenceList.some((e) => e.finding_id === f.finding_id);
              return (
                <div
                  key={f.finding_id}
                  onClick={() => setSelectedFindingId(f.finding_id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${
                    isSelected ? "ring-2 ring-blue-500 border-transparent bg-blue-50/40" : "bg-white hover:bg-slate-50"
                  }`}
                  style={{ borderColor: isSelected ? B : BORDER }}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-slate-900 capitalize">
                      {f.field.replace(/_/g, " ")}
                    </span>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        f.status === "POTENTIAL_ISSUE"
                          ? "bg-red-100 text-red-700"
                          : f.status === "PASS"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {f.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">{f.reason || "Rule evaluation."}</p>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                    <span>Severity: {f.severity}</span>
                    <span className="text-blue-600 font-medium">{hasCrop ? "Crop available" : "Full panel"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
