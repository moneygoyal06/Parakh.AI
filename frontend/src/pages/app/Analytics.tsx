import { useState, useEffect } from "react";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { inspectionsApi } from "../../services/api";
import type { DashboardStatsResponse, InspectionSummaryResponse } from "../../types/api";
import { TrendingUp, CheckCircle, AlertTriangle, Clock, BarChart3, RefreshCw } from "lucide-react";
import { getSolidIconBadgeProps } from "../../utils/iconBadge";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

function StatTile({ icon: Icon, label, value, color }: { icon: any; label: string; value: string | number; color: string }) {
  const badge = getSolidIconBadgeProps(color);
  return (
    <div className="solid-card rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <div className={`w-8 h-8 solid-icon-badge ${badge.className}`}>
          <Icon size={16} strokeWidth={2} style={{ color: badge.text }} />
        </div>
      </div>
      <div className="font-bold text-2xl mb-0.5" style={{ color: TXT }}>{value}</div>
      <div className="text-xs font-medium" style={{ color: TXT2 }}>{label}</div>
    </div>
  );
}

const customTooltipStyle = {
  background: "white",
  border: `1px solid ${BORDER}`,
  borderRadius: "8px",
  fontSize: "12px",
  color: TXT,
  boxShadow: "0 4px 12px rgba(10,37,64,0.08)",
};

export default function Analytics() {
  const [stats, setStats] = useState<DashboardStatsResponse>({
    today_inspections: 0,
    pending_review: 0,
    high_risk: 0,
    completed: 0,
    total_inspections: 0,
  });
  const [inspections, setInspections] = useState<InspectionSummaryResponse[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsData, listData] = await Promise.all([
        inspectionsApi.getDashboardStats(),
        inspectionsApi.getAll(0, 200),
      ]);
      setStats(statsData);
      setInspections(listData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const lowRiskCount = inspections.filter(i => (i.risk_level || "LOW").toUpperCase() === "LOW").length;
  const medRiskCount = inspections.filter(i => (i.risk_level || "").toUpperCase() === "MEDIUM").length;
  const highRiskCount = stats.high_risk;

  const riskDistribution = [
    { name: "Low Risk", value: lowRiskCount || 1, color: "#16803C" },
    { name: "Medium Risk", value: medRiskCount, color: "#C77C02" },
    { name: "High Risk", value: highRiskCount, color: "#C62828" },
  ];

  const complianceStatus = [
    { name: "Verified / Completed", value: stats.completed, color: "#16803C" },
    { name: "Pending Review", value: stats.pending_review, color: "#C77C02" },
    { name: "Other Active", value: Math.max(0, stats.total_inspections - stats.completed - stats.pending_review), color: "#1769E0" },
  ];

  // Category breakdown
  const categoryCounts: Record<string, number> = {};
  inspections.forEach(i => {
    const c = i.category || "General";
    categoryCounts[c] = (categoryCounts[c] || 0) + 1;
  });
  const categoryData = Object.entries(categoryCounts).map(([cat, count]) => ({
    category: cat,
    count,
  }));

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold mb-1" style={{ color: N }}>Inspection Analytics</h1>
          <p className="text-sm" style={{ color: TXT2 }}>Real-time statistics and compliance metrics from live database</p>
        </div>
        <button
          onClick={loadData}
          className="p-2.5 rounded-lg border bg-white hover:bg-gray-50 transition-colors"
          style={{ borderColor: BORDER, color: TXT2 }}
          title="Refresh"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatTile icon={BarChart3} label="Total Inspections" value={stats.total_inspections} color={B} />
        <StatTile icon={Clock} label="Pending Review" value={stats.pending_review} color="#C77C02" />
        <StatTile icon={AlertTriangle} label="High Risk Flagged" value={stats.high_risk} color="#C62828" />
        <StatTile icon={CheckCircle} label="Completed & Verified" value={stats.completed} color="#16803C" />
      </div>

      {/* Charts 2-col */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Risk Distribution */}
        <div className="solid-card rounded-2xl p-5">
          <div className="font-semibold text-sm mb-1" style={{ color: N }}>Risk Distribution</div>
          <div className="text-xs mb-4" style={{ color: TXT2 }}>Breakdown across all inspected commodities</div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={riskDistribution} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value">
                  {riskDistribution.map((entry, idx) => (
                    <Cell key={`cell-${idx}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={customTooltipStyle} />
                <Legend iconSize={8} wrapperStyle={{ fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Compliance Status */}
        <div className="solid-card rounded-2xl p-5">
          <div className="font-semibold text-sm mb-1" style={{ color: N }}>Verification Status</div>
          <div className="text-xs mb-4" style={{ color: TXT2 }}>Inspector verification progress across cases</div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={complianceStatus} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value">
                  {complianceStatus.map((entry, idx) => (
                    <Cell key={`cell-cs-${idx}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={customTooltipStyle} />
                <Legend iconSize={8} wrapperStyle={{ fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category breakdown bar chart */}
      {categoryData.length > 0 && (
        <div className="solid-card rounded-2xl p-5">
          <div className="font-semibold text-sm mb-1" style={{ color: N }}>Commodity Category Breakdown</div>
          <div className="text-xs mb-4" style={{ color: TXT2 }}>Distribution of inspections by product category</div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F0F4F8" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: TXT2 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: TXT2 }} />
                <Tooltip contentStyle={customTooltipStyle} />
                <Bar dataKey="count" name="Inspections" fill={B} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
