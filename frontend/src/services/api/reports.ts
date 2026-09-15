import { apiClient } from "./client";
import type { ReportResponse } from "../../types/api";

export const reportsApi = {
  /**
   * Fetch generated official compliance assessment report.
   * GET /inspection/{id}/report
   */
  async getReport(inspectionId: string): Promise<ReportResponse> {
    return apiClient.get<ReportResponse>(`/inspection/${inspectionId}/report`);
  },
};
