export type UserRole = "USER" | "INSPECTOR" | "CONSUMER";

export interface UserProfile {
  id: number;
  google_id: string;
  email: string;
  name: string;
  official_name?: string;
  mobile?: string;
  state?: string;
  city?: string;
  latitude?: number | null;
  longitude?: number | null;
  jurisdiction?: string;
  jurisdiction_zone?: string;
  designation?: string;
  verification_status?: string;
  profile_image?: string | null;
  role: UserRole;
  created_at: string;
}

export interface AuthResponse {
  user: UserProfile;
  access_token: string;
  token_type: string;
  role: UserRole;
}

export interface GoogleAuthRequest {
  credential: string;
  requested_role?: UserRole;
}

export interface ReportCreateRequest {
  reason: string;
  description: string;
  inspection_id?: string;
  product_name?: string;
  location?: string;
}

export interface ReportItem {
  id: number;
  report_id: string;
  user_id: number;
  user_name?: string;
  user_email?: string;
  inspection_id?: string;
  product_name?: string;
  reason: string;
  description: string;
  location?: string;
  status: string;
  created_at: string;
}
