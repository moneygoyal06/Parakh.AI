
export interface RuleResultItem {
  id: string;
  title: string;
  severity: 'Critical' | 'Major' | 'Minor' | string;
  expected: string;
  description?: string | null;
  statutory_reference?: string | null;
  detected?: string | null;
  status: 'PASS' | 'FAIL' | string;
  reason?: string | null;
}

export interface ComplianceAssessmentSummary {
  critical_failed: number;
  major_failed: number;
  passed: number;
  total_rules: number;
}

export interface ViolationSummary {
  critical: string[];
  major: string[];
}

export interface LegalMetrologyAssessment {
  status: 'APPROVED' | 'REJECTED' | string;
  approved: boolean;
  score: number;
  summary: ComplianceAssessmentSummary;
  rules: RuleResultItem[];
  violations: ViolationSummary;
}

export interface InspectionCreateRequest {
  inspector_id?: number;
  inspection_type?: string;
  location?: string;
  category?: string;
}

export interface InspectionCreateResponse {
  inspection_id: string;
  status: string;
}

export interface ImageUploadResponse {
  image_id: string;
  inspection_id: string;
  image_type: string;
  file_name: string;
  status: string;
}

export interface DeclarationField {
  value?: string | null;
  confidence?: number | null;
}

export interface ProductDetail {
  name?: string | null;
  category?: string | null;
  pack_size?: string | null;
}

export interface FindingDecision {
  inspector_id: number;
  decision: string;
  note?: string | null;
}

export interface BackendFinding {
  id: number;
  finding_id: string;
  field: string;
  status: "POTENTIAL_ISSUE" | "PASS" | "NEEDS_REVIEW" | string;
  reason?: string | null;
  confidence?: number | null;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | string;
  rule_reference?: string | null;
  rule_id?: string | null;
  title?: string | null;
  detected?: string | null;
  expected?: string | null;
  recommendation?: string | null;
  crop_path?: string | null;
  image_id?: string | null;
  image_type?: string | null;
  bounding_box?: { x: number; y: number; width: number; height: number } | null;
  decisions?: FindingDecision[];
}

export interface ImageDetailResponse {
  image_id: string;
  inspection_id: string;
  file_name: string;
  image_type: string;
  width: number;
  height: number;
  created_at: string;
}

export interface BackendEvidence {
  id: number;
  finding_id: string;
  image_id?: string | null;
  image_type?: string | null;
  bbox: number[];
  crop_path?: string | null;
}

export interface BackendRisk {
  score: number;
  level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | string;
}

export interface ImageQualityInfo {
  score: number;
  breakdown?: {
    resolution: number;
    sharpness: number;
    text_visibility: number;
    glare: number;
  };
  enhancement_recommended?: boolean;
  status?: string;
  reasons?: string[];
  dimensions?: { width: number; height: number };
}

export interface ImageEnhancementInfo {
  original_url?: string;
  enhanced_url?: string;
  was_enhanced?: boolean;
  status?: string;
  label?: string;
}

export interface FlorenceVisualInfo {
  package_type?: string;
  regions?: Record<string, any>;
  visual_readings?: Record<string, any>;
  suspicious_areas?: any[];
  has_tampering_signs?: boolean;
  tampering_description?: string;
  visual_confidence?: number;
}

export interface ReadabilityInfo {
  status: "PASS" | "REVIEW" | "INSUFFICIENT_IMAGE" | string;
  score: number;
  estimated_char_height_px?: number;
  estimated_char_height_mm?: number;
  contrast_ratio?: number;
  text_clarity?: string;
  obstruction_detected?: boolean;
  summary: string;
  reasons?: string[];
}

export interface MRPTamperingInfo {
  is_tampering_suspected: boolean;
  tampering_type?: string | null;
  confidence: number;
  detected_prices?: number[];
  primary_mrp?: number | null;
  secondary_mrp?: number | null;
  details: string;
  action_recommendation?: string;
}

export interface ReceiptCrossCheckInfo {
  receipt_provided: boolean;
  product_match?: boolean;
  shop_match?: boolean;
  receipt_date_detected?: boolean;
  package_mrp?: number | null;
  receipt_price?: number | null;
  excess_amount?: number | null;
  has_overcharging: boolean;
  summary: string;
  status: string;
}

export interface ConfidenceDecompositionInfo {
  image_quality: number;
  ocr_confidence: number;
  location_consistency: number;
  shop_verification: number;
  evidence_completeness: number;
  cross_source_agreement: number;
  overall_evidence_confidence: number;
  disclaimer: string;
}

export interface ProductPassportInfo {
  product: string;
  brand: string;
  manufacturer: string;
  category: string;
  declared_mrp: string;
  net_quantity: string;
  total_inspections: number;
  previous_potential_issues: number;
  resolved_cases: number;
  pending_reviews: number;
  passport_status: string;
}

export interface ShopHistoryInfo {
  shop_name: string;
  previous_inspections: number;
  potential_issues: number;
  resolved: number;
  under_review: number;
  common_issues: string[];
  verification_status: string;
}

export interface InspectionDetailResponse {
  inspection_id: string;
  status: string;
  product?: ProductDetail | null;
  declarations?: Record<string, DeclarationField> | null;
  findings: BackendFinding[];
  evidence: BackendEvidence[];
  images?: ImageDetailResponse[];
  risk?: BackendRisk | null;
  compliance_assessment?: LegalMetrologyAssessment | null;
  approved?: boolean | null;
  compliance_score?: number | null;
  risk_score?: number | null;
  risk_level?: string | null;
  summary?: any | null;
  inspector_review: {
    status: string;
  };
  image_quality?: ImageQualityInfo | null;
  image_enhancement?: ImageEnhancementInfo | null;
  florence_visual?: FlorenceVisualInfo | null;
  readability?: ReadabilityInfo | null;
  mrp_tampering?: MRPTamperingInfo | null;
  receipt_cross_check?: ReceiptCrossCheckInfo | null;
  evidence_verification?: any | null;
  confidence_breakdown?: ConfidenceDecompositionInfo | null;
  product_passport?: ProductPassportInfo | null;
  shop_history?: ShopHistoryInfo | null;
}

export interface InspectorVerificationRequest {
  inspector_id: number;
  decision: "VERIFIED" | "REJECTED" | "FALSE_POSITIVE" | "NEEDS_FURTHER_REVIEW" | string;
  note?: string | null;
}

export interface InspectorVerificationResponse {
  finding_id: string;
  decision: string;
  inspector_id: number;
  status: string;
}

export interface ReportMetadata {
  title: string;
  platform: string;
  generated_at: string;
  inspection_id: string;
  inspector_id?: number | null;
  inspection_type: string;
  location?: string | null;
}

export interface ReportResponse {
  report_metadata: ReportMetadata;
  product_details?: ProductDetail | null;
  statutory_declarations: Record<string, DeclarationField>;
  findings_summary: BackendFinding[];
  evidence_references: BackendEvidence[];
  risk_assessment?: BackendRisk | null;
  inspection_status: string;
  inspector_review: {
    status: string;
  };
  report_file?: string;
}

export interface InspectionSummaryResponse {
  inspection_id: string;
  status: string;
  inspector_id?: number | null;
  inspection_type?: string | null;
  location?: string | null;
  category?: string | null;
  created_at?: string | null;
  product_name?: string | null;
  findings_count: number;
  risk_score?: number | null;
  risk_level?: string | null;
  review_status: string;
}

export interface DashboardStatsResponse {
  today_inspections: number;
  pending_review: number;
  high_risk: number;
  completed: number;
  total_inspections: number;
}
