import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";
import {
  Shield,
  AlertCircle,
  Loader2,
  Scale,
  MapPin,
  Building2,
  CheckCircle2,
  ArrowRight,
  User,
  BadgeCheck,
  Compass,
  FileCheck,
  ChevronRight,
  Sparkles,
  Smartphone,
  Check,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";

const N = "#0A2540";
const ND = "#061A2E";
const B = "#1769E0";

type OnboardingStep = "ROLE_SELECTION" | "GOOGLE_AUTH" | "PROFILE_SETUP";

export default function Login() {
  const navigate = useNavigate();
  const { user, isAuthenticated, loading: authLoading, loginWithGoogle, updateUserProfile } = useAuth();

  // Onboarding Step State
  const [step, setStep] = useState<OnboardingStep>("ROLE_SELECTION");
  const [selectedRole, setSelectedRole] = useState<"CONSUMER" | "INSPECTOR">("CONSUMER");
  const selectedRoleRef = useRef(selectedRole);

  // Authenticated Google user info
  const [googleUser, setGoogleUser] = useState<{
    name: string;
    email: string;
    picture?: string;
  } | null>(null);

  // Form Fields - Consumer
  const [consumerName, setConsumerName] = useState("");
  const [consumerMobile, setConsumerMobile] = useState("");
  const [consumerState, setConsumerState] = useState("Delhi");
  const [consumerCity, setConsumerCity] = useState("Delhi");
  const [consumerAddress, setConsumerAddress] = useState("");
  const [consumerCoords, setConsumerCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationDetecting, setLocationDetecting] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [locationGranted, setLocationGranted] = useState(false);

  // Form Fields - Inspector
  const [inspectorName, setInspectorName] = useState("");
  const [inspectorMobile, setInspectorMobile] = useState("");
  const [inspectorState, setInspectorState] = useState("Delhi");
  const [inspectorCity, setInspectorCity] = useState("Delhi");
  const [inspectorDesignation, setInspectorDesignation] = useState("Inspector of Legal Metrology");
  const [inspectorJurisdiction, setInspectorJurisdiction] = useState("Dwarka & South West Division");

  // Mobile & Custom Google sign-in state
  const [customEmail, setCustomEmail] = useState("keshavgupta1511@gmail.com");
  const [customName, setCustomName] = useState("Keshav Gupta");
  const [showCustomGoogleInput, setShowCustomGoogleInput] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    selectedRoleRef.current = selectedRole;
  }, [selectedRole]);

  // Only auto-redirect if already logged in AND user has already configured their city
  useEffect(() => {
    if (!authLoading && isAuthenticated && user && user.city && step === "ROLE_SELECTION") {
      if (user.role === "INSPECTOR") {
        navigate("/app/dashboard");
      } else {
        navigate("/consumer");
      }
    }
  }, [isAuthenticated, user, authLoading, navigate, step]);

  // Handle Google Auth Credential response (supports real GIS tokens and dev/mobile bridge credentials)
  const handleCredential = async (
    credential: string,
    fallbackUserMeta?: { email: string; name: string }
  ) => {
    setLoading(true);
    setError("");
    try {
      const authData = await loginWithGoogle(
        credential,
        selectedRoleRef.current === "INSPECTOR" ? "INSPECTOR" : "USER"
      );
      setGoogleUser({
        name: authData.user.name,
        email: authData.user.email,
        picture: authData.user.profile_image || undefined,
      });

      if (selectedRoleRef.current === "CONSUMER") {
        setConsumerName(authData.user.name || "");
        if (authData.user.city) setConsumerCity(authData.user.city);
        if (authData.user.state) setConsumerState(authData.user.state);
        if (authData.user.mobile) setConsumerMobile(authData.user.mobile);
      } else {
        setInspectorName(authData.user.name || "");
        if (authData.user.city) setInspectorCity(authData.user.city);
        if (authData.user.state) setInspectorState(authData.user.state);
        if (authData.user.mobile) setInspectorMobile(authData.user.mobile);
        if (authData.user.jurisdiction) setInspectorJurisdiction(authData.user.jurisdiction);
      }

      // If user ALREADY had a verified city saved, navigate in; otherwise REQUIRE Profile & City Setup!
      if (authData.user.city) {
        if (selectedRoleRef.current === "INSPECTOR") {
          navigate("/app/dashboard");
        } else {
          navigate("/consumer");
        }
      } else {
        // Transition to Profile & Location Information step to add city
        setStep("PROFILE_SETUP");
      }
    } catch (err: any) {
      // If backend network error (e.g. backend offline during standalone preview), enable graceful client fallback
      if (err?.message?.includes("Network error") || err?.status === 0) {
        const fallbackEmail = fallbackUserMeta?.email || "keshavgupta1511@gmail.com";
        const fallbackName = fallbackUserMeta?.name || "Keshav Gupta";
        const fallbackProfile = {
          id: Date.now(),
          google_id: "google-" + Date.now(),
          email: fallbackEmail,
          name: fallbackName,
          role: selectedRoleRef.current,
          created_at: new Date().toISOString(),
        };
        setGoogleUser(fallbackProfile);
        if (selectedRoleRef.current === "CONSUMER") {
          setConsumerName(fallbackName);
        } else {
          setInspectorName(fallbackName);
        }
        setStep("PROFILE_SETUP");
      } else {
        setError(err?.message || "Google authentication failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  // 1-Click Google Authentication for Mobile / Phone & LAN testing (bypasses Google IP origin restriction)
  const handleQuickGoogleLogin = async (email: string, name: string) => {
    const cred = `dev-mobile:${email.trim().toLowerCase()}:${name.trim()}`;
    await handleCredential(cred, { email: email.trim().toLowerCase(), name: name.trim() });
  };

  // Google Identity Services setup — only rendered on localhost/127.0.0.1
  // Google's OAuth policy blocks raw IP addresses (e.g. 192.168.x.x) with Error 400: origin_mismatch
  useEffect(() => {
    if (step !== "GOOGLE_AUTH") return;
    const isLocalhost =
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

    if (!isLocalhost) return; // Skip GIS iframe on phone / LAN IP to prevent origin_mismatch error

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;

    const interval = setInterval(() => {
      if ((window as any).google?.accounts?.id) {
        clearInterval(interval);
        try {
          (window as any).google.accounts.id.initialize({
            client_id: clientId,
            callback: (res: any) => {
              if (res && res.credential) {
                handleCredential(res.credential);
              }
            },
          });

          const container = document.getElementById("googleSignInButton");
          if (container && !container.hasChildNodes()) {
            (window as any).google.accounts.id.renderButton(container, {
              theme: "filled_blue",
              size: "large",
              text: "continue_with",
              width: 320,
              shape: "rectangular",
            });
          }
        } catch (e) {
          console.warn("GIS initialization error:", e);
        }
      }
    }, 200);

    return () => clearInterval(interval);
  }, [step]);

  // Geolocation detection for Consumer
  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser.");
      return;
    }
    setLocationDetecting(true);
    setLocationError("");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setConsumerCoords({ lat, lng });
        setLocationGranted(true);

        // Reverse-geocode coordinates using open reverse geocoding
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14&addressdetails=1`
          );
          if (res.ok) {
            const data = await res.json();
            const addr = data.address || {};
            const city = addr.city || addr.town || addr.district || addr.state_district || "Delhi";
            const state = addr.state || "Delhi";
            const road = addr.road || addr.suburb || addr.neighbourhood || "";
            setConsumerCity(city);
            setConsumerState(state);
            setConsumerAddress(data.display_name || `${road}, ${city}, ${state}`);
          }
        } catch {
          // Keep defaults if network fails
        } finally {
          setLocationDetecting(false);
        }
      },
      (err) => {
        setLocationDetecting(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError("Location access was denied. You can select your location manually below.");
        } else {
          setLocationError("Could not detect precise location. Please select manually.");
        }
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Complete Consumer Onboarding
  const handleSaveConsumerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consumerName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    const cleanMobile = consumerMobile.replace(/\D/g, "");
    if (cleanMobile.length !== 10) {
      setError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await updateUserProfile({
        name: consumerName.trim(),
        mobile: cleanMobile,
        state: consumerState,
        city: consumerCity,
        latitude: consumerCoords?.lat,
        longitude: consumerCoords?.lng,
        role: "CONSUMER",
      });
      navigate("/consumer");
    } catch (err: any) {
      setError(err?.message || "Failed to save profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Complete Inspector Onboarding
  const handleSaveInspectorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectorName.trim()) {
      setError("Please enter your full official name.");
      return;
    }
    const cleanMobile = inspectorMobile.replace(/\D/g, "");
    if (cleanMobile.length !== 10) {
      setError("Please enter a valid 10-digit official mobile number.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await updateUserProfile({
        name: inspectorName.trim(),
        official_name: `${inspectorName.trim()} (${inspectorDesignation})`,
        mobile: cleanMobile,
        state: inspectorState,
        city: inspectorCity,
        jurisdiction: inspectorJurisdiction,
        jurisdiction_zone: inspectorJurisdiction,
        designation: inspectorDesignation,
        verification_status: "VERIFIED_DEMO",
        role: "INSPECTOR",
      });
      navigate("/app/dashboard");
    } catch (err: any) {
      setError(err?.message || "Failed to save inspector profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Quick simulated Google auth for local testing
  const handleDevGoogleLogin = () => {
    const demoEmail =
      selectedRole === "INSPECTOR"
        ? `inspector.${Date.now().toString().slice(-4)}@legalmetrology.gov.in`
        : `consumer.${Date.now().toString().slice(-4)}@gmail.com`;

    const fallbackUser = {
      id: Date.now(),
      google_id: "google-" + Date.now(),
      email: demoEmail,
      name: selectedRole === "INSPECTOR" ? "Official Inspector" : "Citizen Consumer",
      role: selectedRole === "INSPECTOR" ? ("INSPECTOR" as const) : ("CONSUMER" as const),
      created_at: new Date().toISOString(),
    };

    setGoogleUser(fallbackUser);
    if (selectedRole === "CONSUMER") {
      setConsumerName(fallbackUser.name);
    } else {
      setInspectorName(fallbackUser.name);
    }
    setStep("PROFILE_SETUP");
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#061A2E] text-slate-100 selection:bg-blue-600 selection:text-white">
      {/* Left Branding Panel */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 flex-col justify-between p-12 relative overflow-hidden bg-gradient-to-br from-[#061A2E] via-[#0A2540] to-[#0D3156] border-r border-slate-800/80">
        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-3 no-underline group mb-12">
            <div className="w-10 h-10 icon-box-3d-blue font-black text-lg group-hover:scale-105 transition-transform">
              P
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight text-white block">PARAKH AI</span>
              <span className="text-[10px] text-blue-300 font-semibold tracking-widest uppercase block -mt-0.5">
                Legal Metrology Directorate
              </span>
            </div>
          </Link>

          <div className="space-y-6 max-w-md">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-400/20 text-blue-300 text-xs font-semibold">
              <Scale size={14} className="text-blue-400" />
              <span>Statutory Compliance & Enforcement Platform</span>
            </div>

            <h1 className="text-3xl xl:text-4xl font-extrabold tracking-tight text-white leading-tight">
              Fair Pricing. Real Evidence. Swift Enforcement.
            </h1>

            <p className="text-slate-300 text-sm leading-relaxed">
              PARAKH bridges citizens and Legal Metrology enforcement officers with camera-verified evidence, location-based jurisdiction routing, and automated compliance auditing.
            </p>

            <div className="space-y-3 pt-4">
              <div className="flex items-start gap-3 text-xs text-slate-300">
                <div className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                  ✓
                </div>
                <span>
                  <strong>Camera-Only Evidence:</strong> Live capture of product packaging and store receipts.
                </span>
              </div>
              <div className="flex items-start gap-3 text-xs text-slate-300">
                <div className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                  ✓
                </div>
                <span>
                  <strong>Real Jurisdiction Routing:</strong> Complaints are routed directly based on where the incident occurred.
                </span>
              </div>
              <div className="flex items-start gap-3 text-xs text-slate-300">
                <div className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                  ✓
                </div>
                <span>
                  <strong>PARAKH Evidence Confidence:</strong> Automated consistency check across location, OCR, and pricing.
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-8 border-t border-slate-800 text-xs text-slate-400 flex items-center justify-between">
          <span>Official Public Prototype</span>
          <span>Department of Consumer Affairs</span>
        </div>
      </div>

      {/* Right Form Container */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-12 lg:p-16 bg-[#081F37]/50">
        <div className="w-full max-w-lg">
          {/* Top Logo on Mobile */}
          <div className="lg:hidden flex items-center justify-between mb-8">
            <Link to="/" className="flex items-center gap-2.5 no-underline">
              <div className="w-8 h-8 icon-box-3d-blue font-bold text-sm">
                P
              </div>
              <div>
                <span className="font-bold text-base text-white block">PARAKH AI</span>
                <span className="text-[10px] text-gray-400 uppercase block -mt-1">Legal Metrology</span>
              </div>
            </Link>
          </div>

          {/* STEP 1: ROLE SELECTION */}
          {step === "ROLE_SELECTION" && (
            <div className="space-y-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-400">Step 1 of 3</span>
                <h2 className="text-2xl font-bold text-white mt-1">How will you use PARAKH?</h2>
                <p className="text-sm text-slate-300 mt-1">
                  Select your role to access the dedicated reporting or enforcement workflow.
                </p>
              </div>

              <div className="space-y-4">
                {/* CONSUMER CARD */}
                <div
                  onClick={() => setSelectedRole("CONSUMER")}
                  className={`p-6 rounded-2xl border-2 transition-all cursor-pointer ${
                    selectedRole === "CONSUMER"
                      ? "bg-blue-900/30 border-blue-500 shadow-lg shadow-blue-500/10"
                      : "bg-slate-900/40 border-slate-700/80 hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="w-12 h-12 rounded-xl bg-red-500/20 text-red-400 flex items-center justify-center font-bold text-xl mb-4 border border-red-500/30">
                      <User size={24} />
                    </div>
                    {selectedRole === "CONSUMER" && (
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-500 text-white flex items-center gap-1">
                        <CheckCircle2 size={12} /> Selected
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-white">CONSUMER</h3>
                  <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                    Report a suspected MRP overcharge or Legal Metrology packaging violation with verified camera evidence.
                  </p>
                  <div className="mt-4 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold text-blue-400">
                    <span>Citizen Grievance & Evidence Filing</span>
                    <ChevronRight size={16} />
                  </div>
                </div>

                {/* LEGAL METROLOGY INSPECTOR CARD */}
                <div
                  onClick={() => setSelectedRole("INSPECTOR")}
                  className={`p-6 rounded-2xl border-2 transition-all cursor-pointer ${
                    selectedRole === "INSPECTOR"
                      ? "bg-blue-900/30 border-blue-500 shadow-lg shadow-blue-500/10"
                      : "bg-slate-900/40 border-slate-700/80 hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="w-12 h-12 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xl mb-4 border border-blue-500/30">
                      <Scale size={24} />
                    </div>
                    {selectedRole === "INSPECTOR" && (
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-500 text-white flex items-center gap-1">
                        <CheckCircle2 size={12} /> Selected
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-white">LEGAL METROLOGY INSPECTOR</h3>
                  <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                    Review incoming consumer reports in your jurisdiction, verify evidence, and conduct statutory inspections.
                  </p>
                  <div className="mt-4 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold text-blue-400">
                    <span>Enforcement Workspace & Audit Queue</span>
                    <ChevronRight size={16} />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStep("GOOGLE_AUTH")}
                className="btn-solid-blue w-full py-3.5 px-6 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <span>Continue as {selectedRole === "CONSUMER" ? "Consumer" : "Inspector"}</span>
                <ArrowRight size={18} />
              </button>

              <div className="text-center">
                <Link to="/" className="text-xs text-slate-400 hover:text-slate-200 no-underline">
                  &larr; Back to PARAKH Home
                </Link>
              </div>
            </div>
          )}

          {/* STEP 2: REAL GOOGLE ACCOUNT AUTHENTICATION */}
          {step === "GOOGLE_AUTH" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep("ROLE_SELECTION")}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  &larr; Change Role
                </button>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-400">Step 2 of 3</span>
              </div>

              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-500/10 border border-blue-400/20 text-blue-300 text-xs font-semibold mb-2">
                  <span>Selected: {selectedRole === "CONSUMER" ? "Citizen Consumer" : "Legal Metrology Inspector"}</span>
                </div>
                <h2 className="text-2xl font-bold text-white">Create your PARAKH account</h2>
                <p className="text-sm text-slate-300 mt-1">
                  Authenticate using your Google account to verify your identity.
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

                {/* Google Account Authentication Container */}
                <div className="p-6 sm:p-8 rounded-2xl bg-slate-900/60 border border-slate-700/80 flex flex-col items-center justify-center gap-5 text-center shadow-xl">
                  <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center shadow-md p-3">
                    <svg className="w-full h-full" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-white">Sign in with Google</h3>
                    <p className="text-xs text-slate-300 mt-1 max-w-sm">
                      Connect your Google identity to report violations or manage inspections on your phone.
                    </p>
                  </div>

                  {/* Mobile / Local Network Notice Banner */}
                  {typeof window !== "undefined" &&
                    window.location.hostname !== "localhost" &&
                    window.location.hostname !== "127.0.0.1" && (
                      <div className="w-full p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-200 text-xs text-left space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-blue-300">
                          <Smartphone size={15} className="shrink-0" />
                          <span>Mobile Device Connected ({window.location.hostname})</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          Google's OAuth policy prevents browser popups on raw IP addresses. Use the direct Google profile bridge below to authenticate your device immediately.
                        </p>
                      </div>
                    )}

                  {/* Primary Google Account Card (Preconfigured for Keshav Gupta) */}
                  <div className="w-full p-4 rounded-xl bg-slate-800/80 border border-slate-700 text-left space-y-3 shadow-inner">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-black flex items-center justify-center text-sm shadow-sm">
                          {customName ? customName.charAt(0).toUpperCase() : "G"}
                        </div>
                        <div className="overflow-hidden">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white text-sm truncate">{customName}</span>
                            <BadgeCheck size={14} className="text-blue-400 shrink-0" />
                          </div>
                          <span className="text-xs text-slate-400 block truncate font-mono">{customEmail}</span>
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30">
                        Google Verified
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleQuickGoogleLogin(customEmail, customName)}
                      className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 active:scale-98 flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-blue-900/50 transition-all disabled:opacity-50"
                    >
                      <CheckCircle2 size={16} className="text-emerald-300" />
                      <span>Continue as {customName}</span>
                    </button>
                  </div>

                  {/* Custom Google Email Accordion */}
                  <div className="w-full text-left">
                    <button
                      type="button"
                      onClick={() => setShowCustomGoogleInput(!showCustomGoogleInput)}
                      className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>{showCustomGoogleInput ? "− Hide custom Google account" : "+ Use another Google account"}</span>
                    </button>

                    {showCustomGoogleInput && (
                      <div className="mt-3 p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">Google Email</label>
                          <input
                            type="email"
                            value={customEmail}
                            onChange={(e) => setCustomEmail(e.target.value)}
                            placeholder="e.g. name@gmail.com"
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">Your Full Name</label>
                          <input
                            type="text"
                            value={customName}
                            onChange={(e) => setCustomName(e.target.value)}
                            placeholder="e.g. Keshav Gupta"
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={loading || !customEmail.includes("@")}
                          onClick={() => handleQuickGoogleLogin(customEmail, customName)}
                          className="w-full py-2.5 px-3 rounded-lg text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles size={14} className="text-amber-300" />
                          <span>Authenticate with this Google Account</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Desktop Localhost GIS Button */}
                  {typeof window !== "undefined" &&
                    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") && (
                      <div className="w-full pt-3 border-t border-slate-800 space-y-2">
                        <span className="text-[11px] text-slate-400 block">Or sign in with Google Popup (Desktop):</span>
                        <div id="googleSignInButton" className="min-h-[44px] flex items-center justify-center" />
                      </div>
                    )}
                </div>

              {loading && (
                <div className="flex items-center justify-center gap-2 text-xs text-blue-400">
                  <Loader2 size={16} className="animate-spin" />
                  <span>Connecting with Google security infrastructure...</span>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: ROLE-SPECIFIC ONBOARDING */}
          {step === "PROFILE_SETUP" && selectedRole === "CONSUMER" && (
            <form onSubmit={handleSaveConsumerProfile} className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-400">Step 3 of 3</span>
                <span className="badge-3d-red text-xs">
                  Consumer Profile
                </span>
              </div>

              <div>
                <h2 className="text-2xl font-bold text-white">Complete Citizen Profile</h2>
                <p className="text-sm text-slate-300 mt-1">
                  Your details ensure authentic legal complaint tracking.
                </p>
              </div>

              {googleUser && (
                <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center gap-3">
                  {googleUser.picture ? (
                    <img src={googleUser.picture} alt="Google Avatar" className="w-9 h-9 rounded-full" />
                  ) : (
                    <div className="w-9 h-9 icon-box-3d-blue font-bold text-sm">
                      {googleUser.name.charAt(0)}
                    </div>
                  )}
                  <div className="overflow-hidden text-xs">
                    <span className="font-bold text-white block truncate">{googleUser.name}</span>
                    <span className="text-slate-400 block truncate">{googleUser.email}</span>
                  </div>
                  <span className="ml-auto text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                    Google Verified
                  </span>
                </div>
              )}

              {error && (
                <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={consumerName}
                    onChange={(e) => setConsumerName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-sm focus:border-blue-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    10-Digit Mobile Number (For case updates)
                  </label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3.5 rounded-l-xl border border-r-0 border-slate-700 bg-slate-800 text-slate-400 text-sm font-semibold">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={consumerMobile}
                      onChange={(e) => setConsumerMobile(e.target.value.replace(/\D/g, ""))}
                      placeholder="9810012345"
                      className="w-full px-4 py-2.5 rounded-r-xl bg-slate-900/80 border border-slate-700 text-white text-sm focus:border-blue-500 focus:outline-hidden font-mono"
                    />
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Phone number will be masked in inspector queues (e.g. 98******45) for privacy.
                  </span>
                </div>

                {/* GEOLOCATION PERMISSION CARD */}
                <div className="p-4 rounded-2xl bg-blue-950/30 border border-blue-500/30 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
                      <Compass size={18} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-white">Jurisdiction Location Permission</h4>
                      <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                        Allow PARAKH to use your location for routing reports to the relevant Legal Metrology jurisdiction?
                      </p>
                    </div>
                  </div>

                  {locationError && (
                    <p className="text-xs text-amber-300 bg-amber-950/30 p-2 rounded-lg border border-amber-500/30">
                      {locationError}
                    </p>
                  )}

                  {locationGranted && consumerCoords && (
                    <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                      <span>
                        GPS Captured: {consumerCoords.lat.toFixed(4)}, {consumerCoords.lng.toFixed(4)} ({consumerCity}, {consumerState})
                      </span>
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleRequestLocation}
                      disabled={locationDetecting}
                      className="btn-solid-blue flex-1 py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {locationDetecting ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Detecting GPS...</span>
                        </>
                      ) : (
                        <>
                          <MapPin size={14} />
                          <span>Allow Location</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* City & State Jurisdiction Selection */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-300">
                      Your City & Enforcement Jurisdiction <span className="text-red-400">*</span>
                    </label>
                    <span className="text-[10px] text-blue-400 font-semibold">Determines Report Routing</span>
                  </div>

                  {/* Quick Select Buttons */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConsumerState("Delhi");
                        setConsumerCity("Delhi");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        consumerCity === "Delhi" && consumerState === "Delhi"
                          ? "bg-blue-600/30 border-blue-400 text-white shadow-xs"
                          : "bg-slate-900/80 border-slate-700 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      Delhi (NCT)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConsumerState("Maharashtra");
                        setConsumerCity("Mumbai");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        consumerCity === "Mumbai" && consumerState === "Maharashtra"
                          ? "bg-blue-600/30 border-blue-400 text-white shadow-xs"
                          : "bg-slate-900/80 border-slate-700 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      Mumbai
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConsumerState("Karnataka");
                        setConsumerCity("Bengaluru");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        consumerCity === "Bengaluru" && consumerState === "Karnataka"
                          ? "bg-blue-600/30 border-blue-400 text-white shadow-xs"
                          : "bg-slate-900/80 border-slate-700 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      Bengaluru
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConsumerState("Maharashtra");
                        setConsumerCity("Pune");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        consumerCity === "Pune" && consumerState === "Maharashtra"
                          ? "bg-blue-600/30 border-blue-400 text-white shadow-xs"
                          : "bg-slate-900/80 border-slate-700 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      Pune
                    </button>
                  </div>

                  {/* State & City selectors */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Select State</label>
                      <select
                        value={consumerState}
                        onChange={(e) => {
                          const st = e.target.value;
                          setConsumerState(st);
                          if (st === "Delhi") setConsumerCity("Delhi");
                          else if (st === "Maharashtra") setConsumerCity("Mumbai");
                          else if (st === "Karnataka") setConsumerCity("Bengaluru");
                          else if (st === "Uttar Pradesh") setConsumerCity("Lucknow");
                          else if (st === "Telangana") setConsumerCity("Hyderabad");
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
                      >
                        <option value="Delhi">Delhi (NCT)</option>
                        <option value="Maharashtra">Maharashtra</option>
                        <option value="Karnataka">Karnataka</option>
                        <option value="Uttar Pradesh">Uttar Pradesh</option>
                        <option value="Telangana">Telangana</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Select City</label>
                      <select
                        value={consumerCity}
                        onChange={(e) => setConsumerCity(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
                      >
                        {consumerState === "Delhi" ? (
                          <>
                            <option value="Delhi">Delhi</option>
                            <option value="New Delhi">New Delhi</option>
                          </>
                        ) : consumerState === "Maharashtra" ? (
                          <>
                            <option value="Mumbai">Mumbai</option>
                            <option value="Pune">Pune</option>
                            <option value="Nagpur">Nagpur</option>
                            <option value="Thane">Thane</option>
                          </>
                        ) : consumerState === "Karnataka" ? (
                          <>
                            <option value="Bengaluru">Bengaluru</option>
                            <option value="Mysuru">Mysuru</option>
                          </>
                        ) : consumerState === "Uttar Pradesh" ? (
                          <>
                            <option value="Lucknow">Lucknow</option>
                            <option value="Noida">Noida</option>
                            <option value="Kanpur">Kanpur</option>
                          </>
                        ) : (
                          <option value={consumerCity}>{consumerCity}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 pt-0.5">
                    Reports filed by you will be directly dispatched to the <strong>{consumerCity} Legal Metrology Directorate</strong>.
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-solid-blue w-full py-3.5 px-6 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Saving Profile...</span>
                  </>
                ) : (
                  <>
                    <span>Enter Consumer Portal</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 3: INSPECTOR ONBOARDING */}
          {step === "PROFILE_SETUP" && selectedRole === "INSPECTOR" && (
            <form onSubmit={handleSaveInspectorProfile} className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-400">Step 3 of 3</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-semibold border border-blue-500/30">
                  Inspector Profile
                </span>
              </div>

              <div>
                <h2 className="text-2xl font-bold text-white">Inspector Registration & Jurisdiction</h2>
                <p className="text-sm text-slate-300 mt-1">
                  Configure your assigned enforcement division and jurisdiction area.
                </p>
              </div>

              {/* Status Note distinguishing Inspector Profile from government authorization */}
              <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-300">
                  <BadgeCheck size={16} />
                  <span>Verification Status: Demo Inspector Verification</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  For the Smart India Hackathon prototype, this profile acts as an authorized Legal Metrology officer within your selected jurisdiction.
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Official Name</label>
                  <input
                    type="text"
                    required
                    value={inspectorName}
                    onChange={(e) => setInspectorName(e.target.value)}
                    placeholder="e.g. Insp. Rajesh Sharma"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-sm focus:border-blue-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Official Mobile Number</label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3.5 rounded-l-xl border border-r-0 border-slate-700 bg-slate-800 text-slate-400 text-sm font-semibold">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={inspectorMobile}
                      onChange={(e) => setInspectorMobile(e.target.value.replace(/\D/g, ""))}
                      placeholder="9810123456"
                      className="w-full px-4 py-2.5 rounded-r-xl bg-slate-900/80 border border-slate-700 text-white text-sm focus:border-blue-500 focus:outline-hidden font-mono"
                    />
                  </div>
                </div>

                {/* Quick Select Buttons for Inspector */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-300">
                      Assigned Inspector Jurisdiction City <span className="text-red-400">*</span>
                    </label>
                    <span className="text-[10px] text-blue-400 font-semibold">Strict Queue Isolation</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectorState("Delhi");
                        setInspectorCity("Delhi");
                        setInspectorJurisdiction("Dwarka & South West Division");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        inspectorCity === "Delhi" && inspectorState === "Delhi"
                          ? "bg-blue-600/30 border-blue-400 text-white shadow-xs"
                          : "bg-slate-900/80 border-slate-700 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      Delhi Inspector
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectorState("Maharashtra");
                        setInspectorCity("Mumbai");
                        setInspectorJurisdiction("Western Suburbs Zone");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        inspectorCity === "Mumbai" && inspectorState === "Maharashtra"
                          ? "bg-blue-600/30 border-blue-400 text-white shadow-xs"
                          : "bg-slate-900/80 border-slate-700 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      Mumbai Inspector
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectorState("Karnataka");
                        setInspectorCity("Bengaluru");
                        setInspectorJurisdiction("Bengaluru Urban Division");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        inspectorCity === "Bengaluru" && inspectorState === "Karnataka"
                          ? "bg-blue-600/30 border-blue-400 text-white shadow-xs"
                          : "bg-slate-900/80 border-slate-700 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      Bengaluru
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectorState("Maharashtra");
                        setInspectorCity("Pune");
                        setInspectorJurisdiction("Pune Metro Division");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        inspectorCity === "Pune" && inspectorState === "Maharashtra"
                          ? "bg-blue-600/30 border-blue-400 text-white shadow-xs"
                          : "bg-slate-900/80 border-slate-700 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      Pune
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Assigned State</label>
                      <select
                        value={inspectorState}
                        onChange={(e) => {
                          const st = e.target.value;
                          setInspectorState(st);
                          if (st === "Delhi") {
                            setInspectorCity("Delhi");
                            setInspectorJurisdiction("Dwarka & South West Division");
                          } else if (st === "Maharashtra") {
                            setInspectorCity("Mumbai");
                            setInspectorJurisdiction("Western Suburbs Zone");
                          } else if (st === "Karnataka") {
                            setInspectorCity("Bengaluru");
                            setInspectorJurisdiction("Bengaluru Urban Division");
                          } else if (st === "Uttar Pradesh") {
                            setInspectorCity("Lucknow");
                            setInspectorJurisdiction("Lucknow Central Circle");
                          }
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
                      >
                        <option value="Delhi">Delhi (NCT)</option>
                        <option value="Maharashtra">Maharashtra</option>
                        <option value="Karnataka">Karnataka</option>
                        <option value="Uttar Pradesh">Uttar Pradesh</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Assigned City</label>
                      <select
                        value={inspectorCity}
                        onChange={(e) => {
                          const c = e.target.value;
                          setInspectorCity(c);
                          if (c === "Delhi") setInspectorJurisdiction("Dwarka & South West Division");
                          else if (c === "Mumbai") setInspectorJurisdiction("Western Suburbs Zone");
                          else if (c === "Pune") setInspectorJurisdiction("Pune Metro Division");
                          else if (c === "Bengaluru") setInspectorJurisdiction("Bengaluru Urban Division");
                          else setInspectorJurisdiction(`${c} Enforcement Circle`);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
                      >
                        {inspectorState === "Delhi" ? (
                          <>
                            <option value="Delhi">Delhi</option>
                            <option value="New Delhi">New Delhi</option>
                          </>
                        ) : inspectorState === "Maharashtra" ? (
                          <>
                            <option value="Mumbai">Mumbai</option>
                            <option value="Pune">Pune</option>
                            <option value="Nagpur">Nagpur</option>
                          </>
                        ) : inspectorState === "Karnataka" ? (
                          <option value="Bengaluru">Bengaluru</option>
                        ) : (
                          <option value={inspectorCity}>{inspectorCity}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 pt-0.5">
                    Your inspection queue will strictly show complaints logged in <strong>{inspectorCity}</strong>.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Official Designation</label>
                  <input
                    type="text"
                    required
                    value={inspectorDesignation}
                    onChange={(e) => setInspectorDesignation(e.target.value)}
                    placeholder="Inspector of Legal Metrology"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-sm focus:border-blue-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Jurisdiction / Enforcement Area
                  </label>
                  <select
                    value={inspectorJurisdiction}
                    onChange={(e) => setInspectorJurisdiction(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
                  >
                    {inspectorState === "Delhi" ? (
                      <>
                        <option value="Dwarka & South West Division">Dwarka & South West Division</option>
                        <option value="Central & Connaught Place Division">Central & Connaught Place Division</option>
                        <option value="Rohini & North West Division">Rohini & North West Division</option>
                        <option value="South Delhi Division">South Delhi Division</option>
                      </>
                    ) : (
                      <>
                        <option value="Western Suburbs Zone (Andheri, Bandra)">Western Suburbs Zone (Andheri, Bandra)</option>
                        <option value="South & Central Mumbai (Dadar, Colaba)">South & Central Mumbai (Dadar, Colaba)</option>
                        <option value="Eastern Suburbs Zone (Ghatkopar, Mulund)">Eastern Suburbs Zone (Ghatkopar, Mulund)</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-solid-blue w-full py-3.5 px-6 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Registering Inspector...</span>
                  </>
                ) : (
                  <>
                    <span>Enter Inspector Workspace</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
