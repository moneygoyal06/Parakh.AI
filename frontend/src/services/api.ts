import { apiClient } from "./api/client";
import type { UserProfile, AuthResponse, ReportCreateRequest, ReportItem } from "../types/auth";

export * from "./api/index";

export const authService = {
  getCurrentUser: async (): Promise<UserProfile> => {
    return await apiClient.get<UserProfile>("/auth/me");
  },

  loginWithGoogle: async (credential: string, requestedRole?: "USER" | "INSPECTOR"): Promise<AuthResponse> => {
    const payload: { credential: string; requested_role?: string } = { credential };
    if (requestedRole) {
      payload.requested_role = requestedRole;
    }
    const data = await apiClient.post<AuthResponse>("/auth/google", payload);
    if (data && data.access_token) {
      localStorage.setItem("parakh_token", data.access_token);
      localStorage.setItem("parakh_role", data.role);
    }
    return data;
  },

  logout: async (): Promise<void> => {
    try {
      await apiClient.post("/auth/logout");
    } finally {
      localStorage.removeItem("parakh_token");
      localStorage.removeItem("parakh_role");
    }
  },

  // Legacy fallback for manual form if needed
  login: async (email: string, _password: string) => {
    throw new Error("Password authentication is disabled. Please use genuine Google OAuth login.");
  },

  updateProfile: async (profileData: Partial<UserProfile>): Promise<UserProfile> => {
    return await apiClient.put<UserProfile>("/auth/profile", profileData);
  },

  getInspectors: async (): Promise<UserProfile[]> => {
    return await apiClient.get<UserProfile[]>("/auth/inspectors");
  },

  getProfile: async () => {
    return await authService.getCurrentUser();
  },
};

export const reportService = {
  createReport: async (data: ReportCreateRequest): Promise<ReportItem> => {
    return await apiClient.post<ReportItem>("/reports", data);
  },

  getMyReports: async (): Promise<ReportItem[]> => {
    return await apiClient.get<ReportItem[]>("/reports/my");
  },

  getAllReports: async (): Promise<ReportItem[]> => {
    return await apiClient.get<ReportItem[]>("/reports/all");
  },
};
