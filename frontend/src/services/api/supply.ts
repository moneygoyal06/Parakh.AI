import { apiClient } from "./client";
import type {
  SupplyInspectionCreateRequest,
  SupplyInspectionResponse,
  SupplyInspectionStatusResponse,
  SupplyInspectionDetailResponse,
  InspectorDecisionRequest,
  InspectorDecisionResponse,
  SupplyInspectionSummaryItem,
} from "../../types/supply";

export const supplyApi = {
  /**
   * Create a new Supply Consignment inspection record
   */
  async create(payload: SupplyInspectionCreateRequest): Promise<SupplyInspectionResponse> {
    return apiClient.post<SupplyInspectionResponse>("/supply-inspection", payload);
  },

  /**
   * Upload batch product images (up to 50)
   */
  async uploadImages(supplyId: string, files: File[]): Promise<SupplyInspectionResponse> {
    const formData = new FormData();
    files.forEach((f) => formData.append("files", f));
    return apiClient.post<SupplyInspectionResponse>(
      `/supply-inspection/${supplyId}/upload`,
      formData
    );
  },

  /**
   * Trigger concurrent batch screening across all products
   */
  async analyze(supplyId: string): Promise<SupplyInspectionStatusResponse> {
    return apiClient.post<SupplyInspectionStatusResponse>(`/supply-inspection/${supplyId}/analyze`);
  },

  /**
   * Poll live batch screening status
   */
  async getStatus(supplyId: string): Promise<SupplyInspectionStatusResponse> {
    return apiClient.get<SupplyInspectionStatusResponse>(`/supply-inspection/${supplyId}/status`);
  },

  /**
   * Fetch complete supply risk overview & priority ranked queue
   */
  async getDetail(supplyId: string): Promise<SupplyInspectionDetailResponse> {
    return apiClient.get<SupplyInspectionDetailResponse>(`/supply-inspection/${supplyId}`);
  },

  /**
   * Record human-in-the-loop inspector decision on a product
   */
  async recordDecision(
    supplyId: string,
    productId: string,
    payload: InspectorDecisionRequest
  ): Promise<InspectorDecisionResponse> {
    return apiClient.post<InspectorDecisionResponse>(
      `/supply-inspection/${supplyId}/product/${productId}/decision`,
      payload
    );
  },

  /**
   * Retry failed images in consignment
   */
  async retryFailed(supplyId: string): Promise<SupplyInspectionStatusResponse> {
    return apiClient.post<SupplyInspectionStatusResponse>(`/supply-inspection/${supplyId}/retry`);
  },

  /**
   * List all consignment supply inspections
   */
  async listAll(limit: number = 50): Promise<SupplyInspectionSummaryItem[]> {
    return apiClient.get<SupplyInspectionSummaryItem[]>(`/supply-inspections?limit=${limit}`);
  },

  /**
   * Get direct CSV / PDF download URL
   */
  getExportUrl(supplyId: string, format: "csv" | "pdf" = "csv"): string {
    return `${apiClient.getBaseUrl()}/supply-inspection/${supplyId}/export?format=${format}`;
  },
};
