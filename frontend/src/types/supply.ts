export interface EvidenceRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SupplyFinding {
  type: string;
  field: string;
  severity: "high" | "medium" | "low" | string;
  confidence: number;
  rule_reference?: string | null;
  title?: string | null;
  description?: string | null;
  evidence_region?: EvidenceRegion | null;
}

export interface ScoreReason {
  factor: string;
  points: number;
  rule?: string | null;
  detail?: string | null;
}

export interface SupplyScoreBreakdown {
  risk_score: number;
  risk_level: "HIGH" | "MEDIUM" | "LOW" | "NEEDS_REVIEW" | string;
  reasons: ScoreReason[];
}

export interface RecurringPattern {
  pattern_type: string;
  title: string;
  description: string;
  affected_product_ids: string[];
  affected_count: number;
  severity: "HIGH" | "MEDIUM" | "INFO" | string;
  recommendation: string;
}

export interface BatchPatternSummary {
  has_recurring_patterns: boolean;
  patterns: RecurringPattern[];
  top_affected_manufacturer?: string | null;
  common_violation_category?: string | null;
  neutral_advisory: string;
}

export interface SupplyProduct {
  id: number;
  product_id: string;
  product_index: number;
  image_url: string;
  file_name: string;
  product_name?: string | null;
  status: "READY" | "PROCESSING" | "PROCESSED" | "FAILED" | string;
  risk_score?: number | null;
  risk_level?: "HIGH" | "MEDIUM" | "LOW" | "NEEDS_REVIEW" | string | null;
  confidence?: number | null;
  error_message?: string | null;
  declarations?: Record<string, { value?: string | null; confidence?: number | null }> | null;
  findings: SupplyFinding[];
  score_breakdown?: SupplyScoreBreakdown | null;
  inspector_decision?: "confirm_finding" | "needs_review" | "false_positive" | "mark_for_physical_inspection" | string | null;
  inspector_note?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  priority_reasons?: string[];
  image_quality?: { score: number; status: string; enhancement_recommended: boolean; reasons: string[] };
  enhanced_image_url?: string | null;
}

export interface SupplyInspectionCreateRequest {
  supplier?: string;
  category?: string;
  location?: string;
  inspector_id?: number;
  inspector_name?: string;
  notes?: string;
}

export interface SupplyInspectionResponse {
  supply_inspection_id: string;
  total_images: number;
  status: string;
  created_at: string;
}

export interface SupplyInspectionStatusResponse {
  supply_id: string;
  total: number;
  processed: number;
  failed: number;
  analyzing?: number;
  status: "CREATED" | "PROCESSING" | "COMPLETED" | "FAILED" | string;
  current_stage?: string | null;
  high_risk_count: number;
  medium_risk_count: number;
  low_risk_count: number;
  review_count: number;
}

export interface SupplyInspectionDetailResponse {
  supply_id: string;
  supplier?: string | null;
  category?: string | null;
  location?: string | null;
  inspector_name?: string | null;
  status: string;
  current_stage?: string | null;
  created_at: string;
  total_products: number;
  processed_products: number;
  failed_products: number;
  high_risk_count: number;
  medium_risk_count: number;
  low_risk_count: number;
  review_count: number;
  priority_level: "HIGH" | "MEDIUM" | "LOW" | string;
  recommended_action: string;
  pattern_summary?: BatchPatternSummary | null;
  products: SupplyProduct[];
}

export interface InspectorDecisionRequest {
  decision: "confirm_finding" | "needs_review" | "false_positive" | "mark_for_physical_inspection" | string;
  note?: string;
}

export interface InspectorDecisionResponse {
  product_id: string;
  inspector_decision: string;
  reviewed_at: string;
  status: string;
}

export interface SupplyInspectionSummaryItem {
  supply_id: string;
  supplier?: string | null;
  category?: string | null;
  location?: string | null;
  status: string;
  total_products: number;
  high_risk_count: number;
  medium_risk_count: number;
  low_risk_count: number;
  created_at: string;
}
