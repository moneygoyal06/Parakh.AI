import { Outlet, Link, useLocation, useNavigate } from "react-router";
import { useState, useEffect } from "react";
import {
  LayoutDashboard, Plus, Clock, History, FileSearch, BarChart3,
  Bell, Settings, HelpCircle, User, Shield, Menu, X, Boxes, LogOut, Store, ShieldCheck,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/app/dashboard" },
  { icon: Store, label: "Consumer Reports", path: "/app/dashboard", badge: "Live" },
  { icon: Plus, label: "New Inspection", path: "/app/new-inspection" },
  { icon: Boxes, label: "Supply Inspection", path: "/app/supply-inspection", badge: "Batch" },
  { icon: Clock, label: "Inspection Queue", path: "/app/history?status=NEEDS_REVIEW" },
  { icon: History, label: "Inspection History", path: "/app/history" },
  { icon: FileSearch, label: "Reports", path: "/app/reports" },
  { icon: BarChart3, label: "Analytics", path: "/app/analytics" },
];

const secondaryNav = [
  { icon: ShieldCheck, label: "Citizen Portal", path: "/consumer" },
  { icon: Bell, label: "Notifications", path: "/app/notifications" },
  { icon: Settings, label: "Settings", path: "/app/settings" },
  { icon: HelpCircle, label: "Help & Support", path: "/app/help" },
];

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role, loading, logout } = useAuth();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        navigate("/login");
      } else if (role !== "INSPECTOR") {
        navigate("/");
      }
    }
  }, [user, role, loading, navigate]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };


  const isActive = (path: string) => {
    const p = path.split("?")[0];
    return location.pathname === p;
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform transition-transform duration-200 ease-in-out md:static md:translate-x-0 flex flex-col justify-between ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ background: "#0A2540", color: "white" }}
      >
        <div>
          {/* Logo */}
          <div className="flex items-center justify-between p-6 border-b border-gray-800">
            <Link to="/app/dashboard" className="flex items-center gap-2.5 no-underline">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-white text-sm" style={{ background: "#1769E0" }}>
                P
              </div>
              <div>
                <span className="font-bold text-base tracking-tight text-white block">PARAKH AI</span>
                <span className="text-[10px] text-gray-400 block -mt-1 tracking-wider uppercase">Legal Metrology</span>
              </div>
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              className="md:hidden text-gray-400 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          {/* Primary Nav */}
          <div className="px-3 py-4 space-y-1">
            <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Operations
            </div>
            {navItems.map((item) => {
              const active = isActive(item.path);
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to={item.path}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors no-underline ${
                    active
                      ? "bg-blue-600 text-white font-semibold"
                      : "text-gray-300 hover:bg-gray-800 hover:text-white"
                  }`}
                >
                  <Icon size={17} strokeWidth={active ? 2.5 : 1.8} />
                  <span>{item.label}</span>
                  {(item as any).badge && (
                    <span className="ml-auto text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                      {(item as any).badge}
                    </span>
                  )}
                </Link>

              );
            })}
          </div>
        </div>

        {/* Secondary Nav & User */}
        <div>
          <div className="px-3 py-2 space-y-1 border-t border-gray-800">
            {secondaryNav.map((item) => {
              const active = isActive(item.path);
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to={item.path}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors no-underline ${
                    active ? "bg-gray-800 text-white" : "text-gray-400 hover:text-white hover:bg-gray-800/50"
                  }`}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          {/* User badge */}
          <div className="p-4 border-t border-gray-800 flex items-center justify-between">
            <Link to="/app/profile" className="flex items-center gap-3 no-underline min-w-0">
              {user?.profile_image ? (
                <img
                  src={user.profile_image}
                  alt={user.name}
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  {user?.name ? user.name.slice(0, 2).toUpperCase() : "IN"}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {user?.name || "Inspector"}
                </div>
                <div className="text-[10px] text-gray-400 truncate">
                  {user?.email || "Legal Metrology"}
                </div>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors ml-2 shrink-0 cursor-pointer"
            >
              <LogOut size={16} />
            </button>
          </div>

        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Top Bar */}
        <div className="md:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-gray-200">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1 rounded text-gray-600 hover:text-gray-900"
          >
            <Menu size={20} />
          </button>
          <span className="font-bold text-sm text-gray-900">PARAKH AI</span>
          <div className="w-6" />
        </div>

        {/* Main page content */}
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
