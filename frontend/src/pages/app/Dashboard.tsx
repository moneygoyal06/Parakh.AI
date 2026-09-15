import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Clock, CheckCircle, AlertTriangle, BarChart3, ChevronRight, Eye, Plus, TrendingUp, RefreshCw, Boxes } from "lucide-react";


import { inspectionsApi } from "../../services/api";
import type { InspectionSummaryResponse, DashboardStatsResponse } from "../../types/api";
import { getSolidIconBadgeProps } from "../../utils/iconBadge";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

function RiskBadge({ level }: { level?: string | null }) {
  const map: Record<string, string> = {
    HIGH: "pill-high",
    CRITICAL: "pill-high",
    MEDIUM: "pill-medium",
    LOW: "pill-low",
  };
  const norm = (level || "LOW").toUpperCase();
  return (
    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${map[norm] || "pill-low"}`}>
      {norm}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    NEEDS_REVIEW: ["pill-medium", "Needs Review"],
    COMPLETED: ["pill-low", "Completed"],
    VERIFIED: ["pill-low", "Verified"],
    PENDING: ["pill-blue", "Pending"],
    CREATED: ["pill-blue", "Created"],
    PROCESSING: ["pill-cyan", "Processing"],
    IMAGE_UPLOADED: ["pill-cyan", "Images Uploaded"],
    OCR_COMPLETED: ["pill-cyan", "OCR Done"],
    FAILED: ["pill-high", "Failed"],
  };
  const [pillClass, label] = map[status] || ["pill-blue", status.replace(/_/g, " ")];
  return (
    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${pillClass}`}>
      {label}
    </span>
  );
}

function StatCard({ icon: Icon, label, value, sub, color, href }: { icon: any; label: string; value: number; sub?: string; color: string; href?: string }) {
  const badge = getSolidIconBadgeProps(color);
  const content = (
    <div className="p-5 rounded-xl p-card-hover" style={{ background: "white", border: `1px solid ${BORDER}` }}>
      <div className="flex items-start justify-between mb-3">
        <div className={`w-9 h-9 solid-icon-badge ${badge.className}`}>
          <Icon size={17} strokeWidth={2} style={{ color: badge.text }} />
        </div>
        {href && <ChevronRight size={14} style={{ color: "#C0CBD6" }} />}
      </div>
      <div className="font-bold text-2xl mb-0.5" style={{ color: TXT }}>{value}</div>
      <div className="text-xs font-medium" style={{ color: TXT2 }}>{label}</div>
      {sub && <div className="text-xs mt-1" style={{ color: "#9CAAB5" }}>{sub}</div>}
    </div>
  );
  return href ? <Link to={href} className="no-underline">{content}</Link> : content;
}

import { useAuth } from "../../contexts/AuthContext";
import ConsumerReportsQueue from "../../components/inspector/ConsumerReportsQueue";
import CityPromptModal from "../../components/common/CityPromptModal";

