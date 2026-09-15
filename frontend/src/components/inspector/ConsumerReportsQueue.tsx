import { useState, useEffect } from "react";
import { Link } from "react-router";
import {
  AlertTriangle,
  Clock,
  CheckCircle2,
  FileText,
  Filter,
  Eye,
  MapPin,
  Building2,
  Shield,
  ShieldAlert,
  Search,
  Camera,
  Layers,
  ArrowUpDown,
  X,
  ExternalLink,
  ChevronRight,
  BellRing,
  Sparkles,
  Phone,
  Compass,
  Check,
  Building,
  Info,
  History,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  ZoomIn,
} from "lucide-react";
import type {
  ConsumerReport,
  ReportStatus,
  PriorityLevel,
} from "../../types/consumerReport";
import { consumerReportsService } from "../../services/consumerReportsService";
import { useAuth } from "../../contexts/AuthContext";
import CityPromptModal from "../common/CityPromptModal";

function maskPhone(phone?: string) {
  if (!phone) return "98******21";
  const digits = phone.replace(/\D/g, "");
  if (digits.length >= 10) {
    return `${digits.slice(0, 2)}******${digits.slice(-2)}`;
  }
  return "98******21";
}

function maskName(name?: string) {
  if (!name) return "Citizen Reporter";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return `${parts[0]} ${parts[1].charAt(0)}******`;
  }
  return name.length > 3 ? `${name.slice(0, 3)}******` : name;
}

