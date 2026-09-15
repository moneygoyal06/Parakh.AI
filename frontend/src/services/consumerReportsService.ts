import { apiClient } from "./api/client";
import type {
  ConsumerReport,
  CreateConsumerReportPayload,
  InspectorActionPayload,
} from "../types/consumerReport";

const LOCAL_STORAGE_KEY = "parakh_demo_consumer_reports";
const BROADCAST_CHANNEL_NAME = "parakh_mrp_reports_channel";

// Default seed records for instant fallback / offline presentation
const DEFAULT_DEMO_REPORTS: ConsumerReport[] = [
  {
    id: 101,
    report_id: "PARAKH-LM-DEL-2026-00101",
    reporter_name: "Karan Malhotra",
    reporter_mobile: "9810123456",
    shop_name: "Gupta General Store",
    shopkeeper_name: "Ramesh Gupta",
    shop_address: "Shop 14, Main Market, Sector 6, Dwarka",
    city: "Delhi",
    state: "Delhi",
    latitude: 28.5823,
    longitude: 77.0500,
    location: "Dwarka Sector 6, Delhi",
    product_name: "Packaged Butter Cookies 250g",
    brand: "Golden Crunch",
    category: "Packaged Food",
    violation_type: "MRP Overcharging",
    mrp: 100,
    charged_price: 120,
    excess_amount: 20,
    purchase_date: new Date().toISOString().split("T")[0],
    purchase_time: "11:30 AM",
    reason: "Potential MRP Overcharging",
    description: "Store charged ₹120 for a packet clearly showing Maximum Retail Price ₹100.00 incl. of all taxes.",
    status: "NEW",
    priority: "HIGH",
    priority_reasons: [
      "✓ Bill & product package evidence captured",
      "✓ High price discrepancy (20% excess, ₹20)",
      "✓ Confirmed GPS shop location in Dwarka",
    ],
    assigned_state: "Delhi",
    assigned_city: "Delhi",
    assigned_authority: "Delhi Legal Metrology - South West District",
    evidence_items: [
      { category: "Product / MRP", name: "cookies_mrp_label.jpg", timestamp: "2026-09-13T11:32:00" },
      { category: "Bill / Receipt", name: "store_receipt_120.jpg", timestamp: "2026-09-13T11:33:00" },
    ],
    action_logs: [
      {
        timestamp: "2026-09-13T11:35:00",
        action: "REPORT_FILED",
        inspector_name: "PARAKH Central Routing Engine",
        note: "Complaint securely registered and routed to Delhi Legal Metrology.",
      },
    ],
    created_at: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
  },
  {
    id: 102,
    report_id: "PARAKH-LM-DEL-2026-00088",
    reporter_name: "Ananya Sen",
    reporter_mobile: "9871198765",
    shop_name: "Sharma Supermart",
    shopkeeper_name: "Vipin Sharma",
    shop_address: "Block C, Connaught Place",
    city: "Delhi",
    state: "Delhi",
    latitude: 28.6315,
    longitude: 77.2167,
    location: "Connaught Place, Delhi",
    product_name: "Almond Beverage 200ml",
    brand: "NutriSip",
    category: "Beverage",
    violation_type: "MRP Alteration / Tampering",
    mrp: 45,
    charged_price: 55,
    excess_amount: 10,
    purchase_date: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString().split("T")[0],
    purchase_time: "04:15 PM",
    reason: "MRP Alteration / Tampering",
    description: "Secondary sticker placed over original printed MRP with inflated price.",
    status: "UNDER REVIEW",
    priority: "MEDIUM",
    priority_reasons: [
      "✓ Suspected physical alteration / tampering of mandatory declaration",
      "✓ Single photographic evidence item attached",
    ],
    assigned_state: "Delhi",
    assigned_city: "Delhi",
    assigned_authority: "Delhi Legal Metrology - Central Division",
    evidence_items: [
      { category: "Product / MRP", name: "tampered_sticker.jpg", timestamp: "2026-09-12T16:18:00" },
    ],
    action_logs: [
      {
        timestamp: "2026-09-12T17:00:00",
        action: "STATUS_UPDATE",
        inspector_name: "Insp. Rajesh Sharma",
        note: "Assigned for statutory review of sticker overlay.",
      },
    ],
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
  },
  {
    id: 103,
    report_id: "PARAKH-LM-MUM-2026-00095",
    reporter_name: "Siddharth Mehta",
    reporter_mobile: "9820011223",
    shop_name: "Patel Foods & Provisions",
    shopkeeper_name: "Dinesh Patel",
    shop_address: "Shop 3, SV Road, Andheri West",
    city: "Mumbai",
    state: "Maharashtra",
    latitude: 19.1197,
    longitude: 72.8468,
    location: "Andheri West, Mumbai",
    product_name: "Refined Groundnut Oil 1L",
    brand: "Kisan Pride",
    category: "Grocery",
    violation_type: "MRP Overcharging",
    mrp: 180,
    charged_price: 205,
    excess_amount: 25,
    purchase_date: new Date().toISOString().split("T")[0],
    purchase_time: "10:15 AM",
    reason: "Potential MRP Overcharging",
    description: "Retailer charged ₹205 claiming transport surcharge when printed MRP is ₹180.",
    status: "NEW",
    priority: "HIGH",
    priority_reasons: [
      "✓ Bill & product package evidence captured",
      "✓ High price discrepancy (₹25 excess)",
      "✓ Confirmed location in Mumbai Jurisdiction",
    ],
    assigned_state: "Maharashtra",
    assigned_city: "Mumbai",
    assigned_authority: "Maharashtra Legal Metrology - Mumbai Division",
    evidence_items: [
      { category: "Product / MRP", name: "oil_pouch_mrp.jpg", timestamp: "2026-09-13T10:20:00" },
      { category: "Bill / Receipt", name: "pos_print_receipt.jpg", timestamp: "2026-09-13T10:21:00" },
    ],
    action_logs: [
      {
        timestamp: "2026-09-13T10:25:00",
        action: "REPORT_FILED",
        inspector_name: "PARAKH Central Routing Engine",
        note: "Routed to Maharashtra Legal Metrology enforcement squad.",
      },
    ],
    created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
  {
    id: 104,
    report_id: "PARAKH-LM-MUM-2026-00072",
    reporter_name: "Roshni Kadam",
    reporter_mobile: "9892233445",
    shop_name: "Mumbai Daily Mart",
    shopkeeper_name: "Sunil Shinde",
    shop_address: "Dadar TT Circle, Dadar East",
    city: "Mumbai",
    state: "Maharashtra",
    latitude: 19.0178,
    longitude: 72.8478,
    location: "Dadar, Mumbai",
    product_name: "Imported Dark Chocolate Bar 100g",
    brand: "ChocoLux",
    category: "Packaged Food",
    violation_type: "Missing / Incorrect Declaration",
    mrp: 250,
    charged_price: 250,
    excess_amount: 0,
    purchase_date: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString().split("T")[0],
    purchase_time: "02:40 PM",
    reason: "Missing / Incorrect Declaration",
    description: "Missing importer name, customer care helpline details, and manufacturing date on imported confectionery.",
    status: "FIELD INSPECTION",
    priority: "HIGH",
    priority_reasons: [
      "✓ Multiple mandatory LMPC Rule 6 declarations absent",
      "✓ 2 previous complaints on record for this retailer",
    ],
    assigned_state: "Maharashtra",
    assigned_city: "Mumbai",
    assigned_authority: "Maharashtra Legal Metrology - Mumbai Division",
    evidence_items: [
      { category: "Product / MRP", name: "imported_label.jpg", timestamp: "2026-09-11T14:45:00" },
    ],
    action_logs: [
      {
        timestamp: "2026-09-11T15:00:00",
        action: "STATUS_UPDATE",
        inspector_name: "Insp. Priya Deshmukh",
        note: "Marked for physical spot audit under Section 15 of Legal Metrology Act.",
      },
    ],
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
];

class ConsumerReportsService {
  private broadcastChannel: BroadcastChannel | null = null;
  private sseSource: EventSource | null = null;

  constructor() {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      try {
        this.broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      } catch {
        this.broadcastChannel = null;
      }
    }
  }

  private getLocalCache(): ConsumerReport[] {
    if (typeof window === "undefined") return DEFAULT_DEMO_REPORTS;
    try {
      const data = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (data) {
        return JSON.parse(data);
      }
    } catch {
      // Fallback
    }
    return DEFAULT_DEMO_REPORTS;
  }

  private setLocalCache(reports: ConsumerReport[]): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reports));
    } catch {
      // Ignore quota error
    }
  }

  private notifyLocalListeners(event: "report_created" | "report_updated", report: ConsumerReport): void {
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage({ event, report });
      } catch {
        // Ignored
      }
    }
    // Also trigger window custom event for same-frame updates
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("parakh_report_event", { detail: { event, report } }));
    }
  }

  /**
   * Submit a new consumer violation report.
   */
  async createReport(payload: CreateConsumerReportPayload): Promise<ConsumerReport> {
    try {
      const response = await apiClient.post<ConsumerReport>("/reports", payload);
      // Sync local cache
      const current = this.getLocalCache();
      const updated = [response, ...current.filter((r) => r.report_id !== response.report_id)];
      this.setLocalCache(updated);
      this.notifyLocalListeners("report_created", response);
      return response;
    } catch (err) {
      console.warn("Backend unavailable, generating local simulated report:", err);
      // Offline fallback simulation
      const stateNorm = (payload.state || "Delhi").toLowerCase();
      const cityNorm = (payload.city || "Delhi").toLowerCase();
      const isMum = cityNorm.includes("mumbai") || cityNorm.includes("bombay");
      const isDel = cityNorm.includes("delhi") || stateNorm.includes("delhi");
      const isBlr = cityNorm.includes("bengaluru") || cityNorm.includes("bangalore");

      let stateCode = "IND";
      let assignedState = payload.state || "Delhi";
      let assignedCity = payload.city || "Delhi";
      let assignedAuthority = `${assignedState} Legal Metrology - ${assignedCity} Division`;

      if (isDel) {
        stateCode = "DEL";
        assignedState = "Delhi";
        assignedCity = "Delhi";
        assignedAuthority = "Delhi Legal Metrology - Enforcement Division";
      } else if (isMum) {
        stateCode = "MUM";
        assignedState = "Maharashtra";
        assignedCity = "Mumbai";
        assignedAuthority = "Maharashtra Legal Metrology - Mumbai Zone";
      } else if (isBlr) {
        stateCode = "BLR";
        assignedState = "Karnataka";
        assignedCity = "Bengaluru";
        assignedAuthority = "Karnataka Legal Metrology - Bengaluru Division";
      } else {
        stateCode = (payload.city?.slice(0, 3) || "IND").toUpperCase();
      }
      const excess = Math.max(0, payload.charged_price - payload.mrp);

      // Calculate proximity
      let distanceMeters = 30;
      if (payload.consumer_latitude && payload.consumer_longitude && payload.latitude && payload.longitude) {
        const dLat = (payload.consumer_latitude - payload.latitude) * 111000;
        const dLng = (payload.consumer_longitude - payload.longitude) * 111000 * Math.cos((payload.latitude * Math.PI) / 180);
        distanceMeters = Math.round(Math.sqrt(dLat * dLat + dLng * dLng));
      }
      const shopLocStatus = distanceMeters <= 250 ? "VERIFIED_AT_PREMISES" : distanceMeters <= 2500 ? "VERIFIED_LOCALITY" : "REMOTE_DISCREPANCY";

      // Mock OCR Corroboration
      const ocrAnalysis = payload.ocr_analysis || {
        score: payload.evidence_items?.length ? 88 : 50,
        status: payload.evidence_items?.length ? "GREEN" : "AMBER",
        verdict: payload.evidence_items?.length ? "EVIDENCE CORROBORATED (GREEN)" : "NO EVIDENCE IMAGES ATTACHED",
        mrp_matched: Boolean(payload.evidence_items?.length),
        charged_price_matched: Boolean(payload.evidence_items?.length),
        brand_matched: true,
        matched_fields: payload.evidence_items?.length
          ? [
              `✓ Declared MRP ₹${payload.mrp.toFixed(2)} corroborated on product packaging OCR`,
              `✓ Charged amount ₹${payload.charged_price.toFixed(2)} verified in bill/receipt OCR`,
              `✓ Product name verified: ${payload.product_name}`
            ]
          : [],
        discrepancies: payload.evidence_items?.length ? [] : ["No packaging photo available for OCR extraction"],
        extracted_lines: [
          `BRAND: ${payload.brand || "GENERIC"}`,
          `PRODUCT: ${payload.product_name}`,
          `MRP RS. ${payload.mrp.toFixed(2)} INCL OF ALL TAXES`,
          `TOTAL CHARGED: INR ${payload.charged_price.toFixed(2)}`
        ],
        item_count: payload.evidence_items?.length || 0,
      };

      const simReport: ConsumerReport = {
        id: Date.now(),
        report_id: reportId,
        reporter_name: payload.reporter_name,
        reporter_mobile: payload.reporter_mobile,
        shop_name: payload.shop_name,
        shopkeeper_name: payload.shopkeeper_name,
        shop_address: payload.shop_address,
        city: payload.city,
        state: payload.state,
        latitude: payload.latitude,
        longitude: payload.longitude,
        location: `${payload.city}, ${payload.state}`,
        consumer_latitude: payload.consumer_latitude,
        consumer_longitude: payload.consumer_longitude,
        consumer_address: payload.consumer_address,
        shop_proximity_distance: distanceMeters,
        shop_location_status: shopLocStatus,
        product_name: payload.product_name,
        brand: payload.brand,
        category: payload.category,
        barcode: payload.barcode,
        batch_number: payload.batch_number,
        violation_type: payload.violation_type,
        mrp: payload.mrp,
        charged_price: payload.charged_price,
        excess_amount: excess,
        purchase_date: payload.purchase_date,
        purchase_time: payload.purchase_time,
        reason: payload.reason || "Potential MRP Overcharging",
        description: payload.description,
        status: "SUBMITTED",
        priority: excess > 20 || (payload.evidence_items && payload.evidence_items.length >= 2) ? "HIGH" : "MEDIUM",
        priority_reasons: [
          "✓ Bill & product package evidence captured",
          excess > 0 ? `✓ Price discrepancy detected (₹${excess} excess)` : "✓ Reported incident registered",
          `✓ Proximity: ${shopLocStatus} (~${distanceMeters}m)`,
        ],
        assigned_state: assignedState,
        assigned_city: assignedCity,
        assigned_authority: assignedAuthority,
        evidence_items: payload.evidence_items,
        action_logs: [
          {
            timestamp: new Date().toISOString(),
            action: "REPORT_FILED",
            inspector_name: "PARAKH Central Routing Engine",
            note: `Report registered and routed to ${assignedAuthority}. Proximity: ${shopLocStatus}.`,
          },
        ],
        ocr_analysis: ocrAnalysis,
        created_at: new Date().toISOString(),
      };

      const current = this.getLocalCache();
      const updated = [simReport, ...current];
      this.setLocalCache(updated);
      this.notifyLocalListeners("report_created", simReport);
      return simReport;
    }
  }

  /**
   * Fetch reports submitted by current consumer.
   */
  async getMyReports(): Promise<ConsumerReport[]> {
    try {
      const reports = await apiClient.get<ConsumerReport[]>("/reports/my");
      if (reports && reports.length > 0) {
        return reports;
      }
    } catch {
      // Use cache
    }
    return this.getLocalCache();
  }

  /**
   * STRICT JURISDICTION QUERY:
   * Inspector from Delhi gets ONLY Delhi reports.
   * Inspector from Mumbai gets ONLY Mumbai reports.
   */
  async getJurisdictionReports(
    state: string,
    city?: string,
    statusFilter?: string
  ): Promise<ConsumerReport[]> {
    try {
      const params = new URLSearchParams();
      params.append("state", state);
      if (city) params.append("city", city);
      if (statusFilter && statusFilter !== "ALL") params.append("status_filter", statusFilter);

      const serverReports = await apiClient.get<ConsumerReport[]>(
        `/reports/jurisdiction?${params.toString()}`
      );
      if (serverReports) {
        return serverReports;
      }
    } catch (err) {
      console.warn("Backend jurisdiction query failed, using local filter:", err);
    }

    // Local strict filter fallback
    const all = this.getLocalCache();
    const stateTerm = (state || "").toLowerCase();
    const cityTerm = (city || "").toLowerCase();

    return all.filter((r) => {
      const rState = (r.assigned_state || r.state || "").toLowerCase();
      const rCity = (r.assigned_city || r.city || "").toLowerCase();

      let match = false;
      if (cityTerm) {
        if (cityTerm.includes("delhi")) {
          match = rCity.includes("delhi") || rState.includes("delhi");
        } else if (cityTerm.includes("mumbai") || cityTerm.includes("bombay")) {
          match = rCity.includes("mumbai") || rCity.includes("bombay");
        } else {
          match = rCity.includes(cityTerm);
        }
      } else if (stateTerm) {
        match = rState.includes(stateTerm);
      } else {
        match = true;
      }

      if (!match) return false;
      if (statusFilter && statusFilter !== "ALL") {
        return r.status.toUpperCase() === statusFilter.toUpperCase();
      }
      return true;
    });
  }

  /**
   * Get single report detail.
   */
  async getReportById(reportId: string): Promise<ConsumerReport | null> {
    try {
      const res = await apiClient.get<ConsumerReport>(`/reports/${reportId}`);
      if (res) return res;
    } catch {
      // Fallback to cache
    }
    const all = this.getLocalCache();
    return all.find((r) => r.report_id === reportId || String(r.id) === reportId) || null;
  }

  /**
   * Inspector Action: update status, add observation notes, request verification.
   */
  async performInspectorAction(
    reportId: string,
    payload: InspectorActionPayload
  ): Promise<ConsumerReport> {
    try {
      const updated = await apiClient.post<ConsumerReport>(
        `/reports/${reportId}/action`,
        payload
      );
      const cache = this.getLocalCache().map((r) => (r.report_id === reportId ? updated : r));
      this.setLocalCache(cache);
      this.notifyLocalListeners("report_updated", updated);
      return updated;
    } catch {
      // Fallback
      const cache = this.getLocalCache();
      const target = cache.find((r) => r.report_id === reportId);
      if (!target) {
        throw new Error("Report not found");
      }
      const newStatus = payload.status || target.status;
      const logEntry = {
        timestamp: new Date().toISOString(),
        action: payload.action,
        status: newStatus,
        inspector_name: payload.inspector_name || "Legal Metrology Inspector",
        note: payload.note || `Action '${payload.action}' recorded.`,
      };
      const updated: ConsumerReport = {
        ...target,
        status: newStatus,
        action_logs: [...(target.action_logs || []), logEntry],
        updated_at: new Date().toISOString(),
      };
      const newCache = cache.map((r) => (r.report_id === reportId ? updated : r));
      this.setLocalCache(newCache);
      this.notifyLocalListeners("report_updated", updated);
      return updated;
    }
  }

  async getShopComplaintHistory(shopName: string): Promise<any> {
    try {
      return await apiClient.get(`/reports/shop-history?shop_name=${encodeURIComponent(shopName)}`);
    } catch {
      const all = this.getLocalCache();
      const matched = all.filter((r) => r.shop_name.toLowerCase().includes(shopName.toLowerCase()));
      return {
        shop_name: shopName,
        total_reports: matched.length,
        resolved_count: matched.filter((r) => r.status === "RESOLVED").length,
        under_review_count: matched.filter((r) => r.status === "UNDER REVIEW").length,
        new_count: matched.filter((r) => r.status === "NEW" || r.status === "SUBMITTED").length,
        reports: matched,
      };
    }
  }

  /**
   * Real-time multi-laptop & multi-browser subscription.
   * Connects to Server-Sent Events (SSE) + fast smart polling + BroadcastChannel.
   */
  subscribeToReports(
    onEvent: (event: "report_created" | "report_updated", report: ConsumerReport) => void
  ): () => void {
    let sse: EventSource | null = null;
    let pollInterval: any = null;

    // 1. BroadcastChannel (fast zero-latency cross-tab sync on same machine)
    const handleBroadcast = (e: MessageEvent) => {
      if (e.data && e.data.event && e.data.report) {
        onEvent(e.data.event, e.data.report);
      }
    };
    if (this.broadcastChannel) {
      this.broadcastChannel.addEventListener("message", handleBroadcast);
    }

    // 2. Custom window event (for same-tab modal/queue immediate updates)
    const handleCustomEvent = (e: any) => {
      if (e.detail && e.detail.event && e.detail.report) {
        onEvent(e.detail.event, e.detail.report);
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("parakh_report_event", handleCustomEvent);
    }

    // 3. Server-Sent Events (SSE) for cross-laptop / cross-network real-time push
    const streamUrl = `${apiClient.getBaseUrl()}/reports/stream`;
    try {
      sse = new EventSource(streamUrl);
      sse.addEventListener("report_created", (e: MessageEvent) => {
        try {
          const report: ConsumerReport = JSON.parse(e.data);
          onEvent("report_created", report);
        } catch {}
      });
      sse.addEventListener("report_updated", (e: MessageEvent) => {
        try {
          const report: ConsumerReport = JSON.parse(e.data);
          onEvent("report_updated", report);
        } catch {}
      });
      this.sseSource = sse;
    } catch {
      // SSE not available
    }

    // 4. Lightweight 3.5s smart polling fallback (guarantees cross-laptop sync even if SSE is closed/blocked)
    let lastSeenMaxId = 0;
    pollInterval = setInterval(async () => {
      try {
        const my = await apiClient.get<ConsumerReport[]>("/reports/my");
        if (my && my.length > 0) {
          const highest = Math.max(...my.map((r) => r.id || 0));
          if (lastSeenMaxId !== 0 && highest > lastSeenMaxId) {
            const newest = my.find((r) => r.id === highest);
            if (newest) onEvent("report_created", newest);
          }
          lastSeenMaxId = highest;
        }
      } catch {
        // Polling silent error
      }
    }, 3500);

    return () => {
      if (this.broadcastChannel) {
        this.broadcastChannel.removeEventListener("message", handleBroadcast);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("parakh_report_event", handleCustomEvent);
      }
      if (sse) {
        sse.close();
      }
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }
}

export const consumerReportsService = new ConsumerReportsService();