export default function Dashboard() {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState<"consumer_reports" | "commodity">("consumer_reports");
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);

  useEffect(() => {
    if (user && !user.city) {
      setIsCityModalOpen(true);
    }
  }, [user]);
  const [stats, setStats] = useState<DashboardStatsResponse>({
    today_inspections: 0,
    pending_review: 0,
    high_risk: 0,
    completed: 0,
    total_inspections: 0,
  });
  const [inspections, setInspections] = useState<InspectionSummaryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, listData] = await Promise.all([
        inspectionsApi.getDashboardStats(),
        inspectionsApi.getAll(0, 10),
      ]);
      setStats(statsData);
      setInspections(listData);
    } catch (err: any) {
      setError(err.message || "Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const featuredInspection = inspections.find(i => i.status === "NEEDS_REVIEW" || i.risk_level === "HIGH") || inspections[0];

  const inspectorState = user?.state || "Delhi";
  const inspectorCity = user?.city || "Delhi";
  const inspectorZone = user?.jurisdiction || user?.jurisdiction_zone || `${inspectorCity} Division`;
  const inspectorDesignation = user?.designation || "Inspector of Legal Metrology";

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      {/* Inspector Hero Section */}
      <div className="rounded-2xl p-6 md:p-8 bg-gradient-to-r from-[#0A2540] via-[#0D3156] to-[#0A2540] text-white border border-slate-700 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                Jurisdiction: {inspectorZone}
              </span>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {user?.verification_status || "Verified Officer"}
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {inspectorCity}, {inspectorState}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
              Your Jurisdiction Intelligence
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              Review evidence-backed consumer reports and prioritize cases requiring physical verification in {inspectorZone}.
            </p>
            <div className="text-xs text-slate-400 pt-1">
              Logged in as: <strong className="text-white">{user?.name || "Official Inspector"}</strong> &bull; {inspectorDesignation}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={loadData}
              className="p-2.5 rounded-xl bg-slate-800 text-white hover:bg-slate-700 transition-colors cursor-pointer border border-slate-600"
              title="Refresh Data"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
            <Link
              to="/app/supply-inspection"
              className="btn-sky-solid px-3.5 py-2.5 text-xs flex items-center gap-1.5 no-underline"
            >
              <Boxes size={15} /> Batch Consignment
            </Link>
            <Link
              to="/app/new-inspection"
              className="btn-primary px-3.5 py-2.5 text-xs flex items-center gap-1.5 no-underline"
            >
              <Plus size={15} /> Single Inspection
            </Link>
          </div>
        </div>
      </div>

      {/* Main Section Navigation Switcher */}
      <div className="flex items-center gap-3 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveSection("consumer_reports")}
          className={`pb-2 text-xs font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 ${
            activeSection === "consumer_reports"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>Consumer MRP Reports ({inspectorCity})</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-red-100 text-red-700 font-extrabold">
            Live
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection("commodity")}
          className={`pb-2 text-xs font-bold transition-all border-b-2 cursor-pointer ${
            activeSection === "commodity"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Commodity Inspections & Audit Queue
        </button>
      </div>

      {/* Show Active Section */}
      {activeSection === "consumer_reports" ? (
        <ConsumerReportsQueue />
      ) : (
        <div className="space-y-6">


      {error && (
        <div className="p-4 rounded-xl text-sm font-medium bg-red-50 text-red-700 border border-red-200">
          {error}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={BarChart3} label="Today's Inspections" value={stats.today_inspections} color={B} href="/app/history" />
        <StatCard icon={Clock} label="Pending Review" value={stats.pending_review} sub="Require attention" color="#C77C02" href="/app/history?status=pending" />
        <StatCard icon={AlertTriangle} label="High Risk" value={stats.high_risk} sub="Immediate review" color="#C62828" href="/app/history?risk=HIGH" />
        <StatCard icon={CheckCircle} label="Completed" value={stats.completed} sub="Verified records" color="#16803C" href="/app/history?status=completed" />
      </div>

      {/* Priority or Featured Banner */}
      {featuredInspection ? (
        <div className="solid-dark-box rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: featuredInspection.risk_level === "HIGH" ? "#EF4444" : "#00B8D9" }} />
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: featuredInspection.risk_level === "HIGH" ? "#FCA5A5" : "#00B8D9" }}>
                {featuredInspection.risk_level === "HIGH" ? "Critical Priority" : "Active Inspection"}
              </span>
            </div>
            <div className="text-white font-semibold text-sm mb-1">
              Inspection {featuredInspection.inspection_id} &mdash; {featuredInspection.product_name || "Packaged Commodity"}
            </div>
            <div className="text-xs" style={{ color: "#7B9CB8" }}>
              {featuredInspection.risk_level || "LOW"} RISK &bull; {featuredInspection.findings_count} Finding(s) &bull; Status: {featuredInspection.status.replace(/_/g, " ")}
            </div>
          </div>
          <Link
            to={`/app/compliance/${featuredInspection.inspection_id}`}
            className="btn-primary px-4 py-2 text-xs flex-shrink-0"
          >
            <span>Review Inspection</span>
            <ChevronRight size={14} />
          </Link>
        </div>
      ) : (
        <div className="solid-dark-box rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="text-white font-semibold text-sm mb-1">Ready for New Inspections</div>
            <div className="text-xs" style={{ color: "#7B9CB8" }}>
              No pending inspections. Upload package images to trigger automatic OCR and legal metrology verification.
            </div>
          </div>
          <Link to="/app/new-inspection" className="btn-primary px-4 py-2 text-xs flex-shrink-0">
            <span>Start Inspection</span>
            <ChevronRight size={14} />
          </Link>
        </div>
      )}

      {/* Priority Queue */}
      <div className="solid-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: "#E2E8F0" }}>
          <div>
            <h2 className="font-semibold text-sm" style={{ color: N }}>Priority Inspection Queue</h2>
            <p className="text-xs mt-0.5" style={{ color: TXT2 }}>Recent inspections requiring verification or review</p>
          </div>
          <Link to="/app/history" className="text-xs font-medium no-underline flex items-center gap-1 hover:opacity-80" style={{ color: B }}>
            View All ({stats.total_inspections}) <ChevronRight size={12} />
          </Link>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: BG, borderBottom: `1px solid ${BORDER}` }}>
                {["Inspection ID", "Product", "Category", "Date", "Risk", "Status", "Action"].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold" style={{ color: TXT2 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-gray-500">
                    <div className="inline-block w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
                    Loading inspections from database...
                  </td>
                </tr>
              ) : inspections.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-gray-500">
                    No inspections recorded yet. Click "New Inspection" to start.
                  </td>
                </tr>
              ) : inspections.map((ins) => {
                const dateStr = ins.created_at ? new Date(ins.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Today";
                return (
                  <tr
                    key={ins.inspection_id}
                    className="border-b transition-colors hover:bg-blue-50/50 cursor-default"
                    style={{ borderColor: "#F0F4F8" }}
                  >
                    <td className="px-4 py-3 font-semibold text-xs" style={{ color: B }}>
                      {ins.inspection_id}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium" style={{ color: TXT }}>
                      {ins.product_name || "Packaged Item"}
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: TXT2 }}>
                      {ins.category || "General"}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap" style={{ color: TXT2 }}>
                      {dateStr}
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge level={ins.risk_level} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ins.status} />
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/app/compliance/${ins.inspection_id}`}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Eye size={12} /> View
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid md:grid-cols-4 gap-4">
        {[
          { icon: Plus, title: "Single Inspection", desc: "Detailed single commodity audit", href: "/app/new-inspection", color: B },
          { icon: Boxes, title: "Supply Consignment", desc: "Batch screening up to 50 items", href: "/app/supply-inspection", color: "#0284C7" },
          { icon: BarChart3, title: "View Analytics", desc: "Inspection trends and risk distribution", href: "/app/analytics", color: "#7B3FE4" },
          { icon: TrendingUp, title: "Reports Center", desc: "View and print inspection records", href: "/app/reports", color: "#16803C" },
        ].map(({ icon: Icon, title, desc, href, color }) => {

          const badge = getSolidIconBadgeProps(color);
          return (
            <Link key={title} to={href} className="p-4 rounded-xl flex items-center gap-4 no-underline p-card-hover" style={{ background: "white", border: `1px solid ${BORDER}` }}>
              <div className={`w-10 h-10 solid-icon-badge ${badge.className} flex-shrink-0`}>
                <Icon size={18} strokeWidth={2} style={{ color: badge.text }} />
              </div>
              <div>
                <div className="font-semibold text-sm" style={{ color: TXT }}>{title}</div>
                <div className="text-xs" style={{ color: TXT2 }}>{desc}</div>
              </div>
              <ChevronRight size={14} className="ml-auto flex-shrink-0" style={{ color: "#C0CBD6" }} />
            </Link>
          );
        })}
      </div>
        </div>
      )}

      {/* Inspector City / Jurisdiction Modal if unconfigured */}
      <CityPromptModal
        isOpen={isCityModalOpen}
        onClose={() => setIsCityModalOpen(false)}
        canDismiss={Boolean(user?.city)}
        onCitySaved={() => {
          setIsCityModalOpen(false);
          loadData();
        }}
      />
    </div>
  );
}

