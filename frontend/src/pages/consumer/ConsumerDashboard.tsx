import { useState, useEffect } from "react";
import { Link } from "react-router";
import {
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  ShieldCheck,
  Search,
  Eye,
  Camera,
  Layers,
  Send,
  UserCheck,
  FileText,
  Building,
  RefreshCw,
  X,
  ExternalLink,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { consumerReportsService } from "../../services/consumerReportsService";
import type { ConsumerReport } from "../../types/consumerReport";
import ConsumerReportModal from "../../components/consumer/ConsumerReportModal";
import CityPromptModal from "../../components/common/CityPromptModal";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";

export default function ConsumerDashboard() {
  const { user } = useAuth();
  const [reports, setReports] = useState<ConsumerReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<ConsumerReport | null>(null);
  const [statusNotification, setStatusNotification] = useState<string | null>(null);

  // If authenticated user does not have a registered city, automatically prompt
  useEffect(() => {
    if (user && !user.city) {
      setIsCityModalOpen(true);
    }
  }, [user]);

  const loadReports = async () => {
    setLoading(true);
    try {
      const data = await consumerReportsService.getMyReports();
      setReports(data);
    } catch {
      // Handled in service
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();

    // Subscribe to live multi-laptop / multi-browser updates
    const unsubscribe = consumerReportsService.subscribeToReports((event, updatedReport) => {
      setReports((prev) => {
        const exists = prev.some((r) => r.report_id === updatedReport.report_id);
        if (exists) {
          return prev.map((r) => (r.report_id === updatedReport.report_id ? updatedReport : r));
        } else {
          return [updatedReport, ...prev];
        }
      });
      // Also update open modal if currently viewing this report
      setSelectedReport((curr) => (curr?.report_id === updatedReport.report_id ? updatedReport : curr));

      // Notify consumer when report status is updated by reviewing authority
      if (event === "report_updated") {
        let msg = "";
        if (updatedReport.status === "UNDER REVIEW") {
          msg = `Your report ${updatedReport.report_id} (${updatedReport.shop_name}) is now under inspector review.`;
        } else if (
          updatedReport.status === "FIELD INSPECTION" ||
          updatedReport.status === "VERIFICATION REQUIRED"
        ) {
          msg = `Inspector has requested physical verification for report ${updatedReport.report_id}.`;
        } else if (updatedReport.status === "RESOLVED" || updatedReport.status === "CLOSED") {
          msg = `Your report ${updatedReport.report_id} has been closed by the reviewing authority.`;
        }
        if (msg) {
          setStatusNotification(msg);
          setTimeout(() => setStatusNotification(null), 12000);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Stats calculation
  const totalSubmitted = reports.length;
  const underReview = reports.filter(
    (r) => r.status === "UNDER REVIEW" || r.status === "FIELD INSPECTION" || r.status === "VERIFICATION REQUIRED"
  ).length;
  const resolved = reports.filter((r) => r.status === "RESOLVED" || r.status === "CLOSED").length;

  return (
    <div className="min-h-screen p-6 md:p-10 space-y-6" style={{ background: BG, fontFamily: "Inter, sans-serif" }}>
      {/* Live Consumer Notification Banner */}
      {statusNotification && (
        <div className="p-4 rounded-2xl bg-blue-900 border border-blue-400 text-white shadow-lg flex items-center justify-between gap-4 animate-in fade-in slide-in-from-top-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 icon-box-3d-blue shrink-0">
              <CheckCircle2 size={18} className="text-white drop-shadow-xs" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 block">
                Statutory Status Notification
              </span>
              <p className="text-xs font-semibold text-white mt-0.5">{statusNotification}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotification(null)}
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Top Banner & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 text-xs font-bold uppercase tracking-wider text-blue-700">
            <ShieldCheck size={15} /> Citizen Consumer Redressal Portal
          </div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: N }}>
            Report a Possible MRP Violation
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            Help Legal Metrology identify suspected overcharging and packaging violations.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs text-blue-900 font-semibold shadow-2xs">
              <MapPin size={13} className="text-red-500" />
              <span>Registered City: <strong>{user?.city || "Delhi"}</strong> ({user?.state || "Delhi"})</span>
              <button
                type="button"
                onClick={() => setIsCityModalOpen(true)}
                className="text-blue-600 hover:text-blue-800 font-bold ml-1 cursor-pointer underline text-[11px]"
              >
                Change City
              </button>
            </div>
            <span className="text-[11px] text-slate-500">
              Violations are routed strictly to the <strong>{user?.city || "Delhi"} Legal Metrology Inspector</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadReports}
            className="btn-solid-secondary p-2.5 cursor-pointer"
            title="Refresh reports"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>

          <Link
            to="/consumer/report"
            className="btn-solid-red px-5 py-2.5 text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md no-underline"
          >
            <Plus size={16} strokeWidth={2.5} /> + Report MRP Violation
          </Link>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 box-3d flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Reports Submitted</span>
            <div className="text-2xl font-bold text-slate-900 mt-1">{totalSubmitted}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Logged in central registry</div>
          </div>
          <div className="w-10 h-10 icon-box-3d-blue">
            <FileText size={20} className="drop-shadow-xs" />
          </div>
        </div>

        <div className="p-5 box-3d flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Reports Under Review</span>
            <div className="text-2xl font-bold text-amber-600 mt-1">{underReview}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Assigned to inspector squad</div>
          </div>
          <div className="w-10 h-10 icon-box-3d-amber">
            <Clock size={20} className="drop-shadow-xs" />
          </div>
        </div>

        <div className="p-5 box-3d flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Reports Resolved</span>
            <div className="text-2xl font-bold text-emerald-600 mt-1">{resolved}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Field verified &amp; rectified</div>
          </div>
          <div className="w-10 h-10 icon-box-3d-green">
            <CheckCircle2 size={20} className="drop-shadow-xs" />
          </div>
        </div>
      </div>

      {/* "How PARAKH Works" (6 Steps) */}
      <div className="solid-card rounded-2xl p-6 bg-white border border-slate-200 shadow-xs">
        <div className="mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
            <Layers size={16} className="text-blue-600" /> How PARAKH Works
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            AI structures the citizen evidence and routes it to regulatory inspectors. Final determinations are legally made by authorized officers.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            {
              step: "1",
              title: "Capture Evidence",
              desc: "Take device camera photos of package MRP and store receipt.",
              icon: Camera,
            },
            {
              step: "2",
              title: "Confirm Location",
              desc: "Pinpoint retail shop location on the interactive map.",
              icon: MapPin,
            },
            {
              step: "3",
              title: "Structure Complaint",
              desc: "PARAKH structures discrepancy and calculates readiness score.",
              icon: FileText,
            },
            {
              step: "4",
              title: "Jurisdiction Routing",
              desc: "Routed to state enforcement squad (e.g. Delhi / Mumbai).",
              icon: Send,
            },
            {
              step: "5",
              title: "Inspector Review",
              desc: "Authorized Legal Metrology Inspector audits the evidence.",
              icon: UserCheck,
            },
            {
              step: "6",
              title: "Field Verification",
              desc: "Officer conducts spot audit and rectifies overcharging.",
              icon: Building,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="w-5 h-5 rounded-md icon-box-3d-blue text-[10px] font-bold">
                      {item.step}
                    </span>
                    <Icon size={14} className="text-slate-400" />
                  </div>
                  <div className="text-xs font-bold text-slate-800 mb-1">{item.title}</div>
                  <div className="text-[11px] text-slate-500 leading-snug">{item.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* "My Reports" Tracking Table */}
      <div className="solid-card rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">My Reports</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track the live investigation status and assigned jurisdiction for your complaints
            </p>
          </div>
          <div className="text-xs text-slate-500 font-medium">
            Showing {reports.length} report(s)
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Report ID</th>
                <th className="py-3 px-4">Shop & Location</th>
                <th className="py-3 px-4">Violation Type</th>
                <th className="py-3 px-4">Price Difference</th>
                <th className="py-3 px-4">Submitted Date</th>
                <th className="py-3 px-4">Assigned Jurisdiction</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    <Loader2 size={18} className="animate-spin inline mr-2 text-blue-600" />
                    Loading your reports...
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <p className="text-xs">No MRP violation reports submitted yet.</p>
                    <Link
                      to="/consumer/report"
                      className="mt-3 px-4 py-2 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer inline-block no-underline"
                    >
                      + File First Report
                    </Link>
                  </td>
                </tr>
              ) : (
                reports.map((rep) => {
                  const isNew = rep.status === "NEW" || rep.status === "SUBMITTED";
                  const isReview =
                    rep.status === "UNDER REVIEW" ||
                    rep.status === "FIELD INSPECTION" ||
                    rep.status === "VERIFICATION REQUIRED";
                  const isDone = rep.status === "RESOLVED" || rep.status === "CLOSED";

                  return (
                    <tr
                      key={rep.report_id}
                      onClick={() => setSelectedReport(rep)}
                      className="hover:bg-blue-50/40 cursor-pointer transition-colors group"
                      title="Click row to open quick case summary"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                        <Link
                          to={`/consumer/reports/${rep.report_id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                        >
                          <span>{rep.report_id}</span>
                          <ExternalLink size={11} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                        </Link>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 group-hover:text-blue-900 transition-colors">
                          {rep.shop_name || "Retail Shop"}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin size={11} className="text-slate-400" />
                          {rep.city}, {rep.state}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-700">
                        {rep.violation_type || rep.reason}
                      </td>
                      <td className="py-3.5 px-4">
                        {rep.excess_amount && rep.excess_amount > 0 ? (
                          <span className="font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                            +₹{rep.excess_amount} excess
                          </span>
                        ) : (
                          <span className="text-slate-500 text-[11px]">MRP: ₹{rep.mrp || "N/A"}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {new Date(rep.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-[11px] font-semibold text-slate-800 block">
                          {rep.assigned_authority || `${rep.assigned_state} Legal Metrology`}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {rep.assigned_city || rep.city} Zone
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={
                            isNew
                              ? "badge-3d-amber text-[11px]"
                              : isReview
                                ? "badge-3d-blue text-[11px]"
                                : "badge-3d-green text-[11px]"
                          }
                        >
                          {rep.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setSelectedReport(rep)}
                            className="btn-solid-secondary px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                            title="Quick preview modal"
                          >
                            Quick View
                          </button>
                          <Link
                            to={`/consumer/reports/${rep.report_id}`}
                            className="btn-3d-action-blue px-3 py-1 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 no-underline shadow-xs"
                          >
                            <span>Open Details</span>
                            <ChevronRight size={12} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Case Details Modal for Citizen */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-xs text-slate-800 max-h-[90vh] flex flex-col">
            <div className="p-4 bg-[#0A2540] text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-sky-300">Case Tracking File</span>
                <h3 className="text-sm font-bold font-mono">{selectedReport.report_id}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Status:</span>
                  <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {selectedReport.status}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Assigned Authority:</span>
                  <span className="font-semibold text-slate-900">{selectedReport.assigned_authority}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Jurisdiction:</span>
                  <span className="font-semibold text-slate-900">
                    {selectedReport.city}, {selectedReport.state}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  Product & Price Details
                </span>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900 text-sm">{selectedReport.product_name}</div>
                  <div className="text-slate-600">
                    Brand: {selectedReport.brand || "Standard"} &bull; Category: {selectedReport.category}
                  </div>
                  <div className="text-slate-700 pt-1">
                    Printed MRP: <strong>₹{selectedReport.mrp}</strong> &bull; Amount Charged:{" "}
                    <strong>₹{selectedReport.charged_price}</strong> &bull; Potential Excess:{" "}
                    <strong className="text-red-600">₹{selectedReport.excess_amount}</strong>
                  </div>
                </div>
              </div>

              {selectedReport.action_logs && selectedReport.action_logs.length > 0 && (
                <div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    Legal Metrology Audit Timeline
                  </span>
                  <div className="space-y-2">
                    {selectedReport.action_logs.map((log, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-blue-50/50 border border-blue-100">
                        <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                          <span className="font-bold text-blue-900">{log.inspector_name}</span>
                          <span>{new Date(log.timestamp).toLocaleString("en-IN")}</span>
                        </div>
                        <div className="text-slate-700">{log.note}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <Link
                to={`/consumer/reports/${selectedReport.report_id}`}
                className="btn-solid-blue px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 no-underline shadow-xs"
              >
                <span>Open Full Case File</span>
                <ExternalLink size={13} />
              </Link>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg font-semibold transition-colors cursor-pointer"
              >
                Close File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4-Step Consumer Reporting Modal */}
      <ConsumerReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        onSuccess={(newRep) => {
          setReports((prev) => [newRep, ...prev.filter((r) => r.report_id !== newRep.report_id)]);
        }}
      />

      {/* Mandatory / Switch City Modal */}
      <CityPromptModal
        isOpen={isCityModalOpen}
        onClose={() => setIsCityModalOpen(false)}
        canDismiss={Boolean(user?.city)}
        onCitySaved={() => {
          setIsCityModalOpen(false);
          loadReports();
        }}
      />
    </div>
  );
}

function Loader2({ size, className }: { size: number; className: string }) {
  return <RefreshCw size={size} className={className} />;
}
