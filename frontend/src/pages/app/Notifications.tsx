import { useState } from "react";
import { Link } from "react-router";
import { Bell, AlertTriangle, CheckCircle, Info, Check } from "lucide-react";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

interface NotificationItem {
  id: string;
  type: "info" | "warning" | "danger" | "success";
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  link?: string;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif-1",
    type: "info",
    title: "Backend Connected",
    message: "FastAPI and PostgreSQL database are online and active at 127.0.0.1:8000.",
    timestamp: "Just now",
    read: false,
    link: "/app/dashboard",
  },
  {
    id: "notif-2",
    type: "success",
    title: "End-to-End Pipeline Ready",
    message: "Image OCR, statutory rule engine, and risk scoring are fully operational.",
    timestamp: "5m ago",
    read: false,
    link: "/app/new-inspection",
  },
  {
    id: "notif-3",
    type: "info",
    title: "Reports Export Enabled",
    message: "Legal Metrology Inspection Reports can be printed or exported as JSON artifacts.",
    timestamp: "1h ago",
    read: true,
    link: "/app/reports",
  },
];

export default function Notifications() {
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);

  const markAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const markOneRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const typeConfig = {
    info: { icon: Info, color: B, bg: "#EBF2FF", border: "#C7DCFF" },
    warning: { icon: AlertTriangle, color: "#C77C02", bg: "#FFFBEB", border: "#FDE68A" },
    danger: { icon: AlertTriangle, color: "#C62828", bg: "#FEF2F2", border: "#FECACA" },
    success: { icon: CheckCircle, color: "#16803C", bg: "#F0FDF4", border: "#86EFAC" },
  };

  return (
    <div className="p-6 md:p-8 space-y-6" style={{ background: BG, minHeight: "100%" }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold mb-1" style={{ color: N }}>Notifications</h1>
          <p className="text-sm" style={{ color: TXT2 }}>System alerts, inspection updates, and regulatory notices</p>
        </div>
        <button
          onClick={markAllRead}
          className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
        >
          <Check size={13} /> Mark All as Read
        </button>
      </div>

      <div className="space-y-3">
        {notifications.map((notif) => {
          const cfg = typeConfig[notif.type];
          const Icon = cfg.icon;
          return (
            <div
              key={notif.id}
              className="rounded-xl p-4 flex items-start gap-3 relative transition-all"
              style={{
                background: notif.read ? "white" : cfg.bg,
                border: `1px solid ${notif.read ? BORDER : cfg.border}`,
                opacity: notif.read ? 0.85 : 1,
              }}
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: notif.read ? BG : cfg.bg }}>
                <Icon size={15} style={{ color: cfg.color }} />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-4 mb-0.5">
                  <div className="font-semibold text-sm" style={{ color: TXT }}>{notif.title}</div>
                  <span className="text-xs text-gray-400 whitespace-nowrap">{notif.timestamp}</span>
                </div>
                <div className="text-xs text-gray-600 mb-2">{notif.message}</div>
                <div className="flex items-center gap-3">
                  {notif.link && (
                    <Link to={notif.link} className="text-xs font-semibold hover:underline" style={{ color: B }}>
                      Open Link &rarr;
                    </Link>
                  )}
                  {!notif.read && (
                    <button
                      onClick={() => markOneRead(notif.id)}
                      className="text-xs text-gray-500 hover:text-gray-700 cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
