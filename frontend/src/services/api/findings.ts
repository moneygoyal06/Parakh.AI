import { apiClient } from "./client";
import type {
  InspectorVerificationRequest,
  InspectorVerificationResponse,
} from "../../types/api";

export const findingsApi = {
  /**
   * Submit human inspector decision for an AI-detected finding.
   * POST /finding/{finding_id}/verify
   */
  async verify(
    findingId: string,
    data: InspectorVerificationRequest
  ): Promise<InspectorVerificationResponse> {
    return apiClient.post<InspectorVerificationResponse>(
      `/finding/${findingId}/verify`,
      data
    );
  },
};
