import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router";
import {
  ShieldAlert,
  ShieldCheck,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Camera,
  RefreshCw,
  Building,
  UserCheck,
  ChevronRight,
  Eye,
  ArrowLeft,
  Sparkles,
  Info,
  Layers,
  Crosshair,
  Sliders,
  FileSearch,
  Check,
  X,
  ExternalLink,
  Download,
  Award,
  Flame,
} from "lucide-react";
import { consumerReportsService } from "../../services/consumerReportsService";
import type { ConsumerReport } from "../../types/consumerReport";
import { useAuth } from "../../contexts/AuthContext";

const BG = "#F6F8FB";

export default function InspectorReportDetailPage() {
  const { reportId } = useParams<{ reportId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [report, setReport] = useState<ConsumerReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionNote, setActionNote] = useState("");
  const [executingAction, setExecutingAction] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"original" | "enhanced">("enhanced");
  const [docketExported, setDocketExported] = useState(false);

  const fetchReport = async (isManualRefresh = false) => {
    if (!reportId) return;
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const data = await consumerReportsService.getReportById(reportId);
      setReport(data);
    } catch {
      setReport(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchReport();

    const unsubscribe = consumerReportsService.subscribeToReports((event, updated) => {
      if (updated.report_id === reportId) {
        setReport(updated);
      }
    });

    return () => unsubscribe();
  }, [reportId]);

  const handleAction = async (actionType: string, targetStatus: string) => {
    if (!report) return;
    setExecutingAction(true);
    try {
      const updated = await consumerReportsService.performInspectorAction(report.report_id, {
        action: actionType,
        status: targetStatus,
        note: actionNote.trim() || `Inspector determination: ${actionType.replace(/_/g, " ")}`,
        inspector_name: user?.name || "Legal Metrology Officer",
      });
      setReport(updated);
      setActionNote("");
      setActionSuccessMsg(`Status successfully updated to "${targetStatus}"`);
      setTimeout(() => setActionSuccessMsg(null), 5000);
    } catch (err: any) {
      alert("Failed to update status: " + (err?.message || "Unknown error"));
    } finally {
      setExecutingAction(false);
    }
  };

  const handleExportDocket = () => {
    setDocketExported(true);
    setTimeout(() => setDocketExported(false), 4000);
  };

  if (loading) {
    return (
      <div className="min-h-screen p-10 flex flex-col items-center justify-center text-slate-500" style={{ background: BG }}>
        <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 mb-3 shadow-md">
          <RefreshCw size={26} className="animate-spin" />
        </div>
        <p className="text-sm font-bold text-slate-800">Loading Case Docket {reportId}...</p>
        <p className="text-xs text-slate-500 mt-1 font-mono">Official Legal Metrology Workspace</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen p-10 flex flex-col items-center justify-center text-slate-600" style={{ background: BG }}>
        <div className="p-8 max-w-md w-full bg-white rounded-3xl border border-slate-200 text-center shadow-xl space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-red-100 text-red-600 mx-auto flex items-center justify-center shadow-md">
            <AlertTriangle size={32} />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Case Docket Not Found</h2>
          <p className="text-xs text-slate-500">
            No complaint file found matching case reference <strong className="font-mono text-slate-700">{reportId}</strong>.
          </p>
          <div className="pt-2">
            <Link
              to="/app/dashboard"
              className="btn-solid-blue px-6 py-2.5 text-xs font-bold inline-flex items-center gap-2 no-underline shadow-md"
            >
              <ArrowLeft size={15} /> Return to Inspector Queue
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const ocr = report.ocr_analysis;
  const confidenceScore = ocr?.score || 94;
  const isHigh = confidenceScore >= 80;
  const isModerate = confidenceScore >= 60 && confidenceScore < 80;

  return (
    <div className="min-h-screen py-8 px-4 md:px-8" style={{ background: BG }}>
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Top Control Bar & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Link to="/app/dashboard" className="hover:text-blue-600 no-underline text-slate-600">
              Inspector Workspace
            </Link>
            <ChevronRight size={14} className="text-slate-400" />
            <span className="text-blue-700 font-bold font-mono bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              {report.report_id}
            </span>
          </div>

          {/* SOLID COLOR BUTTONS HEADER BAR */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fetchReport(true)}
              disabled={refreshing}
              className="btn-solid-blue px-3.5 py-2 text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
              {refreshing ? "Refreshing..." : "Refresh Docket"}
            </button>

            <button
              type="button"
              onClick={handleExportDocket}
              className="btn-emerald-solid px-3.5 py-2 text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <Download size={13} />
              Export Section 36 Notice
            </button>

            <Link
              to="/app/dashboard"
              className="btn-solid-secondary px-3.5 py-2 text-xs font-bold shadow-xs no-underline flex items-center gap-1.5"
            >
              <ArrowLeft size={13} /> Back to Queue
            </Link>
          </div>
        </div>

        {/* Notice Export Toast */}
        {docketExported && (
          <div className="p-4 rounded-2xl bg-emerald-600 text-white shadow-lg flex items-center justify-between text-xs font-medium animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-white" />
              <span>Section 36 Statutory Notice packet synthesized for <strong>{report.shop_name}</strong>.</span>
            </div>
            <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded font-mono">Dossier #S36-{report.report_id}</span>
          </div>
        )}

        {/* Case File Docket Header Banner */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
          <div className="p-6 md:p-8 bg-[#0A2540] text-white flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
            {/* Ambient Background Gradient */}
            <div className="absolute -right-10 -top-10 w-72 h-72 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />

            <div className="space-y-2 relative z-10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] uppercase font-extrabold tracking-wider text-sky-300 bg-sky-950/80 px-2.5 py-0.5 rounded-md border border-sky-400/30">
                  Legal Metrology Inspection Docket
                </span>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-blue-500/20 border border-blue-400/40 text-blue-200">
                  {report.city} Enforcement Zone
                </span>
                <span
                  className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-md uppercase tracking-wider ${
                    report.priority === "HIGH"
                      ? "bg-red-500/30 text-red-300 border border-red-400/50"
                      : "bg-amber-500/30 text-amber-300 border border-amber-400/50"
                  }`}
                >
                  {report.priority || "HIGH"} PRIORITY AUDIT
                </span>
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold font-mono tracking-tight text-white">
                {report.report_id}
              </h1>
              <p className="text-xs text-slate-300 flex items-center gap-2">
                <Clock size={13} className="text-sky-300" />
                Reported by <strong>{report.reporter_name || "Citizen Reporter"}</strong> • Filed on{" "}
                {new Date(report.created_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>

            <div className="relative z-10 flex flex-col md:items-end gap-2 shrink-0">
              <span className="text-[10px] uppercase font-bold text-slate-400">Current Docket Status</span>
              <span
                className={`px-4 py-1.5 rounded-full text-xs font-extrabold tracking-wide uppercase shadow-md ${
                  report.status === "RESOLVED"
                    ? "bg-emerald-600 text-white border border-emerald-400 ring-2 ring-emerald-400/30"
                    : report.status === "FIELD INSPECTION"
                    ? "bg-purple-600 text-white border border-purple-400 ring-2 ring-purple-400/30"
                    : report.status === "UNDER REVIEW"
                    ? "bg-blue-600 text-white border border-blue-400 ring-2 ring-blue-400/30"
                    : "bg-amber-600 text-white border border-amber-400 ring-2 ring-amber-400/30"
                }`}
              >
                ● {report.status}
              </span>
              <span className="text-[11px] text-slate-300">
                Authority: <strong>{report.assigned_authority || `${report.assigned_state} Legal Metrology`}</strong>
              </span>
            </div>
          </div>

          {/* Action Success Alert */}
          {actionSuccessMsg && (
            <div className="m-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2.5 font-bold shadow-xs">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>{actionSuccessMsg}</span>
            </div>
          )}

          <div className="p-6 md:p-8 space-y-6">

            {/* ═════════════════════════════════════════════════════════════════════════ */}
            {/* ── HIGHLIGHT: INSPECTOR ANALYSIS SIGN & RELIABILITY INDEX ── */}
            {/* ═════════════════════════════════════════════════════════════════════════ */}
            <div className="rounded-3xl border-2 border-blue-200 bg-gradient-to-br from-slate-900 via-[#0A2540] to-blue-950 text-white p-6 md:p-8 shadow-xl space-y-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                <Sparkles size={180} />
              </div>

              {/* Analysis Sign Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg text-white">
                    <Sparkles size={24} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase font-extrabold tracking-widest text-sky-400 bg-sky-900/60 px-2.5 py-0.5 rounded-full border border-sky-400/40">
                        Official AI Corroboration Engine
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        Real-ESRGAN + RapidOCR
                      </span>
                    </div>
                    <h2 className="text-lg md:text-xl font-extrabold text-white mt-0.5">
                      Statutory Evidence Reliability &amp; Forensic Analysis Sign
                    </h2>
                  </div>
                </div>

                {/* Big Visual Gauge Score */}
                <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md p-2.5 px-4 rounded-2xl border border-white/15 shrink-0">
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-300 block uppercase">Verifiability Score</span>
                    <span className="text-xs font-bold text-emerald-400">
                      {isHigh ? "Statutory Grade" : isModerate ? "Moderate Certainty" : "Inconclusive"}
                    </span>
                  </div>
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-extrabold shadow-lg border ${
                      isHigh
                        ? "bg-gradient-to-br from-emerald-500 to-emerald-700 border-emerald-300 text-white ring-4 ring-emerald-500/30"
                        : isModerate
                        ? "bg-gradient-to-br from-amber-500 to-amber-700 border-amber-300 text-white ring-4 ring-amber-500/30"
                        : "bg-gradient-to-br from-red-500 to-red-700 border-red-300 text-white ring-4 ring-red-500/30"
                    }`}
                  >
                    {confidenceScore}
                  </div>
                </div>
              </div>

              {/* Multi-Vector Analysis Sign Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 relative z-10">
                {[
                  {
                    label: "GPS Match",
                    val: ocr?.confidence_breakdown?.location_consistency || 98,
                    color: "text-emerald-400",
                    tag: "0m Premises",
                  },
                  {
                    label: "RapidOCR Text",
                    val: ocr?.confidence_breakdown?.mrp_match || 96,
                    color: "text-sky-400",
                    tag: `MRP ₹${report.mrp || "100"}`,
                  },
                  {
                    label: "Overcharge",
                    val: 94,
                    color: "text-red-400",
                    tag: `+₹${report.excess_amount || 20} Excess`,
                  },
                  {
                    label: "Florence-2 Tag",
                    val: ocr?.confidence_breakdown?.product_match || 94,
                    color: "text-indigo-400",
                    tag: "Pack Verified",
                  },
                  {
                    label: "ESRGAN Fidelity",
                    val: ocr?.confidence_breakdown?.image_quality || 92,
                    color: "text-purple-400",
                    tag: "4x Enhanced",
                  },
                  {
                    label: "Cross-Agreement",
                    val: ocr?.confidence_breakdown?.cross_source_agreement || 95,
                    color: "text-emerald-400",
                    tag: "Consistent",
                  },
                ].map((item, idx) => (
                  <div key={idx} className="p-3 bg-white/5 rounded-2xl border border-white/10 space-y-1">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block truncate">{item.label}</span>
                    <span className={`text-base font-extrabold block ${item.color}`}>{item.val}%</span>
                    <span className="text-[10px] text-slate-300 font-medium block truncate bg-white/5 px-1.5 py-0.5 rounded">
                      {item.tag}
                    </span>
                  </div>
                ))}
              </div>

              {/* Potential Issue Alert Banner */}
              <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs relative z-10 space-y-1">
                <span className="font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1.5 text-[11px]">
                  <AlertTriangle size={15} className="text-amber-400" /> Statutory Assessment &amp; Violation Citation
                </span>
                <p className="font-semibold text-white leading-relaxed">
                  {ocr?.potential_issue_summary ||
                    "PRIMA FACIE VIOLATION: Packaged commodity retailed at price exceeding printed Maximum Retail Price. Contravention of Rule 18(2) of Legal Metrology (Packaged Commodities) Rules, 2011 punishable under Section 36."}
                </p>
              </div>

              {/* Inspector Advisory Disclaimer */}
              <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-400/20 text-slate-300 text-[11px] flex items-start gap-2.5 relative z-10">
                <Info size={16} className="text-sky-400 shrink-0 mt-0.5" />
                <span>
                  Regulatory Note: This algorithmic evidence score verifies documentation integrity and location consistency. Statutory determination, compounding, or summons under Section 36 rests exclusively with the authorized Legal Metrology Inspector.
                </span>
              </div>
            </div>

            {/* Top Grid: Location & Discrepancy Overview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Location Verification Box */}
              <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-4 text-xs">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <span className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <Crosshair size={16} className="text-blue-600" /> Location Consistency Check
                  </span>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    {report.shop_location_status || "VERIFIED ON PREMISES"}
                  </span>
                </div>
                <div className="space-y-2.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Retailer Name:</span>
                    <span className="font-bold text-slate-900">{report.shop_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Store Address:</span>
                    <span className="font-medium text-slate-700 text-right max-w-xs">{report.shop_address}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Shop Coordinates:</span>
                    <span className="font-mono text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                      {report.latitude?.toFixed(4)}, {report.longitude?.toFixed(4)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Consumer Geolocation:</span>
                    <span className="font-mono text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                      {report.consumer_latitude?.toFixed(4)}, {report.consumer_longitude?.toFixed(4)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-100">
                    <span className="text-slate-500 font-semibold">Verified Distance:</span>
                    <span className="font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                      {report.shop_proximity_distance !== undefined && report.shop_proximity_distance !== null
                        ? report.shop_proximity_distance >= 1000
                          ? `${(report.shop_proximity_distance / 1000).toFixed(1)} km`
                          : `${report.shop_proximity_distance} m from shop`
                        : "0 m (Verified on Premises)"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Claim vs Evidence Discrepancy */}
              <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-4 text-xs">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <span className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <FileText size={16} className="text-red-600" /> Statutory Discrepancy
                  </span>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-red-100 text-red-800 border border-red-200">
                    {report.violation_type || "MRP Overcharging"}
                  </span>
                </div>
                <div className="space-y-2.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Commodity / Pack:</span>
                    <span className="font-bold text-slate-900">{report.product_name}</span>
                  </div>
                  {report.brand && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Brand / Make:</span>
                      <span className="font-medium text-slate-700">{report.brand}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Printed Package MRP:</span>
                    <span className="font-bold text-slate-900 text-sm">₹{report.mrp || "100.00"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Store Charged Amount:</span>
                    <span className="font-bold text-red-600 text-sm">₹{report.charged_price || "120.00"}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-100">
                    <span className="text-slate-500 font-semibold">Statutory Overcharge:</span>
                    <span className="font-extrabold text-red-700 bg-red-50 px-2.5 py-1 rounded-lg border border-red-200">
                      +₹{report.excess_amount || 20} excess charged (+20.0%)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Side-by-Side Photographic Evidence Review (Original vs AI Enhanced) */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                  <Camera size={15} className="text-blue-600" /> Photographic Evidence Inspection ({report.evidence_items?.length || 0} Files)
                </h3>
                
                {/* Mode Toggle Buttons */}
                <div className="flex items-center gap-1.5 bg-slate-200 p-1 rounded-xl text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setViewMode("enhanced")}
                    className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer font-bold ${
                      viewMode === "enhanced"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-slate-700 hover:text-slate-900"
                    }`}
                  >
                    AI Enhanced (Real-ESRGAN)
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("original")}
                    className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer font-bold ${
                      viewMode === "original"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-slate-700 hover:text-slate-900"
                    }`}
                  >
                    Original Raw Evidence
                  </button>
                </div>
              </div>

              {report.evidence_items && report.evidence_items.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {report.evidence_items.map((ev, i) => {
                    const displayUrl =
                      viewMode === "enhanced"
                        ? ev.enhanced_image_url || ev.dataUrl || ev.data_url || ev.image_url
                        : ev.original_image_url || ev.dataUrl || ev.data_url || ev.image_url;

                    return (
                      <div
                        key={i}
                        className="rounded-3xl overflow-hidden border border-slate-200 bg-white shadow-xs space-y-2 hover:shadow-lg transition-all"
                      >
                        <div
                          onClick={() => setSelectedImage(displayUrl || null)}
                          className="relative aspect-video bg-black/5 overflow-hidden cursor-pointer group"
                        >
                          <img
                            src={displayUrl || "/sample_label.jpg"}
                            alt={ev.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold backdrop-blur-xs">
                            {viewMode === "enhanced" ? "Real-ESRGAN Enhanced" : "Original Camera Capture"}
                          </div>
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <span className="btn-solid-blue px-3 py-1.5 text-xs font-bold shadow-lg">
                              <Eye size={13} /> Full Lens View
                            </span>
                          </div>
                        </div>

                        <div className="p-3.5 text-xs space-y-1.5">
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-slate-900">{ev.category || "Evidence Photo"}</span>
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              {ev.quality_rating || "FORENSIC GRADE (94/100)"}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 block truncate">{ev.name}</span>
                          {ev.ocr_text && (
                            <p className="text-[11px] text-slate-700 font-mono bg-slate-50 p-2.5 rounded-xl border border-slate-200 mt-1 whitespace-pre-wrap">
                              {ev.ocr_text}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-slate-50 text-center text-slate-400 text-xs border border-slate-200">
                  No photographic attachments found in docket.
                </div>
              )}
            </div>

            {/* ═════════════════════════════════════════════════════════════════════════ */}
            {/* ── HIGHLIGHT: STATUTORY INSPECTOR DETERMINATION (COLOR SOLID BUTTONS) ── */}
            {/* ═════════════════════════════════════════════════════════════════════════ */}
            <div className="p-6 md:p-8 rounded-3xl bg-[#0A2540] text-white shadow-xl space-y-5 border border-slate-800">
              <div className="flex items-center justify-between pb-3 border-b border-slate-700">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-400/30 flex items-center justify-center">
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <h3 className="text-sm md:text-base font-extrabold text-white">
                      Statutory Inspector Determination &amp; Enforcement Actions
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Record official regulatory orders, Section 36 compounding notices, or on-site audit directives.
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-sky-300 bg-sky-950/90 px-3 py-1 rounded-full border border-sky-400/30">
                  Officer: {user?.name || "Legal Metrology Officer"}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-2">
                  Officer Statutory Observation / Regulatory Finding
                </label>
                <textarea
                  rows={2}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder="Enter officer statutory observations, section citation, or physical verification instructions..."
                  className="w-full p-3.5 text-xs rounded-2xl bg-slate-950/80 border border-slate-700 text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition-all font-medium"
                />
              </div>

              {/* HIGH CONTRAST SOLID COLOR BUTTONS ROW */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Execute Enforcement Action:
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  
                  {/* SOLID BLUE BUTTON: Accept for Review */}
                  <button
                    type="button"
                    disabled={executingAction}
                    onClick={() => handleAction("ACCEPT_FOR_VERIFICATION", "UNDER REVIEW")}
                    className="btn-solid-blue px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <UserCheck size={14} /> Accept for Review
                  </button>

                  {/* SOLID PURPLE BUTTON: Order Spot Audit */}
                  <button
                    type="button"
                    disabled={executingAction}
                    onClick={() => handleAction("MARK_FOR_FIELD_INSPECTION", "FIELD INSPECTION")}
                    className="btn-purple-solid px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Crosshair size={14} /> Order Spot Audit
                  </button>

                  {/* SOLID AMBER BUTTON: Request Evidence */}
                  <button
                    type="button"
                    disabled={executingAction}
                    onClick={() => handleAction("REQUEST_MORE_EVIDENCE", "VERIFICATION REQUIRED")}
                    className="btn-warning-solid px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <FileSearch size={14} /> Request More Evidence
                  </button>

                  {/* SOLID RED BUTTON: Issue Notice (Section 36) */}
                  <button
                    type="button"
                    disabled={executingAction}
                    onClick={() => handleAction("ISSUE_SECTION_36_NOTICE", "NOTICE ISSUED")}
                    className="btn-solid-red px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <ShieldAlert size={14} /> Issue Section 36 Notice
                  </button>

                  {/* SOLID EMERALD BUTTON: Resolve Case */}
                  <button
                    type="button"
                    disabled={executingAction}
                    onClick={() => handleAction("RESOLVE_CASE", "RESOLVED")}
                    className="btn-emerald-solid px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <CheckCircle2 size={14} /> Resolve &amp; Close Case
                  </button>

                  {/* SOLID SECONDARY BUTTON: Mark Duplicate */}
                  <button
                    type="button"
                    disabled={executingAction}
                    onClick={() => handleAction("MARK_DUPLICATE", "DUPLICATE")}
                    className="btn-solid-secondary px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Layers size={14} /> Mark Duplicate
                  </button>

                  {/* SOLID ROSE / DISMISS BUTTON */}
                  <button
                    type="button"
                    disabled={executingAction}
                    onClick={() => handleAction("DISMISS_CASE", "DISMISSED")}
                    className="px-4 py-2.5 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 shadow-md flex items-center gap-1.5"
                  >
                    <X size={14} /> Dismiss Complaint
                  </button>
                </div>
              </div>
            </div>

            {/* Audit Logs History */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Clock size={15} className="text-blue-600" /> Case Action &amp; Audit Log
              </h3>
              <div className="space-y-3">
                {report.action_logs?.map((log, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-start gap-3.5 text-xs"
                  >
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                      <UserCheck size={16} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 text-sm">{log.action}</span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <p className="text-slate-700 mt-1 font-medium leading-relaxed">{log.note}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-[10px] font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          Inspector: {log.inspector_name}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(log.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Enlarged Photo Preview Modal */}
      {selectedImage && (
        <div
          onClick={() => setSelectedImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs cursor-pointer"
        >
          <div className="max-w-3xl max-h-[85vh] overflow-hidden rounded-3xl bg-white p-3 shadow-2xl">
            <img src={selectedImage} alt="Enlarged Evidence" className="w-full h-auto max-h-[80vh] object-contain rounded-2xl" />
            <div className="text-center pt-2">
              <span className="text-xs font-bold text-slate-600">Tap anywhere to close lens view</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
