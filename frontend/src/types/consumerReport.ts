export type ViolationType =
  | "MRP Overcharging"
  | "GST Charged Above MRP"
  | "MRP Alteration / Tampering"
  | "Missing / Incorrect Declaration"
  | "Short Quantity Suspected"
  | "Other Legal Metrology Issue";

export type ProductCategory =
  | "Packaged Food"
  | "Beverage"
  | "Grocery"
  | "Personal Care"
  | "Household"
  | "Other";

export type EvidenceCategory =
  | "Product / MRP"
  | "Bill / Receipt"
  | "Shop / Counter"
  | "Other";

export interface EvidenceItem {
  id?: string;
  complaint_id?: string;
  category: EvidenceCategory;
  type?: string;
  name: string;
  dataUrl?: string;
  data_url?: string;
  url?: string;
  image_url?: string;
  original_image_url?: string;
  enhanced_image_url?: string;
  enhancement_label?: string;
  quality_rating?: string;
  quality_score?: number;
  ocr_text?: string;
  timestamp: string;
  captured_at?: string;
  latitude?: number;
  longitude?: number;
  device_accuracy?: number;
  notes?: string;
  caption?: string;
}

export interface OCRAnalysisResult {
  score: number;
  status: "GREEN" | "AMBER" | "RED" | string;
  verdict: string;
  mrp_matched?: boolean;
  charged_price_matched?: boolean;
  brand_matched?: boolean;
  shop_matched?: boolean;
  matched_fields: string[];
  discrepancies: string[];
  extracted_lines: string[];
  item_count?: number;
  confidence_breakdown?: {
    location_consistency: number;
    image_quality: number;
    ocr_confidence: number;
    product_match: number;
    mrp_match: number;
    receipt_match: number;
    shop_match: number;
    cross_source_agreement: number;
  };
  potential_issue_summary?: string;
  statutory_disclaimer?: string;
  items_detail?: any[];
}

export interface InspectorActionLog {
  timestamp: string;
  action: string;
  status?: string;
  inspector_name: string;
  note: string;
}

export type ReportStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "NEW"
  | "EVIDENCE_REVIEW"
  | "ASSIGNED"
  | "UNDER REVIEW"
  | "INSPECTOR_REVIEW"
  | "VERIFICATION REQUIRED"
  | "FIELD INSPECTION"
  | "PHYSICAL_VERIFICATION"
  | "RESOLVED"
  | "DISMISSED"
  | "DUPLICATE"
  | "CLOSED";

export type PriorityLevel = "HIGH" | "MEDIUM" | "LOW";

export interface ConsumerReport {
  id: number;
  report_id: string;
  user_id?: number;
  user_name?: string;
  user_email?: string;
  inspection_id?: string;

  // Reporter
  reporter_name?: string;
  reporter_mobile?: string;

  // Shop & Location
  shop_name?: string;
  shopkeeper_name?: string;
  shop_address?: string;
  city?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  location?: string;

  // Consumer Real Geolocation & Proximity Verification
  consumer_latitude?: number;
  consumer_longitude?: number;
  consumer_address?: string;
  shop_proximity_distance?: number;
  shop_location_status?: string;

  // Product details
  product_name?: string;
  brand?: string;
  category?: string;
  barcode?: string;
  batch_number?: string;

  // Pricing & Violation
  violation_type?: ViolationType | string;
  mrp?: number;
  charged_price?: number;
  excess_amount?: number;
  purchase_date?: string;
  purchase_time?: string;
  reason: string;
  description: string;

  // Routing & Authority
  status: ReportStatus | string;
  priority?: PriorityLevel | string;
  priority_reasons?: string[];
  assigned_state?: string;
  assigned_city?: string;
  assigned_authority?: string;

  // Attached media & logs
  evidence_items?: EvidenceItem[];
  action_logs?: InspectorActionLog[];
  ocr_analysis?: OCRAnalysisResult | any;

  created_at: string;
  updated_at?: string;
}

export interface CreateConsumerReportPayload {
  reporter_name: string;
  reporter_mobile: string;
  shop_name: string;
  shopkeeper_name?: string;
  shop_address: string;
  city: string;
  state: string;
  latitude?: number;
  longitude?: number;
  location?: string;

  // Consumer Real Geolocation
  consumer_latitude?: number;
  consumer_longitude?: number;
  consumer_address?: string;

  product_name: string;
  brand?: string;
  category: ProductCategory | string;
  barcode?: string;
  batch_number?: string;

  violation_type: ViolationType | string;
  mrp: number;
  charged_price: number;
  excess_amount?: number;
  purchase_date: string;
  purchase_time: string;
  reason?: string;
  description: string;

  evidence_items: EvidenceItem[];
  ocr_analysis?: OCRAnalysisResult | any;
}

export interface InspectorActionPayload {
  action: string;
  status?: ReportStatus | string;
  note?: string;
  inspector_name?: string;
}
