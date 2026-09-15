import { User, Mail, Phone, MapPin, Calendar, Shield } from "lucide-react";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

export default function Profile() {
  const inspector = {
    name: "Inspector Rajesh Sharma",
    designation: "Senior Legal Metrology Officer",
    department: "Department of Consumer Affairs, Legal Metrology Division",
    employee_id: "LM-DEL-2024-042",
    email: "rajesh.sharma@gov.in",
    phone: "+91 98102 34567",
    zone: "North Zone &bull; New Delhi HQ",
    joined: "June 2019",
    jurisdiction: "Standards of Weights and Measures Enforcement (Rules 2011)",
  };

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      <div>
        <h1 className="text-xl font-bold mb-1" style={{ color: N }}>Inspector Profile</h1>
        <p className="text-sm" style={{ color: TXT2 }}>Official credentials, jurisdiction and active deployment details</p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Profile card */}
        <div className="md:col-span-1">
          <div className="solid-card rounded-2xl p-6 text-center">
            <div className="w-20 h-20 rounded-full flex items-center justify-center text-white font-bold text-2xl mx-auto mb-4" style={{ background: N }}>
              RS
            </div>
            <h2 className="font-bold text-base mb-0.5" style={{ color: TXT }}>{inspector.name}</h2>
            <p className="text-xs mb-3" style={{ color: TXT2 }}>{inspector.designation}</p>
            <span className="pill-blue text-xs font-bold px-3 py-1 rounded-full">
              Authorized Enforcement Officer
            </span>
            <div className="mt-4 pt-4 border-t" style={{ borderColor: "#E2E8F0" }}>
              <div className="text-xs mb-0.5" style={{ color: TXT2 }}>Employee ID</div>
              <div className="font-mono text-sm font-semibold" style={{ color: TXT }}>{inspector.employee_id}</div>
            </div>
          </div>
        </div>

        {/* Details card */}
        <div className="md:col-span-2">
          <div className="solid-card rounded-2xl p-6 space-y-4">
            <h3 className="font-bold text-sm" style={{ color: N }}>Official Credentials & Jurisdiction</h3>
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-xl border" style={{ borderColor: BORDER }}>
                <div className="flex items-center gap-2 mb-1" style={{ color: TXT2 }}>
                  <Mail size={13} /> Official Email
                </div>
                <div className="font-medium text-sm" style={{ color: TXT }}>{inspector.email}</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ borderColor: BORDER }}>
                <div className="flex items-center gap-2 mb-1" style={{ color: TXT2 }}>
                  <Phone size={13} /> Contact Phone
                </div>
                <div className="font-medium text-sm" style={{ color: TXT }}>{inspector.phone}</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ borderColor: BORDER }}>
                <div className="flex items-center gap-2 mb-1" style={{ color: TXT2 }}>
                  <MapPin size={13} /> Zone / Deployment
                </div>
                <div className="font-medium text-sm" style={{ color: TXT }}>New Delhi HQ &bull; Connaught Place</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ borderColor: BORDER }}>
                <div className="flex items-center gap-2 mb-1" style={{ color: TXT2 }}>
                  <Shield size={13} /> Enforcement Scope
                </div>
                <div className="font-medium text-sm" style={{ color: TXT }}>Legal Metrology Act, 2009</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-100 text-xs text-blue-900 space-y-1">
              <div className="font-semibold">Digital Signature & Authorization</div>
              <p>Inspector decisions are logged to PostgreSQL with immutable timestamp and user identifier for statutory audits.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
