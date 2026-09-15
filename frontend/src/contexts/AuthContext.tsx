import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { UserProfile, UserRole, AuthResponse } from "../types/auth";
import { authService } from "../services/api";

interface AuthContextType {
  user: UserProfile | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  loading: boolean;
  loginWithGoogle: (credential: string, requestedRole?: UserRole) => Promise<AuthResponse>;
  updateUserProfile: (data: Partial<UserProfile>) => Promise<UserProfile>;
  setInspectorProfile?: (data: {
    name: string;
    official_name?: string;
    state: string;
    city: string;
    jurisdiction_zone?: string;
    designation?: string;
  }) => Promise<void>;
  setConsumerProfile?: (data: {
    name: string;
    mobile?: string;
    state?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_USER_KEY = "parakh_current_user_profile";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(LOCAL_USER_KEY);
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(true);

  const saveUserLocal = (u: UserProfile | null) => {
    setUser(u);
    if (typeof window !== "undefined") {
      if (u) {
        localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(u));
        localStorage.setItem("parakh_role", u.role);
      } else {
        localStorage.removeItem(LOCAL_USER_KEY);
        localStorage.removeItem("parakh_role");
        localStorage.removeItem("parakh_token");
      }
    }
  };

  const refreshUser = useCallback(async () => {
    try {
      const profile = await authService.getCurrentUser();
      saveUserLocal(profile);
    } catch {
      // If server check fails (e.g. offline / unauthenticated), verify if token exists
      const token = typeof window !== "undefined" ? localStorage.getItem("parakh_token") : null;
      if (!token) {
        saveUserLocal(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get("auth_token");
      const paramRole = urlParams.get("role");
      if (token) {
        localStorage.setItem("parakh_token", token);
        if (paramRole) {
          localStorage.setItem("parakh_role", paramRole);
        }
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }
    refreshUser();
  }, [refreshUser]);

  const loginWithGoogle = async (
    credential: string,
    requestedRole?: UserRole
  ): Promise<AuthResponse> => {
    const authData = await authService.loginWithGoogle(credential, requestedRole);
    saveUserLocal(authData.user);
    return authData;
  };

  const updateUserProfile = async (data: Partial<UserProfile>): Promise<UserProfile> => {
    try {
      const updated = await authService.updateProfile(data);
      saveUserLocal(updated);
      return updated;
    } catch (err) {
      // Fallback local merge if offline
      const merged: UserProfile = {
        ...(user || {
          id: Date.now(),
          google_id: "user-" + Date.now(),
          email: "user@parakh.gov.in",
          name: data.name || "PARAKH User",
          role: data.role || "USER",
          created_at: new Date().toISOString(),
        }),
        ...data,
      } as UserProfile;
      saveUserLocal(merged);
      return merged;
    }
  };

  const setInspectorProfile = async (data: {
    name: string;
    official_name?: string;
    state: string;
    city: string;
    jurisdiction_zone?: string;
    designation?: string;
  }) => {
    await updateUserProfile({
      name: data.name,
      official_name: data.official_name || data.name,
      state: data.state,
      city: data.city,
      jurisdiction: data.jurisdiction_zone,
      jurisdiction_zone: data.jurisdiction_zone,
      designation: data.designation || "Inspector of Legal Metrology",
      verification_status: "VERIFIED_DEMO",
      role: "INSPECTOR",
    });
  };

  const setConsumerProfile = async (data: {
    name: string;
    mobile?: string;
    state?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
  }) => {
    await updateUserProfile({
      name: data.name,
      mobile: data.mobile,
      state: data.state || "Delhi",
      city: data.city || "Delhi",
      latitude: data.latitude,
      longitude: data.longitude,
      role: "CONSUMER",
    });
  };

  const logout = async (): Promise<void> => {
    try {
      await authService.logout();
    } finally {
      saveUserLocal(null);
    }
  };

  const role: UserRole | null = user?.role || null;
  const isAuthenticated = !!user;

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        isAuthenticated,
        loading,
        loginWithGoogle,
        updateUserProfile,
        setInspectorProfile,
        setConsumerProfile,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
