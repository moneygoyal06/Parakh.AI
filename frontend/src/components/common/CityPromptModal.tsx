import React, { useState, useEffect } from "react";
import { MapPin, CheckCircle2, Shield, Building2, Compass, AlertCircle, X, ChevronRight } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";

interface CityPromptModalProps {
  isOpen: boolean;
  onClose?: () => void;
  canDismiss?: boolean;
  onCitySaved?: (city: string, state: string) => void;
}

const CITY_OPTIONS: Record<string, string[]> = {
  "Delhi": ["Delhi", "New Delhi"],
  "Maharashtra": ["Mumbai", "Pune", "Nagpur", "Thane", "Nashik"],
  "Karnataka": ["Bengaluru", "Mysuru", "Hubballi"],
  "Uttar Pradesh": ["Lucknow", "Noida", "Kanpur", "Varanasi"],
  "Telangana": ["Hyderabad", "Warangal"],
  "West Bengal": ["Kolkata", "Howrah"],
  "Gujarat": ["Ahmedabad", "Surat", "Vadodara"],
  "Tamil Nadu": ["Chennai", "Coimbatore"],
};

export default function CityPromptModal({
  isOpen,
  onClose,
  canDismiss = true,
  onCitySaved,
}: CityPromptModalProps) {
  const { user, updateUserProfile } = useAuth();

  const [selectedState, setSelectedState] = useState<string>(user?.state || "Delhi");
  const [selectedCity, setSelectedCity] = useState<string>(user?.city || "Delhi");
  const [customCity, setCustomCity] = useState<string>("");
  const [isCustom, setIsCustom] = useState<boolean>(false);
  const [jurisdiction, setJurisdiction] = useState<string>(user?.jurisdiction || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.state) setSelectedState(user.state);
    if (user?.city) setSelectedCity(user.city);
    if (user?.jurisdiction) setJurisdiction(user.jurisdiction);
  }, [user]);

  if (!isOpen) return null;

  const handleStateChange = (st: string) => {
    setSelectedState(st);
    const cities = CITY_OPTIONS[st] || ["Other"];
    setSelectedCity(cities[0] || "Other");
    setIsCustom(false);

    if (user?.role === "INSPECTOR") {
      if (st === "Delhi") {
        setJurisdiction("Dwarka & South West Division");
      } else if (st === "Maharashtra") {
        setJurisdiction("Western Suburbs Zone (Andheri, Bandra)");
      } else {
        setJurisdiction(`${cities[0]} Central Enforcement Circle`);
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCity = isCustom ? customCity.trim() : selectedCity.trim();
    if (!finalCity) {
      setError("Please select or enter your city.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updatePayload: any = {
        state: selectedState,
        city: finalCity,
      };

      if (user?.role === "INSPECTOR") {
        const finalZone = jurisdiction.trim() || `${finalCity} Division`;
        updatePayload.jurisdiction = finalZone;
        updatePayload.jurisdiction_zone = finalZone;
      }

      await updateUserProfile(updatePayload);
      if (onCitySaved) onCitySaved(finalCity, selectedState);
      if (onClose) onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to update city profile.");
    } finally {
      setSaving(false);
    }
  };

  const isInspector = user?.role === "INSPECTOR";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#0A2540] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col my-auto">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-[#061A2E] to-[#0A2540] border-b border-slate-800 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-400/30 flex items-center justify-center">
              <MapPin size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-1.5">
                <span>{isInspector ? "Enforcement Jurisdiction City" : "Your City / Jurisdiction"}</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {isInspector
                  ? "Select the assigned city for your inspection queue"
                  : "All MRP violations you file will be routed to your city's inspector squad"}
              </p>
            </div>
          </div>

          {canDismiss && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
              <AlertCircle size={15} className="text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Quick Major Cities */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Popular Jurisdictions
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedState("Delhi");
                  setSelectedCity("Delhi");
                  setIsCustom(false);
                  if (isInspector) setJurisdiction("Dwarka & South West Division");
                }}
                className={`p-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-all ${
                  selectedCity === "Delhi" && selectedState === "Delhi" && !isCustom
                    ? "bg-blue-600/30 border-blue-400 text-white shadow-sm"
                    : "bg-slate-900/60 border-slate-700/80 text-slate-300 hover:border-slate-600"
                }`}
              >
                <div>
                  <div className="font-bold">Delhi (NCT)</div>
                  <div className="text-[10px] text-slate-400">Delhi Jurisdiction</div>
                </div>
                {selectedCity === "Delhi" && selectedState === "Delhi" && !isCustom && (
                  <CheckCircle2 size={14} className="text-blue-400 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedState("Maharashtra");
                  setSelectedCity("Mumbai");
                  setIsCustom(false);
                  if (isInspector) setJurisdiction("Western Suburbs Zone (Andheri, Bandra)");
                }}
                className={`p-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-all ${
                  selectedCity === "Mumbai" && selectedState === "Maharashtra" && !isCustom
                    ? "bg-blue-600/30 border-blue-400 text-white shadow-sm"
                    : "bg-slate-900/60 border-slate-700/80 text-slate-300 hover:border-slate-600"
                }`}
              >
                <div>
                  <div className="font-bold">Mumbai</div>
                  <div className="text-[10px] text-slate-400">Maharashtra Division</div>
                </div>
                {selectedCity === "Mumbai" && selectedState === "Maharashtra" && !isCustom && (
                  <CheckCircle2 size={14} className="text-blue-400 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedState("Karnataka");
                  setSelectedCity("Bengaluru");
                  setIsCustom(false);
                  if (isInspector) setJurisdiction("Bengaluru Urban Division");
                }}
                className={`p-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-all ${
                  selectedCity === "Bengaluru" && selectedState === "Karnataka" && !isCustom
                    ? "bg-blue-600/30 border-blue-400 text-white shadow-sm"
                    : "bg-slate-900/60 border-slate-700/80 text-slate-300 hover:border-slate-600"
                }`}
              >
                <div>
                  <div className="font-bold">Bengaluru</div>
                  <div className="text-[10px] text-slate-400">Karnataka Division</div>
                </div>
                {selectedCity === "Bengaluru" && selectedState === "Karnataka" && !isCustom && (
                  <CheckCircle2 size={14} className="text-blue-400 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedState("Maharashtra");
                  setSelectedCity("Pune");
                  setIsCustom(false);
                  if (isInspector) setJurisdiction("Pune Metro Division");
                }}
                className={`p-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-all ${
                  selectedCity === "Pune" && selectedState === "Maharashtra" && !isCustom
                    ? "bg-blue-600/30 border-blue-400 text-white shadow-sm"
                    : "bg-slate-900/60 border-slate-700/80 text-slate-300 hover:border-slate-600"
                }`}
              >
                <div>
                  <div className="font-bold">Pune</div>
                  <div className="text-[10px] text-slate-400">Maharashtra Division</div>
                </div>
                {selectedCity === "Pune" && selectedState === "Maharashtra" && !isCustom && (
                  <CheckCircle2 size={14} className="text-blue-400 shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* Select State & City Dropdowns */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">State / UT</label>
              <select
                value={selectedState}
                onChange={(e) => handleStateChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
              >
                {Object.keys(CITY_OPTIONS).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">City</label>
              <select
                value={isCustom ? "CUSTOM" : selectedCity}
                onChange={(e) => {
                  if (e.target.value === "CUSTOM") {
                    setIsCustom(true);
                  } else {
                    setIsCustom(false);
                    setSelectedCity(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
              >
                {(CITY_OPTIONS[selectedState] || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="CUSTOM">+ Enter Custom City</option>
              </select>
            </div>
          </div>

          {isCustom && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Custom City Name</label>
              <input
                type="text"
                required
                value={customCity}
                onChange={(e) => setCustomCity(e.target.value)}
                placeholder="e.g. Surat, Indore, Chandigarh"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
              />
            </div>
          )}

          {isInspector && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Assigned Enforcement Zone / Division
              </label>
              <input
                type="text"
                required
                value={jurisdiction}
                onChange={(e) => setJurisdiction(e.target.value)}
                placeholder="e.g. Central & West Division"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-blue-500 focus:outline-hidden"
              />
            </div>
          )}

          {/* Routing Explanation Note */}
          <div className="p-3 rounded-xl bg-blue-950/40 border border-blue-500/30 text-[11px] text-blue-300 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <Shield size={14} className="text-blue-400" />
              <span>Strict City Jurisdiction Boundary</span>
            </div>
            <p className="text-[10px] text-slate-300 leading-relaxed">
              PARAKH enforces zero cross-city leakage. Reports filed in <strong>{isCustom ? customCity || "your city" : selectedCity}</strong> are only accessible by inspectors authorized for <strong>{isCustom ? customCity || "your city" : selectedCity}</strong>.
            </p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-solid-blue w-full py-2.5 px-4 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <span>Saving Jurisdiction...</span>
            ) : (
              <>
                <span>Confirm & Set City ({isCustom ? customCity || "Custom" : selectedCity})</span>
                <ChevronRight size={14} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
