import { useState, useEffect, useMemo } from "react";
import { useParams, Link } from "react-router";
import {
  Boxes,
  ArrowLeft,
  AlertTriangle,
  CheckCircle,
  Shield,
  Download,
  Search,
  Filter,
  Eye,
  ChevronDown,
  Loader2,
  RefreshCw,
  Clock,
  Sparkles,
  ExternalLink,
  X,
  FileSpreadsheet,
  Check,
  AlertCircle,
  Crop,
  Layers,
  MapPin,
  Calendar,
  User,
  ArrowUpDown,
} from "lucide-react";
import { supplyApi } from "../../services/api/supply";
import { apiClient } from "../../services/api/client";
import type {
  SupplyInspectionDetailResponse,
  SupplyProduct,
  SupplyFinding,
} from "../../types/supply";
import { getSolidIconBadgeProps } from "../../utils/iconBadge";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

function RiskPill({ level, score }: { level?: string | null; score?: number | null }) {
  const norm = (level || "LOW").toUpperCase();
  // Show only HIGH RISK and LOW RISK
  const isHigh =
    norm === "HIGH" ||
    norm === "CRITICAL" ||
    norm === "MEDIUM" ||
    (score !== undefined && score !== null && score >= 50);

  if (isHigh) {
    return (
      <span className="inline-flex items-center gap-1.5 font-bold pill-danger px-3 py-1 text-xs rounded-full shadow-2xs">
        <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
        <span>HIGH RISK</span>
        {score !== null && score !== undefined && (
          <span className="opacity-90 font-mono text-[11px]">({score})</span>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 font-bold pill-success px-3 py-1 text-xs rounded-full shadow-2xs">
      <span className="w-2 h-2 rounded-full bg-emerald-600" />
      <span>LOW RISK</span>
      {score !== null && score !== undefined && (
        <span className="opacity-90 font-mono text-[11px]">({score})</span>
      )}
    </span>
  );
}

function DecisionBadge({ decision }: { decision?: string | null }) {
  if (!decision) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 solid-tag px-2 py-0.5">
        Pending Review
      </span>
    );
  }

  const map: Record<string, { label: string; className: string }> = {
    confirm_finding: { label: "Confirmed Issue", className: "stat-box-issue text-red-800 font-bold" },
    needs_review: { label: "Under Review", className: "stat-box-review text-amber-900 font-bold" },
    false_positive: { label: "False Positive", className: "stat-box-compliant text-emerald-800 font-bold" },
    mark_for_physical_inspection: {
      label: "Marked For Physical Audit",
      className: "bg-purple-100 text-purple-900 border border-purple-300 font-bold",
    },
  };

  const item = map[decision] || { label: decision, className: "solid-tag text-slate-800 font-bold" };
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded ${item.className}`}>
      {item.label}
    </span>
  );
}

export default function SupplyInspectionDashboard() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<SupplyInspectionDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter & Search State
  const [riskFilter, setRiskFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"risk_desc" | "risk_asc" | "conf_desc" | "name" | "order">("risk_desc");

  // Selected Product for Evidence Lens Modal
  const [selectedProduct, setSelectedProduct] = useState<SupplyProduct | null>(null);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const [decisionNote, setDecisionNote] = useState("");

  const loadConsignment = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await supplyApi.getDetail(id);
      setData(res);
    } catch (err: any) {
      setError(err.message || "Failed to load supply inspection data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConsignment();
  }, [id]);

  // Handle Inspector Decision Submit
  const handleDecision = async (
    decisionType: "confirm_finding" | "needs_review" | "false_positive" | "mark_for_physical_inspection"
  ) => {
    if (!id || !selectedProduct) return;
    setIsSubmittingDecision(true);
    try {
      await supplyApi.recordDecision(id, selectedProduct.product_id, {
        decision: decisionType,
        note: decisionNote || undefined,
      });

      // Update local state instantly
      setData((prev) => {
        if (!prev) return prev;
        const updatedProds = prev.products.map((p) =>
          p.product_id === selectedProduct.product_id
            ? {
                ...p,
                inspector_decision: decisionType,
                inspector_note: decisionNote,
                reviewed_at: new Date().toISOString(),
              }
            : p
        );
        return { ...prev, products: updatedProds };
      });

      setSelectedProduct((prev) =>
        prev
          ? {
              ...prev,
              inspector_decision: decisionType,
              inspector_note: decisionNote,
              reviewed_at: new Date().toISOString(),
            }
          : null
      );
      setDecisionNote("");
    } catch (err: any) {
      alert(err.message || "Failed to submit inspector decision.");
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    if (!data || !data.products) return [];

    return data.products
      .filter((prod) => {
        // Risk Filter
        if (riskFilter !== "ALL") {
          if (prod.risk_level?.toUpperCase() !== riskFilter) return false;
        }

        // Category / Finding Filter
        if (categoryFilter !== "ALL") {
          const cat = categoryFilter.toLowerCase();
          const hasFinding = prod.findings.some(
            (f) =>
              f.field.toLowerCase().includes(cat) ||
              f.title?.toLowerCase().includes(cat) ||
              f.description?.toLowerCase().includes(cat)
          );
          if (!hasFinding) return false;
        }

        // Search Query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = prod.product_name?.toLowerCase().includes(q);
          const matchId = prod.product_id.toLowerCase().includes(q);
          const matchFile = prod.file_name.toLowerCase().includes(q);
          const matchFinding = prod.findings.some(
            (f) =>
              f.title?.toLowerCase().includes(q) ||
              f.description?.toLowerCase().includes(q) ||
              f.rule_reference?.toLowerCase().includes(q)
          );
          if (!matchName && !matchId && !matchFile && !matchFinding) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "risk_desc") {
          return (b.risk_score || 0) - (a.risk_score || 0);
        }
        if (sortBy === "risk_asc") {
          return (a.risk_score || 0) - (b.risk_score || 0);
        }
        if (sortBy === "conf_desc") {
          return (b.confidence || 0) - (a.confidence || 0);
        }
        if (sortBy === "name") {
          return (a.product_name || "").localeCompare(b.product_name || "");
        }
        return a.product_index - b.product_index;
      });
  }, [data, riskFilter, categoryFilter, searchQuery, sortBy]);

  if (loading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center gap-3" style={{ background: BG, minHeight: "100%" }}>
        <Loader2 size={32} className="animate-spin text-sky-600" />
        <span className="text-sm font-semibold text-slate-700">Loading supply consignment intelligence...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 max-w-lg mx-auto" style={{ background: BG, minHeight: "100%" }}>
        <div className="solid-card rounded-2xl p-6 text-center space-y-4 bg-white border border-slate-200">
          <AlertCircle size={32} className="mx-auto text-rose-600" />
          <h2 className="font-bold text-base text-slate-900">Consignment Not Found</h2>
          <p className="text-xs text-slate-600">{error || "Unable to load the requested supply inspection."}</p>
          <Link to="/app/supply-inspection" className="btn-primary px-4 py-2 text-xs inline-block no-underline">
            New Supply Inspection
          </Link>
        </div>
      </div>
    );
  }

  const topFlaggedProduct = data.products.find((p) => p.risk_level === "HIGH") || data.products[0];

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 mb-1">
            <Link to="/app/dashboard" className="hover:underline no-underline text-slate-500">
              Dashboard
            </Link>
            <span>/</span>
            <span className="font-mono text-sky-800">{data.supply_id}</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Supply Risk Overview & Priority Queue
            </h1>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200 uppercase">
              {data.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-3 flex-wrap">
            <span>Supplier: <strong>{data.supplier}</strong></span> &bull;
            <span>Category: <strong>{data.category}</strong></span> &bull;
            <span>Location: <strong>{data.location}</strong></span> &bull;
            <span>Inspector: <strong>{data.inspector_name}</strong></span>
          </p>
        </div>

        {/* Header Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={loadConsignment}
            className="btn-secondary p-2.5"
            title="Refresh Consignment"
          >
            <RefreshCw size={15} />
          </button>
          <a
            href={supplyApi.getExportUrl(data.supply_id, "csv")}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary px-4 py-2.5 text-xs font-bold flex items-center gap-2 cursor-pointer no-underline"
          >
            <Download size={15} className="text-sky-600" />
            <span>EXPORT REPORT</span>
          </a>
          <Link
            to="/app/supply-inspection"
            className="btn-primary px-4 py-2.5 text-xs flex items-center gap-1.5"
          >
            <Boxes size={15} /> New Supply
          </Link>
        </div>
      </div>

      {/* ── THE "WOW" MOMENT: TRANSFORMATION BANNER ─────────────────────────── */}
      <div className="solid-dark-box rounded-2xl p-6 shadow-xl text-white relative overflow-hidden">
        <div className="relative z-10 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-[11px] font-mono font-extrabold uppercase tracking-widest text-sky-400">
              SUPPLY SCREENING COMPLETE &bull; RAPID TRIAGE ACTIVE
            </span>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-red-500/20 text-red-300 border border-red-500/50 animate-pulse">
              INSPECTION PRIORITY: {data.priority_level}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 items-center">
            <div className="solid-dark-box p-3.5 rounded-xl">
              <div className="text-2xl font-black text-white">{data.total_products}</div>
              <div className="text-[11px] text-slate-300 font-semibold uppercase tracking-wider">Products Screened</div>
            </div>
            <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-500/60 shadow-sm">
              <div className="text-2xl font-black text-red-400">{data.high_risk_count}</div>
              <div className="text-[11px] text-red-200 font-semibold uppercase tracking-wider">High Risk Identified</div>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-950/70 border border-amber-500/60 shadow-sm">
              <div className="text-2xl font-black text-amber-400">{data.medium_risk_count}</div>
              <div className="text-[11px] text-amber-200 font-semibold uppercase tracking-wider">Medium Risk</div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-500/60 shadow-sm">
              <div className="text-2xl font-black text-emerald-400">{data.low_risk_count}</div>
              <div className="text-[11px] text-emerald-200 font-semibold uppercase tracking-wider">Low Risk Routine</div>
            </div>
          </div>

          {/* Recommended Action Callout */}
          <div className="solid-dark-box p-4.5 rounded-xl flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-sky-500 text-slate-950 flex items-center justify-center font-black shadow-sm">
                !
              </div>
              <div>
                <div className="text-xs font-bold text-sky-300 uppercase tracking-wider">RECOMMENDED ACTION</div>
                <div className="text-sm font-semibold text-white">{data.recommended_action}</div>
              </div>
            </div>

            {topFlaggedProduct && (
              <button
                type="button"
                onClick={() => setSelectedProduct(topFlaggedProduct)}
                className="btn-sky-solid px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <span>REVIEW {topFlaggedProduct.product_id}</span>
                <ExternalLink size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── CROSS-PRODUCT PATTERN DETECTION PANEL ───────────────────────────── */}
      {data.pattern_summary && (
        <div className="solid-card rounded-2xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Layers size={18} className="text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Cross-Product Intelligence & Pattern Detection
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Identifies recurring compliance defects, manufacturer clusters, and systemic consignment anomalies.
              </p>
            </div>
            {data.pattern_summary.high_risk_manufacturers && data.pattern_summary.high_risk_manufacturers.length > 0 && (
              <span className="text-xs bg-rose-100 text-rose-800 font-extrabold px-3 py-1 rounded-full border border-rose-200">
                {data.pattern_summary.high_risk_manufacturers.length} Flagged Manufacturer Cluster(s)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Manufacturer Clusters */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Manufacturer Clusters &amp; Non-Compliance Concentration
              </span>
              <div className="space-y-2">
                {data.pattern_summary.manufacturer_clusters && data.pattern_summary.manufacturer_clusters.length > 0 ? (
                  data.pattern_summary.manufacturer_clusters.map((cluster, cIdx) => (
                    <div key={cIdx} className="bg-white p-3 rounded-lg border border-slate-200 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{cluster.manufacturer}</div>
                        <span className="text-[11px] text-slate-500">{cluster.product_count} products screened in batch</span>
                      </div>
                      <div className="text-right">
                        <span className={`font-black text-xs px-2 py-0.5 rounded ${
                          cluster.issue_count > 0 ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                        }`}>
                          {cluster.issue_count} issue{cluster.issue_count === 1 ? "" : "s"}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {Math.round((cluster.issue_rate || 0) * 100)}% defect rate
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-slate-400 py-2 text-center">No concentrated manufacturer anomalies detected.</div>
                )}
              </div>
            </div>

            {/* Recurring Defect Types */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Recurring Consignment Statutory Violations
              </span>
              <div className="space-y-2">
                {data.pattern_summary.recurring_issues && data.pattern_summary.recurring_issues.length > 0 ? (
                  data.pattern_summary.recurring_issues.map((rec, rIdx) => (
                    <div key={rIdx} className="bg-white p-3 rounded-lg border border-slate-200 flex items-center justify-between text-xs">
                      <div className="space-y-0.5">
                        <div className="font-bold text-slate-900">{rec.issue_type}</div>
                        {rec.statutory_rule && (
                          <span className="text-[10px] font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                            {rec.statutory_rule}
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black text-rose-600 bg-rose-50 px-2.5 py-1 rounded-md border border-rose-200">
                          {rec.count} Product{rec.count === 1 ? "" : "s"}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5 uppercase font-semibold">
                          {rec.severity || "CRITICAL"}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-emerald-600 py-2 text-center font-medium">
                    Zero systemic recurring defects identified across consignment.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── FILTER & SEARCH CONTROLS ────────────────────────────────────────── */}
      <div className="solid-card rounded-2xl p-4.5 space-y-3.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products by name, product ID, filename, rule..."
              className="solid-input w-full pl-10 pr-4 py-2.5 text-xs font-medium"
            />
          </div>

          {/* Sort By Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600 shrink-0">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="solid-input px-3.5 py-2.5 text-xs font-bold text-slate-800"
            >
              <option value="risk_desc">Highest Risk First</option>
              <option value="risk_asc">Lowest Risk First</option>
              <option value="conf_desc">Highest Confidence</option>
              <option value="name">Product Name</option>
              <option value="order">Upload Order</option>
            </select>
          </div>
        </div>

        {/* Pills Filters: Risk & Finding Category */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">Risk:</span>
          {["ALL", "HIGH", "MEDIUM", "LOW", "NEEDS_REVIEW"].map((rk) => (
            <button
              key={rk}
              type="button"
              onClick={() => setRiskFilter(rk)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                riskFilter === rk
                  ? "btn-dark-solid"
                  : "solid-tag text-slate-700 hover:bg-slate-200"
              }`}
            >
              {rk.replace("_", " ")}
            </button>
          ))}

          <div className="h-4 w-px bg-slate-300 mx-1.5 hidden sm:block" />

          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">Category:</span>
          {[
            { id: "ALL", label: "All Concerns" },
            { id: "mrp", label: "MRP" },
            { id: "quantity", label: "Net Quantity" },
            { id: "manufacturer", label: "Mandatory Declarations" },
            { id: "consumer", label: "Consumer Care" },
            { id: "date", label: "Date / Batch" },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                categoryFilter === cat.id
                  ? "btn-sky-solid"
                  : "solid-tag text-slate-700 hover:bg-slate-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── PRIORITY INSPECTION QUEUE TABLE ─────────────────────────────────── */}
      <div className="solid-card rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Priority Inspection Queue</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ranked from highest risk to lowest risk for targeted enforcement inspection.
            </p>
          </div>
          <span className="solid-tag px-2.5 py-1 text-xs text-slate-700 font-bold">
            Showing {filteredProducts.length} of {data.total_products} products
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: BG, borderBottom: `1px solid ${BORDER}` }}>
                {["Priority", "Product", "Risk Score", "Primary Finding", "Confidence", "Decision", "Action"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-600">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-xs text-slate-500">
                    No products matching current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((prod, idx) => {
                  const primaryFinding = prod.findings[0];
                  return (
                    <tr
                      key={prod.product_id}
                      className="hover:bg-sky-50/50 transition-colors cursor-pointer group"
                      onClick={() => setSelectedProduct(prod)}
                    >
                      {/* Priority Rank */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-mono font-black text-sm text-sky-700">
                          #{idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                        </span>
                      </td>

                      {/* Product Thumbnail & Name */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 shadow-sm">
                            <img
                              src={apiClient.getStorageUrl(prod.image_url)}
                              alt={prod.product_name || prod.product_id}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-slate-900 truncate">
                              {prod.product_name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                              {prod.product_id} &bull; {prod.file_name}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Risk Score */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <RiskPill level={prod.risk_level} score={prod.risk_score} />
                      </td>

                      {/* Primary Finding */}
                      <td className="px-4 py-3.5 max-w-xs">
                        {primaryFinding ? (
                          <div>
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {primaryFinding.title || primaryFinding.type}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {primaryFinding.description}
                            </div>
                            {primaryFinding.rule_reference && (
                              <span className="solid-tag text-[10px] font-mono text-sky-800 px-1.5 py-0.5 inline-block mt-0.5">
                                {primaryFinding.rule_reference}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-emerald-700 font-medium">No statutory concern detected</span>
                        )}
                      </td>

                      {/* AI Confidence */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <div className="w-12 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${Math.round((prod.confidence || 0.9) * 100)}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono font-bold text-slate-700">
                            {Math.round((prod.confidence || 0.9) * 100)}%
                          </span>
                        </div>
                      </td>

                      {/* Inspector Decision */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <DecisionBadge decision={prod.inspector_decision} />
                      </td>

                      {/* Action */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedProduct(prod);
                          }}
                          className="btn-secondary px-3.5 py-1.5 text-xs flex items-center gap-1 font-bold cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>Review</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── PRODUCT EVIDENCE LENS MODAL ─────────────────────────────────────── */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn">
          <div className="solid-card w-full max-w-5xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden bg-white">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                  <Crop size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>PRODUCT EVIDENCE LENS — {selectedProduct.product_id}</span>
                    <RiskPill level={selectedProduct.risk_level} score={selectedProduct.risk_score} />
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedProduct.product_name} &bull; {selectedProduct.file_name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedProduct(null)}
                className="btn-secondary w-8 h-8 p-0 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="grid md:grid-cols-12 flex-1 overflow-y-auto divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {/* Left Column: Image with Bounding Box Overlays */}
              <div className="md:col-span-7 p-6 solid-dark-box rounded-none border-0 flex flex-col items-center justify-center relative min-h-[380px]">
                <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-black shadow-2xl max-h-[460px] flex items-center justify-center">
                  <img
                    src={apiClient.getStorageUrl(selectedProduct.image_url)}
                    alt={selectedProduct.product_name || "Product"}
                    className="max-h-[440px] w-auto object-contain"
                  />

                  {/* Visual Overlay Bounding Boxes */}
                  {selectedProduct.findings.map((f, fIdx) => {
                    const reg = f.evidence_region;
                    if (!reg || (reg.width === 0 && reg.height === 0)) return null;

                    return (
                      <div
                        key={fIdx}
                        className="absolute border-2 border-amber-400 bg-amber-400/20 rounded pointer-events-none transition-all"
                        style={{
                          left: `${Math.min(70, Math.max(10, reg.x / 8))}%`,
                          top: `${Math.min(70, Math.max(15, reg.y / 8))}%`,
                          width: `${Math.min(45, Math.max(25, reg.width / 8))}%`,
                          height: `${Math.min(30, Math.max(15, reg.height / 8))}%`,
                        }}
                      >
                        <span className="absolute -top-5 left-0 bg-amber-500 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded uppercase font-mono shadow">
                          {f.rule_reference || f.field}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[11px] text-slate-400 mt-3 flex items-center gap-2">
                  <Shield size={13} className="text-sky-400" />
                  <span>Overlay highlights detected statutory declaration regions</span>
                </div>
              </div>

              {/* Right Column: Findings, Risk Reasons, and Inspector Decisions */}
              <div className="md:col-span-5 p-6 space-y-5 bg-white overflow-y-auto">
                {/* Statutory Flagged Inconsistencies / Priority Reasons */}
                {selectedProduct.priority_reasons && selectedProduct.priority_reasons.length > 0 && (
                  <div className="solid-card p-4 rounded-xl space-y-2.5 bg-rose-50/70 border border-rose-200">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-rose-900 flex items-center gap-1.5">
                        <AlertTriangle size={14} className="text-rose-600" /> Statutory Inconsistencies ({selectedProduct.priority_reasons.length})
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-200 text-rose-800">
                        Flagged For Review
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selectedProduct.priority_reasons.map((reason, rIdx) => {
                        const cleanReason = reason.replace(/^⚠+\s*/, "");
                        return (
                          <span
                            key={rIdx}
                            className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white text-rose-900 border border-rose-200 shadow-2xs flex items-center gap-1"
                          >
                            <span className="text-rose-500 font-bold">⚠</span>
                            <span>{cleanReason}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Explainable Risk Score Breakdown */}
                {selectedProduct.score_breakdown && (
                  <div className="solid-card p-4 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-slate-700">Explainable Risk Score</span>
                      <span className="text-sm font-black text-red-600">
                        {selectedProduct.score_breakdown.risk_score} / 100
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {selectedProduct.score_breakdown.reasons.map((r, rIdx) => (
                        <div key={rIdx} className="text-xs flex items-start justify-between gap-2">
                          <span className="text-slate-600">
                            &bull; {r.factor} {r.rule && <span className="font-mono text-[10px] text-slate-400">({r.rule})</span>}
                          </span>
                          <span className="font-bold text-red-700 shrink-0">+{r.points}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Declarations Status Checklist */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Package Declarations Status
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {[
                      { label: "MRP", key: "mrp" },
                      { label: "Net Quantity", key: "net_quantity" },
                      { label: "Manufacturer", key: "manufacturer" },
                      { label: "Date / Batch", key: "date" },
                      { label: "Consumer Information", key: "consumer_care" },
                    ].map((dec) => {
                      const valObj = selectedProduct.declarations?.[dec.key];
                      const hasVal = valObj && valObj.value;
                      return (
                        <div key={dec.key} className="solid-card p-2.5 rounded-lg flex items-center justify-between">
                          <span className="font-semibold text-slate-800">{dec.label}</span>
                          {hasVal ? (
                            <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                              <CheckCircle size={13} /> Detected
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
                              <AlertTriangle size={13} /> Needs Review
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Findings List */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Statutory Findings ({selectedProduct.findings.length})
                  </div>
                  <div className="space-y-2">
                    {selectedProduct.findings.length === 0 ? (
                      <div className="stat-box-compliant p-3 rounded-xl text-emerald-900 text-xs font-semibold">
                        No non-compliance issues flagged for this commodity.
                      </div>
                    ) : (
                      selectedProduct.findings.map((f, idx) => (
                        <div key={idx} className="solid-card p-3.5 rounded-xl space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                            <span>{f.title || f.type}</span>
                            <span className="solid-tag text-[10px] font-mono text-sky-800 px-2 py-0.5">
                              {f.rule_reference}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">{f.description}</p>
                          <div className="text-[10px] text-slate-400 font-mono">
                            Confidence: {Math.round(f.confidence * 100)}% &bull; Severity: {f.severity.toUpperCase()}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Human-in-the-Loop Inspector Decision */}
                <div className="solid-card p-4 rounded-xl space-y-3 bg-slate-50">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                      Inspector Verification Action
                    </span>
                    <DecisionBadge decision={selectedProduct.inspector_decision} />
                  </div>

                  <input
                    type="text"
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Optional inspector audit note..."
                    className="solid-input w-full px-3.5 py-2 text-xs"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isSubmittingDecision}
                      onClick={() => handleDecision("confirm_finding")}
                      className="btn-danger px-3 py-2 text-xs font-bold disabled:opacity-50"
                    >
                      Confirm Finding
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingDecision}
                      onClick={() => handleDecision("mark_for_physical_inspection")}
                      className="btn-purple-solid px-3 py-2 text-xs font-bold disabled:opacity-50"
                    >
                      Mark Physical Inspection
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingDecision}
                      onClick={() => handleDecision("needs_review")}
                      className="btn-warning-solid px-3 py-2 text-xs font-bold disabled:opacity-50"
                    >
                      Needs Review
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingDecision}
                      onClick={() => handleDecision("false_positive")}
                      className="btn-success px-3 py-2 text-xs font-bold disabled:opacity-50"
                    >
                      False Positive
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
