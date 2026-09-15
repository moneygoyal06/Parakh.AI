import { useState, useMemo, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { Search, Eye, ChevronLeft, ChevronRight, RefreshCw, MapPin } from "lucide-react";
import { inspectionsApi } from "../../services/api";
import type { InspectionSummaryResponse } from "../../types/api";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

function RiskBadge({ level }: { level?: string | null }) {
  const map: Record<string, string> = { HIGH: "pill-high", CRITICAL: "pill-high", MEDIUM: "pill-medium", LOW: "pill-low" };
  const norm = (level || "LOW").toUpperCase();
  return <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${map[norm] || "pill-low"}`}>{norm}</span>;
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
    FAILED: ["pill-high", "Failed"],
  };
  const [pillClass, label] = map[status] || ["pill-blue", status.replace(/_/g, " ")];
  return <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${pillClass}`}>{label}</span>;
}

const SEL_CLASS = "text-xs px-3 py-2 rounded-lg border outline-none";
const SEL_STYLE = { borderColor: BORDER, color: TXT2, background: "white" };

export default function InspectionHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [inspections, setInspections] = useState<InspectionSummaryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const initialStatus = searchParams.get("status") || "ALL";
  const initialRisk = searchParams.get("risk") || "ALL";

  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState(initialRisk);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  // Keep state in sync with URL searchParams (e.g. clicking sidebar Inspection Queue)
  useEffect(() => {
    const s = searchParams.get("status") || "ALL";
    setStatusFilter(s);
    const r = searchParams.get("risk") || "ALL";
    setRiskFilter(r);
  }, [searchParams]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await inspectionsApi.getAll(0, 200);
      setInspections(data);
    } catch (err: any) {
      setError(err.message || "Failed to load inspections");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    inspections.forEach(ins => {
      if (ins.category) set.add(ins.category);
    });
    return Array.from(set);
  }, [inspections]);

  const handleStatusChange = (val: string) => {
    setStatusFilter(val);
    const params = new URLSearchParams(searchParams);
    if (val === "ALL") params.delete("status");
    else params.set("status", val);
    setSearchParams(params);
  };

  const handleRiskChange = (val: string) => {
    setRiskFilter(val);
    const params = new URLSearchParams(searchParams);
    if (val === "ALL") params.delete("risk");
    else params.set("risk", val);
    setSearchParams(params);
  };

  const filtered = useMemo(() => inspections.filter(ins => {
    const q = search.toLowerCase();
    const idMatch = ins.inspection_id.toLowerCase().includes(q);
    const prodMatch = ins.product_name ? ins.product_name.toLowerCase().includes(q) : false;
    const locMatch = ins.location ? ins.location.toLowerCase().includes(q) : false;
    if (search && !idMatch && !prodMatch && !locMatch) return false;

    if (riskFilter !== "ALL") {
      const normRisk = (ins.risk_level || "LOW").toUpperCase();
      if (normRisk !== riskFilter) return false;
    }

    if (statusFilter !== "ALL") {
      if (statusFilter === "NEEDS_REVIEW" && ins.status !== "NEEDS_REVIEW" && ins.review_status !== "PENDING") return false;
      if (statusFilter === "COMPLETED" && ins.status !== "COMPLETED" && ins.status !== "VERIFIED") return false;
      if (statusFilter === "PENDING" && !["CREATED", "IMAGE_UPLOADED", "PROCESSING"].includes(ins.status)) return false;
    }

    if (categoryFilter !== "ALL" && ins.category !== categoryFilter) return false;

    return true;
  }), [inspections, search, riskFilter, statusFilter, categoryFilter]);

  const isQueueMode = statusFilter === "NEEDS_REVIEW";

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold mb-1" style={{ color: N }}>
            {isQueueMode ? "Inspection Queue" : "Inspection History"}
          </h1>
          <p className="text-sm" style={{ color: TXT2 }}>
            {isQueueMode
              ? "Live queue of store inspections requiring inspector verification"
              : "Complete real-time records from PostgreSQL database"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isQueueMode && (
            <Link
              to="/app/history"
              className="text-xs font-semibold px-3 py-2 rounded-lg border hover:bg-gray-50 no-underline"
              style={{ borderColor: BORDER, color: B }}
            >
              View All History
            </Link>
          )}
          <button
            onClick={loadData}
            className="p-2.5 rounded-lg border bg-white hover:bg-gray-50 transition-colors cursor-pointer"
            style={{ borderColor: BORDER, color: TXT2 }}
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl text-sm font-medium bg-red-50 text-red-700 border border-red-200">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="solid-card rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="flex-1 relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "#9CAAB5" }} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search inspection ID, product name, store location..."
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border outline-none"
            style={{ borderColor: BORDER, color: TXT }}
            onFocus={e => (e.target.style.borderColor = B)}
            onBlur={e => (e.target.style.borderColor = BORDER)}
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          <select value={riskFilter} onChange={e => handleRiskChange(e.target.value)} className={SEL_CLASS} style={SEL_STYLE}>
            <option value="ALL">All Risks</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select value={statusFilter} onChange={e => handleStatusChange(e.target.value)} className={SEL_CLASS} style={SEL_STYLE}>
            <option value="ALL">All Status</option>
            <option value="NEEDS_REVIEW">Needs Review (Queue)</option>
            <option value="COMPLETED">Completed / Verified</option>
            <option value="PENDING">Pending / Processing</option>
          </select>
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className={SEL_CLASS} style={SEL_STYLE}>
            <option value="ALL">All Categories</option>
            {categories.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Result count */}
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium" style={{ color: TXT2 }}>
          Showing <span className="font-bold" style={{ color: TXT }}>{filtered.length}</span> of {inspections.length} store inspections
        </p>
        <div className="text-xs" style={{ color: TXT2 }}>Sorted by: Date (newest first)</div>
      </div>

      {/* Table */}
      <div className="solid-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: BG, borderBottom: `1px solid ${BORDER}` }}>
                {["Inspection ID", "Product", "Store / Location", "Category", "Date", "Risk", "Findings", "Status", "Action"].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold whitespace-nowrap" style={{ color: TXT2 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-gray-500">
                    <div className="inline-block w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
                    Loading genuine store inspections from PostgreSQL...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-gray-500">
                    No store inspections match the selected filters.
                  </td>
                </tr>
              ) : filtered.map((ins) => {
                const dateStr = ins.created_at ? new Date(ins.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Today";
                return (
                  <tr key={ins.inspection_id} className="border-b hover:bg-blue-50/30 transition-colors" style={{ borderColor: "#F0F4F8" }}>
                    <td className="px-4 py-3 font-semibold text-xs" style={{ color: B }}>{ins.inspection_id}</td>
                    <td className="px-4 py-3 text-xs font-medium" style={{ color: TXT }}>{ins.product_name || "Packaged Item"}</td>
                    <td className="px-4 py-3 text-xs" style={{ color: TXT2 }}>
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={11} className="text-gray-400" />
                        {ins.location || "Store"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: TXT2 }}>{ins.category || "General"}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap" style={{ color: TXT2 }}>{dateStr}</td>
                    <td className="px-4 py-3"><RiskBadge level={ins.risk_level} /></td>
                    <td className="px-4 py-3 text-xs font-semibold" style={{ color: ins.findings_count > 0 ? "#C62828" : "#16803C" }}>
                      {ins.findings_count > 0 ? `${ins.findings_count} Finding(s)` : "None"}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={ins.status} /></td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/app/compliance/${ins.inspection_id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium no-underline px-2.5 py-1 rounded border hover:bg-blue-50 transition-colors"
                        style={{ color: B, borderColor: "#C7DCFF" }}
                      >
                        <Eye size={11} /> View
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t flex items-center justify-between" style={{ borderColor: BORDER }}>
          <span className="text-xs" style={{ color: TXT2 }}>Showing {filtered.length} items</span>
          <div className="flex items-center gap-1">
            <button disabled className="p-1.5 rounded border disabled:opacity-40" style={{ borderColor: BORDER, color: TXT2 }}>
              <ChevronLeft size={13} />
            </button>
            <span className="px-2.5 py-1 rounded text-xs font-semibold" style={{ background: B, color: "white" }}>1</span>
            <button disabled className="p-1.5 rounded border disabled:opacity-40" style={{ borderColor: BORDER, color: TXT2 }}>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
