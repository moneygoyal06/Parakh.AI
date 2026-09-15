import { apiClient } from "./client";
import type {
  InspectionCreateRequest,
  InspectionCreateResponse,
  InspectionDetailResponse,
  InspectionSummaryResponse,
  DashboardStatsResponse,
  BackendFinding,
} from "../../types/api";

export const inspectionsApi = {
  /**
   * Fetch all inspections summary
   */
  async getAll(skip: number = 0, limit: number = 100): Promise<InspectionSummaryResponse[]> {
    return apiClient.get<InspectionSummaryResponse[]>(`/inspections?skip=${skip}&limit=${limit}`);
  },

  /**
   * Fetch dashboard statistics
   */
  async getDashboardStats(): Promise<DashboardStatsResponse> {
    return apiClient.get<DashboardStatsResponse>("/dashboard/stats");
  },

  /**
   * Step 0: Create Inspection record
   */
  async create(payload: InspectionCreateRequest): Promise<InspectionCreateResponse> {
    return apiClient.post<InspectionCreateResponse>("/inspection", payload);
  },

  /**
   * Step 2: Trigger AI & compliance analysis
   */
  async analyze(inspectionId: string): Promise<InspectionDetailResponse> {
    return apiClient.post<InspectionDetailResponse>(`/inspection/${inspectionId}/analyze`);
  },

  /**
   * Get full inspection details
   */
  async getById(inspectionId: string): Promise<InspectionDetailResponse> {
    return apiClient.get<InspectionDetailResponse>(`/inspection/${inspectionId}`);
  },

  /**
   * Get full inspection details (alias for getById)
   */
  async getDetail(inspectionId: string): Promise<InspectionDetailResponse> {
    return apiClient.get<InspectionDetailResponse>(`/inspection/${inspectionId}`);
  },

  /**
   * Get findings list for an inspection
   */
  async getFindings(inspectionId: string): Promise<BackendFinding[]> {
    return apiClient.get<BackendFinding[]>(`/inspection/${inspectionId}/findings`);
  },
};