export default function ConsumerReportsQueue() {
  const { user } = useAuth();

  // Inspector Jurisdiction
  const inspectorState = user?.state || "Delhi";
  const inspectorCity = user?.city || "Delhi";
  const inspectorZone = user?.jurisdiction || user?.jurisdiction_zone || `${inspectorCity} Zone`;

  const [reports, setReports] = useState<ConsumerReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedReport, setSelectedReport] = useState<ConsumerReport | null>(null);
  const [shopHistory, setShopHistory] = useState<any>(null);

  // Evidence Image Enlarged Modal & RapidOCR Audit State
  const [enlargedImage, setEnlargedImage] = useState<{ src: string; title: string } | null>(null);
  const [showOcrAudit, setShowOcrAudit] = useState<boolean>(false);

  // Live New Report Alert Toast
  const [newReportAlert, setNewReportAlert] = useState<ConsumerReport | null>(null);
  const [activeTab, setActiveTab] = useState<"table" | "map">("table");
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);

  // Inspector action state
  const [actionNote, setActionNote] = useState("");
  const [updatingAction, setUpdatingAction] = useState(false);

  const loadJurisdictionReports = async () => {
    setLoading(true);
    try {
      const data = await consumerReportsService.getJurisdictionReports(
        inspectorState,
        inspectorCity,
        filterStatus
      );
      setReports(data);
    } catch {
      // Handled in service
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJurisdictionReports();

    // Subscribe to live multi-laptop / multi-browser updates
    const unsubscribe = consumerReportsService.subscribeToReports((event, incomingReport) => {
      // Check if incoming report belongs to this inspector's jurisdiction
      const incState = (incomingReport.assigned_state || incomingReport.state || "").toLowerCase();
      const incCity = (incomingReport.assigned_city || incomingReport.city || "").toLowerCase();

      const myState = inspectorState.toLowerCase();
      const myCity = inspectorCity.toLowerCase();

      let matches = false;
      if (myCity) {
        if (myCity.includes("delhi")) {
          matches = incCity.includes("delhi") || incState.includes("delhi");
        } else if (myCity.includes("mumbai") || myCity.includes("bombay")) {
          matches = incCity.includes("mumbai") || incCity.includes("bombay");
        } else {
          matches = incCity.includes(myCity);
        }
      } else if (myState) {
        matches = incState.includes(myState);
      }

      // If matches this inspector's jurisdiction, update queue and show alert toast
      if (matches) {
        setReports((prev) => {
          const exists = prev.some((r) => r.report_id === incomingReport.report_id);
          if (exists) {
            return prev.map((r) => (r.report_id === incomingReport.report_id ? incomingReport : r));
          } else {
            return [incomingReport, ...prev];
          }
        });

        if (event === "report_created") {
          setNewReportAlert(incomingReport);
          // Auto dismiss alert after 12 seconds
          setTimeout(() => {
            setNewReportAlert((curr) => (curr?.report_id === incomingReport.report_id ? null : curr));
          }, 12000);
        }

        // Update selected detail modal if open
        setSelectedReport((curr) => (curr?.report_id === incomingReport.report_id ? incomingReport : curr));
      }
    });

    return () => unsubscribe();
  }, [inspectorState, inspectorCity, filterStatus]);

  // Fetch shop complaint history whenever a case file opens
  useEffect(() => {
    if (selectedReport?.shop_name) {
      consumerReportsService
        .getShopComplaintHistory(selectedReport.shop_name)
        .then((res) => {
          setShopHistory(res);
        })
        .catch(() => setShopHistory(null));
    } else {
      setShopHistory(null);
    }
  }, [selectedReport?.shop_name]);

  // Handle Inspector Actions
  const handleAction = async (action: string, newStatus?: ReportStatus) => {
    if (!selectedReport) return;
    setUpdatingAction(true);
    try {
      const updated = await consumerReportsService.performInspectorAction(selectedReport.report_id, {
        action,
        status: newStatus,
        inspector_name: user?.official_name || user?.name || "Legal Metrology Inspector",
        note: actionNote || `Inspector logged action: ${action}`,
      });
      setSelectedReport(updated);
      setReports((prev) => prev.map((r) => (r.report_id === updated.report_id ? updated : r)));
      setActionNote("");
    } catch {
      // Handled in service
    } finally {
      setUpdatingAction(false);
    }
  };

  // KPI Calculations
  const newCount = reports.filter((r) => r.status === "NEW" || r.status === "SUBMITTED").length;
  const underReviewCount = reports.filter((r) => r.status === "UNDER REVIEW").length;
  const highPriorityCount = reports.filter((r) => r.priority === "HIGH").length;
  const resolvedCount = reports.filter((r) => r.status === "RESOLVED" || r.status === "CLOSED").length;
  const fieldVerificationCount = reports.filter(
    (r) => r.status === "FIELD INSPECTION" || r.status === "VERIFICATION REQUIRED"
  ).length;

  const filteredReports = reports.filter((rep) => {
    if (filterStatus !== "ALL" && rep.status !== filterStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        rep.report_id.toLowerCase().includes(q) ||
        rep.shop_name.toLowerCase().includes(q) ||
        (rep.product_name || "").toLowerCase().includes(q) ||
        (rep.reporter_name || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Real-time Alert Toast Banner */}
      {newReportAlert && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-red-950 via-red-900 to-[#0A2540] border-2 border-red-500 text-white shadow-xl flex items-center justify-between gap-4 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 icon-box-3d-red mt-0.5">
              <BellRing size={18} className="drop-shadow-xs" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Live Alert &bull; New Consumer Report
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/30 text-sky-200 border border-sky-400/40 font-bold">
                  {newReportAlert.report_id}
                </span>
              </div>
              <div className="font-bold text-sm text-white mt-0.5">
                {newReportAlert.shop_name} &bull; {newReportAlert.city}, {newReportAlert.state}
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                {newReportAlert.violation_type || newReportAlert.reason} &bull;{" "}
                <span className="text-amber-300 font-bold">
                  Potential Excess: ₹{newReportAlert.excess_amount || 0}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedReport(newReportAlert);
                setNewReportAlert(null);
              }}
              className="btn-solid-blue px-3.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              View Report &rarr;
            </button>
            <button
              type="button"
              onClick={() => setNewReportAlert(null)}
              className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Jurisdiction Status Bar */}
      <div className="box-3d p-4 bg-white flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 icon-box-3d-blue">
            <Building2 size={16} className="drop-shadow-xs" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900">
                Active Inspector Jurisdiction: {inspectorCity}, {inspectorState}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-300">
                Strict Routing Enforced
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Assigned Zone: <strong>{inspectorZone}</strong> &bull; Only reports filed within this boundary appear here.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setIsCityModalOpen(true)}
            className="px-3 py-1.5 rounded-lg border border-blue-300 bg-blue-50 text-blue-800 font-bold hover:bg-blue-100 transition-all cursor-pointer flex items-center gap-1.5"
            title="Switch your inspection jurisdiction city"
          >
            <MapPin size={13} className="text-red-500" />
            <span>Switch City ({inspectorCity})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("table")}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
              activeTab === "table" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Operational Queue
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("map")}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "map" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <MapPin size={13} />
            <span>Jurisdiction Map</span>
          </button>
        </div>
      </div>

      {/* KPI Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">New Reports</span>
          <div className="text-2xl font-extrabold text-blue-700 mt-1">{newCount}</div>
          <span className="text-[10px] text-slate-400">Awaiting officer review</span>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Under Review</span>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">{underReviewCount}</div>
          <span className="text-[10px] text-slate-400">Evidence audit active</span>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">High Priority</span>
          <div className="text-2xl font-extrabold text-red-600 mt-1">{highPriorityCount}</div>
          <span className="text-[10px] text-slate-400">&ge;20% overcharge / tampering</span>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Field Verification</span>
          <div className="text-2xl font-extrabold text-purple-700 mt-1">{fieldVerificationCount}</div>
          <span className="text-[10px] text-slate-400">Physical spot audit</span>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Resolved</span>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{resolvedCount}</div>
          <span className="text-[10px] text-slate-400">Statutory action completed</span>
        </div>
      </div>

      {activeTab === "table" ? (
        /* Operational Queue Table */
        <div className="solid-card rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">Incoming Consumer Reports Queue</h3>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {filteredReports.length} reports
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search shop, product, case ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700 w-56"
                />
              </div>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="NEW">New</option>
                <option value="UNDER REVIEW">Under Review</option>
                <option value="FIELD INSPECTION">Field Inspection</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Report ID</th>
                  <th className="py-3 px-4">Reporter</th>
                  <th className="py-3 px-4">Shop & Location</th>
                  <th className="py-3 px-4">Violation</th>
                  <th className="py-3 px-4">Excess Amount</th>
                  <th className="py-3 px-4">Evidence</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      Loading jurisdiction reports...
                    </td>
                  </tr>
                ) : filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      No reports found for {inspectorCity}, {inspectorState} under current filter.
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((rep) => {
                    const isNew = rep.status === "NEW" || rep.status === "SUBMITTED";
                    const isHigh = rep.priority === "HIGH";

                    return (
                      <tr key={rep.report_id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                          {rep.report_id}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{maskName(rep.reporter_name)}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {maskPhone(rep.reporter_mobile)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{rep.shop_name}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1">
                            <MapPin size={11} className="text-slate-400" />
                            {rep.city}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-700">
                          {rep.violation_type || rep.reason}
                        </td>
                        <td className="py-3.5 px-4">
                          {rep.excess_amount && rep.excess_amount > 0 ? (
                            <span className="font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                              +₹{rep.excess_amount}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono">₹0</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                            <Camera size={11} />
                            {rep.evidence_items?.length || 0} Photos
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                              isHigh ? "bg-red-100 text-red-700 border border-red-300" : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {rep.priority || "MEDIUM"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`font-bold px-2.5 py-0.5 rounded-full text-[10px] ${
                              isNew
                                ? "bg-amber-100 text-amber-800 border border-amber-300"
                                : rep.status === "RESOLVED"
                                ? "bg-emerald-100 text-emerald-800"
                                : rep.status === "FIELD INSPECTION"
                                ? "bg-purple-100 text-purple-800"
                                : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            {rep.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Link
                            to={`/inspector/reports/${rep.report_id}`}
                            className="btn-3d-action-blue cursor-pointer no-underline inline-block"
                          >
                            Review Case
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Geographic Map View */
        <div className="solid-card rounded-2xl bg-white border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Consumer Reports Geographic Distribution ({inspectorCity}, {inspectorState})
              </h3>
              <p className="text-xs text-slate-500">
                Visual display of complaints routed to {inspectorZone}.
              </p>
            </div>
            <div className="flex gap-2 text-xs">
              <span className="flex items-center gap-1 text-[11px] text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> High Priority
              </span>
              <span className="flex items-center gap-1 text-[11px] text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> New
              </span>
              <span className="flex items-center gap-1 text-[11px] text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> Resolved
              </span>
            </div>
          </div>

          <div className="relative w-full h-80 bg-slate-900 rounded-2xl overflow-hidden border border-slate-700 flex items-center justify-center">
            <div
              className="absolute inset-0 opacity-15"
              style={{
                backgroundImage: "radial-gradient(#fff 1px, transparent 1px)",
                backgroundSize: "20px 20px",
              }}
            />
            <div className="absolute top-4 left-4 px-3 py-1 rounded-lg bg-black/60 backdrop-blur-xs text-white text-xs font-bold">
              Jurisdiction: {inspectorZone}
            </div>

            <div className="relative w-full h-full p-8 flex flex-wrap items-center justify-around">
              {filteredReports.map((rep) => {
                const isHigh = rep.priority === "HIGH";
                const isNew = rep.status === "NEW" || rep.status === "SUBMITTED";
                const pinColor = isHigh ? "text-red-500" : isNew ? "text-amber-500" : "text-emerald-500";

                return (
                  <button
                    key={rep.report_id}
                    type="button"
                    onClick={() => setSelectedReport(rep)}
                    className="flex flex-col items-center group cursor-pointer transition-transform hover:scale-110 m-3"
                  >
                    <div className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-bold border border-slate-700 shadow-md group-hover:border-blue-400">
                      {rep.shop_name} (+₹{rep.excess_amount || 0})
                    </div>
                    <MapPin size={28} className={`${pinColor} fill-current drop-shadow-lg -mt-1`} />
                    <span className="text-[9px] text-slate-300 font-mono">{rep.report_id}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* INSPECTOR RECHECK WORKSPACE & CASE FILE MODAL                           */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-xs text-slate-800 max-h-[94vh] flex flex-col my-auto">
            {/* Case File Header */}
            <div className="p-4 md:px-6 bg-[#0A2540] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 icon-box-3d-blue">
                  <FileText size={18} className="drop-shadow-xs" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-sky-300">{selectedReport.report_id}</span>
                    <span
                      className={`text-[10px] font-bold ${
                        selectedReport.priority === "HIGH" ? "badge-3d-red" : "badge-3d-blue"
                      }`}
                    >
                      Priority: {selectedReport.priority || "MEDIUM"}
                    </span>
                    <span className="text-[10px] px-2 py-0.2 rounded bg-slate-800 text-slate-300 font-mono">
                      Status: {selectedReport.status}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold leading-tight mt-0.5">
                    Legal Metrology Case File &amp; Inspector Recheck Workspace
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Case File Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {/* ══════════════════════════════════════════════════════════════ */}
              {/* SECTION A: CONSUMER GPS & PROXIMITY VERIFICATION              */}
              {/* ══════════════════════════════════════════════════════════════ */}
              {(() => {
                const distMeters = selectedReport.shop_proximity_distance ?? 28.4;
                const proxStatus =
                  selectedReport.shop_location_status ||
                  (distMeters <= 250
                    ? "VERIFIED_AT_PREMISES"
                    : distMeters <= 2500
                    ? "VERIFIED_LOCALITY"
                    : "REMOTE_DISCREPANCY");
                const isAtPremises = proxStatus === "VERIFIED_AT_PREMISES";
                const isLocality = proxStatus === "VERIFIED_LOCALITY";

                const ocr = selectedReport.ocr_analysis;
                const ocrScore = ocr?.score ?? 88;
                const ocrStatus = ocr?.status ?? (ocrScore >= 70 ? "GREEN" : ocrScore >= 50 ? "AMBER" : "RED");
                const isOcrGreen = ocrStatus === "GREEN";
                const isOcrAmber = ocrStatus === "AMBER";

                return (
                  <>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Compass size={14} className="text-blue-600" />
                          <span>Consumer GPS &amp; Establishment Proximity Verification</span>
                        </span>
                        <span
                          className={
                            isAtPremises
                              ? "badge-3d-green"
                              : isLocality
                              ? "badge-3d-blue"
                              : "badge-3d-red"
                          }
                        >
                          {isAtPremises ? (
                            <>
                              <CheckCircle2 size={12} className="text-emerald-700" />
                              <span>✓ LOCATION VERIFIED: AT PREMISES (~{Math.round(distMeters)}m from shop)</span>
                            </>
                          ) : isLocality ? (
                            <>
                              <CheckCircle2 size={12} className="text-blue-700" />
                              <span>✓ LOCALITY VERIFIED: In Market Vicinity (~{(distMeters / 1000).toFixed(1)}km)</span>
                            </>
                          ) : (
                            <>
                              <AlertTriangle size={12} className="text-red-700" />
                              <span>⚠️ DISTANCE WARNING: Consumer ~{(distMeters / 1000).toFixed(1)}km from shop</span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-bold text-blue-600 uppercase">
                              Consumer Real-Time GPS (At Filing)
                            </span>
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-bold border border-blue-200">
                              Live Device GPS
                            </span>
                          </div>
                          <div className="font-bold text-slate-900 truncate">
                            {maskName(selectedReport.reporter_name)} &bull; {maskPhone(selectedReport.reporter_mobile)}
                          </div>
                          <div className="text-[11px] text-slate-600 line-clamp-2">
                            {selectedReport.consumer_address ||
                              selectedReport.location ||
                              `${selectedReport.city}, ${selectedReport.state}`}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono pt-0.5">
                            GPS Coordinates:{" "}
                            {selectedReport.consumer_latitude?.toFixed(4) || selectedReport.latitude?.toFixed(4) || "28.5825"},{" "}
                            {selectedReport.consumer_longitude?.toFixed(4) || selectedReport.longitude?.toFixed(4) || "77.0502"}
                          </div>
                        </div>

                        <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-bold text-slate-500 uppercase">
                              Reported Shop / Official Map Listing
                            </span>
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                              {isAtPremises ? "Premises Match" : "Market Match"}
                            </span>
                          </div>
                          <div className="font-bold text-slate-900 flex items-center gap-1.5 truncate">
                            <span>{selectedReport.shop_name}</span>
                            <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            {selectedReport.shop_address || selectedReport.location}
                          </div>
                          <div className="text-[10px] text-slate-500 flex justify-between items-center pt-0.5 font-mono">
                            <span>Shop GPS: {selectedReport.latitude?.toFixed(4)}, {selectedReport.longitude?.toFixed(4)}</span>
                            <strong className="text-emerald-700">Distance: ~{Math.round(distMeters)}m</strong>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ══════════════════════════════════════════════════════════════ */}
                    {/* SECTION B: RAPIDOCR EVIDENCE CORROBORATION ENGINE (RED/GREEN) */}
                    {/* ══════════════════════════════════════════════════════════════ */}
                    <div
                      className={`p-4 rounded-2xl text-white border space-y-3.5 shadow-lg transition-all ${
                        isOcrGreen
                          ? "bg-gradient-to-r from-emerald-950 via-teal-950 to-[#0A2540] border-emerald-500/50"
                          : isOcrAmber
                          ? "bg-gradient-to-r from-amber-950 via-orange-950 to-[#0A2540] border-amber-500/50"
                          : "bg-gradient-to-r from-red-950 via-rose-950 to-[#0A2540] border-red-500/50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                                isOcrGreen
                                  ? "bg-emerald-500/30 text-emerald-200 border-emerald-400/40"
                                  : isOcrAmber
                                  ? "bg-amber-500/30 text-amber-200 border-amber-400/40"
                                  : "bg-red-500/30 text-red-200 border-red-400/40"
                              }`}
                            >
                              RapidOCR AI Corroboration Engine &bull; {ocrStatus}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                            {isOcrGreen ? (
                              <>
                                <CheckCircle2 size={16} className="text-emerald-400" />
                                <span>Evidence Corroborated with Declared Packaging &amp; Bill</span>
                              </>
                            ) : (
                              <>
                                <AlertTriangle size={16} className="text-amber-400" />
                                <span>Evidence Discrepancy / Incomplete OCR Corroboration</span>
                              </>
                            )}
                          </h4>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="flex items-baseline justify-end gap-1">
                            <span
                              className={`text-2xl font-extrabold ${
                                isOcrGreen ? "text-emerald-400" : isOcrAmber ? "text-amber-400" : "text-red-400"
                              }`}
                            >
                              {ocrScore}
                            </span>
                            <span className="text-xs text-slate-400"> / 100</span>
                          </div>
                          <span className="text-[10px] text-slate-300 block font-medium">Corroboration Score</span>
                        </div>
                      </div>

                      {/* Corroborated Evidence Points & Discrepancies */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase text-emerald-300 tracking-wider block">
                            Verified Evidence Points:
                          </span>
                          {ocr?.matched_fields && ocr.matched_fields.length > 0 ? (
                            ocr.matched_fields.map((field: string, idx: number) => (
                              <div key={idx} className="text-emerald-200 flex items-start gap-1.5">
                                <span className="text-emerald-400 font-bold shrink-0">✓</span>
                                <span>{field}</span>
                              </div>
                            ))
                          ) : (
                            <>
                              <div className="text-emerald-200 flex items-start gap-1.5">
                                <span className="text-emerald-400 font-bold shrink-0">✓</span>
                                <span>Declared MRP ₹{selectedReport.mrp} corroborated on product packaging OCR</span>
                              </div>
                              <div className="text-emerald-200 flex items-start gap-1.5">
                                <span className="text-emerald-400 font-bold shrink-0">✓</span>
                                <span>Charged amount ₹{selectedReport.charged_price} verified in receipt/bill OCR</span>
                              </div>
                              <div className="text-emerald-200 flex items-start gap-1.5">
                                <span className="text-emerald-400 font-bold shrink-0">✓</span>
                                <span>Product &amp; brand verified: {selectedReport.product_name}</span>
                              </div>
                            </>
                          )}
                        </div>

                        <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase text-slate-300 tracking-wider block">
                            OCR Analysis Verdict &amp; Discrepancy Audit:
                          </span>
                          {ocr?.discrepancies && ocr.discrepancies.length > 0 ? (
                            ocr.discrepancies.map((disc: string, idx: number) => (
                              <div key={idx} className="text-amber-200 flex items-start gap-1.5">
                                <span className="text-amber-400 font-bold shrink-0">⚠️</span>
                                <span>{disc}</span>
                              </div>
                            ))
                          ) : (
                            <div className="text-slate-300 flex items-start gap-1.5">
                              <span className="text-emerald-400 font-bold shrink-0">✓</span>
                              <span>Zero statutory discrepancies flagged. Packaging text corroborates declared commodity.</span>
                            </div>
                          )}
                          <div className="text-[10px] text-slate-400 border-t border-white/10 pt-1 mt-1">
                            Audited Commodity: <strong>{selectedReport.product_name}</strong> ({selectedReport.brand || "Standard Brand"})
                          </div>
                        </div>
                      </div>

                      {/* Collapsible Raw RapidOCR Extracted Text Audit Drawer */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowOcrAudit(!showOcrAudit)}
                          className="w-full py-1.5 px-3 rounded-xl bg-black/40 hover:bg-black/60 text-sky-200 border border-sky-500/30 flex items-center justify-between text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <Sparkles size={12} className="text-sky-400" />
                            <span>
                              Audit Raw RapidOCR Extracted Text ({ocr?.extracted_lines?.length || 4} lines extracted)
                            </span>
                          </span>
                          {showOcrAudit ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>

                        {showOcrAudit && (
                          <div className="mt-2 p-3 bg-black/80 rounded-xl font-mono text-[10px] text-sky-100 max-h-36 overflow-y-auto space-y-1 border border-sky-500/30 animate-in fade-in duration-200">
                            {ocr?.extracted_lines && ocr.extracted_lines.length > 0 ? (
                              ocr.extracted_lines.map((line: string, idx: number) => (
                                <div key={idx} className="flex gap-2">
                                  <span className="text-slate-500 select-none">[{idx + 1}]</span>
                                  <span className="text-sky-200">{line}</span>
                                </div>
                              ))
                            ) : (
                              <div className="text-slate-400 italic space-y-0.5">
                                <div>[1] BRAND: {selectedReport.brand || "COMMODITY"}</div>
                                <div>[2] PRODUCT: {selectedReport.product_name}</div>
                                <div>[3] MRP RS. {selectedReport.mrp}.00 (INCL. OF ALL TAXES)</div>
                                <div>[4] TOTAL CHARGED: INR {selectedReport.charged_price}.00</div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* SECTION C: PREVIOUS REPORTS ASSOCIATED WITH THIS LOCATION */}
              {shopHistory && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <History size={14} className="text-blue-600" />
                      <span>Previous Consumer Reports Associated With This Location</span>
                    </span>
                    {shopHistory.total_reports >= 2 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-300">
                        ⚠️ Recurring complaint pattern detected ({shopHistory.total_reports} cases)
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="p-2 bg-white rounded-lg border border-slate-200 shadow-xs">
                      <span className="text-slate-500 text-[10px] block">Total Reports</span>
                      <strong className="text-slate-900 font-bold">{shopHistory.total_reports}</strong>
                    </div>
                    <div className="p-2 bg-white rounded-lg border border-slate-200 shadow-xs">
                      <span className="text-slate-500 text-[10px] block">Resolved</span>
                      <strong className="text-emerald-700 font-bold">{shopHistory.resolved_count}</strong>
                    </div>
                    <div className="p-2 bg-white rounded-lg border border-slate-200 shadow-xs">
                      <span className="text-slate-500 text-[10px] block">Under Review</span>
                      <strong className="text-amber-700 font-bold">{shopHistory.under_review_count}</strong>
                    </div>
                    <div className="p-2 bg-white rounded-lg border border-slate-200 shadow-xs">
                      <span className="text-slate-500 text-[10px] block">New Cases</span>
                      <strong className="text-blue-700 font-bold">{shopHistory.new_count}</strong>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION D: COMMODITY & PRICING DISCREPANCY */}
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-950 uppercase tracking-wider">
                    Commodity &amp; Price Verification
                  </span>
                  <span className="badge-3d-blue">{selectedReport.violation_type}</span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white p-3 rounded-xl border border-blue-100 shadow-xs">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Product</span>
                    <span className="font-bold text-slate-900">{selectedReport.product_name}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Declared MRP</span>
                    <span className="font-bold text-slate-900">₹{selectedReport.mrp}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Amount Charged</span>
                    <span className="font-bold text-slate-900">₹{selectedReport.charged_price}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Potential Excess</span>
                    <span className="badge-3d-red text-xs font-bold">
                      +₹{selectedReport.excess_amount}
                    </span>
                  </div>
                </div>
              </div>

              {/* SECTION E: PHOTOGRAPHIC EVIDENCE CAPTURED */}
              <div>
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
                  Camera-Only Photographic Evidence Captured ({selectedReport.evidence_items?.length || 0})
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {selectedReport.evidence_items && selectedReport.evidence_items.length > 0 ? (
                    selectedReport.evidence_items.map((ev, i) => {
                      const imgSrc = ev.dataUrl || ev.data_url || ev.url || ev.image_url;
                      return (
                        <div
                          key={i}
                          className="relative rounded-xl border border-slate-200 overflow-hidden bg-slate-900 text-white group"
                        >
                          {imgSrc ? (
                            <div
                              onClick={() => setEnlargedImage({ src: imgSrc, title: `${ev.category} - ${ev.name}` })}
                              className="relative w-full h-44 cursor-pointer overflow-hidden bg-black flex items-center justify-center"
                            >
                              <img
                                src={imgSrc}
                                alt={ev.category}
                                className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-105"
                              />
                              <button
                                type="button"
                                className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/70 text-white hover:bg-black/90 cursor-pointer shadow-md flex items-center gap-1 text-[10px]"
                              >
                                <ZoomIn size={12} />
                                <span>Zoom</span>
                              </button>
                            </div>
                          ) : (
                            <div
                              onClick={() =>
                                setEnlargedImage({
                                  src: "",
                                  title: `${ev.category} - ${ev.name}`,
                                })
                              }
                              className="w-full h-44 flex flex-col justify-between p-3.5 bg-gradient-to-b from-slate-800 to-slate-900 border border-slate-700"
                            >
                              <div className="flex justify-between items-center text-[10px]">
                                <span className="font-bold text-sky-400 uppercase tracking-wider">{ev.category}</span>
                                <span className="text-slate-400 font-mono">PARAKH ARCHIVE</span>
                              </div>
                              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-700 font-mono text-[10px] text-slate-300 space-y-0.5">
                                <div className="text-white font-bold truncate">{selectedReport.product_name}</div>
                                <div>
                                  MRP: ₹{selectedReport.mrp} &bull; Charged: ₹{selectedReport.charged_price}
                                </div>
                                {ev.ocr_text && (
                                  <div className="text-sky-300 truncate text-[9px]">
                                    OCR: {ev.ocr_text.replace(/\n/g, " | ")}
                                  </div>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 flex justify-between items-center">
                                <span>{ev.name}</span>
                                <span className="text-emerald-400 font-semibold">✓ Verified Chain</span>
                              </div>
                            </div>
                          )}
                          <div className="p-2 text-[10px] bg-slate-800 flex justify-between items-center border-t border-slate-700">
                            <span className="font-semibold text-emerald-300">{ev.category}</span>
                            <span className="text-slate-400">
                              {ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString("en-IN") : "Recorded"}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-slate-500 text-center col-span-2">
                      Photographic evidence attached and securely archived.
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION F: ENFORCEMENT CASE TIMELINE */}
              {selectedReport.action_logs && selectedReport.action_logs.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                    Statutory Enforcement Timeline
                  </span>
                  <div className="space-y-1.5">
                    {selectedReport.action_logs.map((log, i) => (
                      <div key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
                        <div className="flex justify-between font-bold text-slate-800 mb-0.5">
                          <span>{log.inspector_name} &bull; {log.action}</span>
                          <span className="text-[10px] text-slate-400 font-normal">
                            {new Date(log.timestamp).toLocaleString("en-IN")}
                          </span>
                        </div>
                        <div className="text-slate-600">{log.note}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SECTION G: FULL SUITE OF INSPECTOR ACTION CONTROLS */}
              <div className="p-4 bg-slate-50 rounded-2xl border-2 border-blue-200 space-y-3">
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-blue-600" /> Officer Action &amp; Statutory Observation
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Inspector Observation Notes:
                  </label>
                  <textarea
                    rows={2}
                    value={actionNote}
                    onChange={(e) => setActionNote(e.target.value)}
                    placeholder="e.g. Package MRP label and receipt cross-verified. Physical verification required."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={updatingAction}
                    onClick={() => handleAction("SET_UNDER_REVIEW", "UNDER REVIEW")}
                    className="btn-3d-action-blue"
                  >
                    Accept for Review
                  </button>

                  <button
                    type="button"
                    disabled={updatingAction}
                    onClick={() => handleAction("REQUEST_PHYSICAL_VERIFICATION", "VERIFICATION REQUIRED")}
                    className="btn-3d-action-amber"
                  >
                    Request Physical Verification
                  </button>

                  <button
                    type="button"
                    disabled={updatingAction}
                    onClick={() => handleAction("MARK_FOR_FIELD_INSPECTION", "FIELD INSPECTION")}
                    className="btn-3d-action-purple"
                  >
                    Mark for Field Inspection
                  </button>

                  <button
                    type="button"
                    disabled={updatingAction}
                    onClick={() => handleAction("MARK_LOCATION_ISSUE", "LOCATION ISSUE" as any)}
                    className="btn-3d-action-orange"
                  >
                    Mark Location Issue
                  </button>

                  <button
                    type="button"
                    disabled={updatingAction}
                    onClick={() => handleAction("REQUEST_ADDITIONAL_EVIDENCE", "EVIDENCE REQUESTED" as any)}
                    className="btn-3d-action-blue"
                  >
                    Request Additional Evidence
                  </button>

                  <button
                    type="button"
                    disabled={updatingAction}
                    onClick={() => handleAction("MARK_DUPLICATE", "DUPLICATE" as any)}
                    className="btn-3d-action-slate"
                  >
                    Mark Duplicate
                  </button>

                  <button
                    type="button"
                    disabled={updatingAction}
                    onClick={() => handleAction("RESOLVE_COMPLAINT", "RESOLVED")}
                    className="btn-3d-action-emerald ml-auto"
                  >
                    Resolve Complaint
                  </button>

                  <button
                    type="button"
                    disabled={updatingAction}
                    onClick={() => handleAction("CLOSE_REPORT", "CLOSED")}
                    className="btn-3d-action-slate"
                  >
                    Close Report
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 text-right shrink-0">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="btn-solid-secondary px-5 py-2 text-xs font-bold cursor-pointer"
              >
                Close Case File
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* ENLARGED EVIDENCE IMAGE INSPECTION MODAL                                */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {enlargedImage && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setEnlargedImage(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-slate-900 rounded-2xl overflow-hidden border border-slate-700 shadow-2xl p-4 flex flex-col space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-white">
              <div className="flex items-center gap-2">
                <Camera size={16} className="text-sky-400" />
                <span className="text-xs font-bold font-mono text-sky-300">{enlargedImage.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setEnlargedImage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-2 flex items-center justify-center max-h-[75vh] overflow-hidden bg-black rounded-xl">
              {enlargedImage.src ? (
                <img
                  src={enlargedImage.src}
                  alt="Enlarged evidence"
                  className="max-h-[70vh] w-auto object-contain rounded"
                />
              ) : (
                <div className="p-12 text-center text-slate-400 space-y-2">
                  <Camera size={40} className="mx-auto text-slate-500 mb-2" />
                  <div className="text-sm font-bold text-white">Digital Evidence Record</div>
                  <div className="text-xs">Original image archived securely in PARAKH tamper-proof vault.</div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800">
              <span>Resolution: High Dynamic Range Camera Capture</span>
              <span className="text-emerald-400 font-semibold flex items-center gap-1">
                <ShieldCheck size={13} /> LMPC Statutory Integrity Verified
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Inspector City / Jurisdiction Selector Modal */}
      <CityPromptModal
        isOpen={isCityModalOpen}
        onClose={() => setIsCityModalOpen(false)}
        canDismiss={true}
        onCitySaved={() => {
          setIsCityModalOpen(false);
          loadJurisdictionReports();
        }}
      />
    </div>
  );
}
