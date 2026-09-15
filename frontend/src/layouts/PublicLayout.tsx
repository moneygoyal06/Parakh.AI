import { Outlet, Link, useLocation } from "react-router";
import { useState, useEffect } from "react";
import { Menu, X, LogOut, MapPin } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import ConsumerReportModal from "../components/consumer/ConsumerReportModal";
import CityPromptModal from "../components/common/CityPromptModal";

const navLinks = [
  { label: "About", href: "/#about" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Features", href: "/#features" },
  { label: "Consumer Portal", href: "/consumer" },
  { label: "FAQ", href: "/#faq" },
];

function UserAvatar({ name, profileImage }: { name: string; profileImage?: string }) {
  const [imgError, setImgError] = useState(false);
  const initials = (name || "US").slice(0, 2).toUpperCase();

  if (!profileImage || imgError) {
    return (
      <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-500 to-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 border border-sky-300/40 shadow-xs">
        {initials}
      </div>
    );
  }

  return (
    <img
      src={profileImage}
      alt={name}
      onError={() => setImgError(true)}
      className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-500 shadow-xs"
    />
  );
}

export default function PublicLayout() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [consumerReportModalOpen, setConsumerReportModalOpen] = useState(false);
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const location = useLocation();
  const { user, role, logout } = useAuth();
  const isLoginPage = location.pathname === "/login";

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, []);

  if (isLoginPage) return <Outlet />;

  const isHomePage = location.pathname === "/";
  const isConsumerRoute = location.pathname.startsWith("/consumer");
  const isConsumer = role === "USER" || role === "CONSUMER";

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Header */}
      <header
        className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
        style={{
          background: isHomePage
            ? (scrolled ? "rgba(6, 26, 46, 0.96)" : "transparent")
            : "#061A2E",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          borderBottom: isHomePage && !scrolled ? "1px solid transparent" : "1px solid rgba(255, 255, 255, 0.12)",
          boxShadow: isHomePage && !scrolled ? "none" : "0 4px 20px rgba(0, 0, 0, 0.35)",
        }}
      >
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center no-underline transition-opacity hover:opacity-90">
            <img src="/parakh-logo-light.png" alt="PARAKH AI" className="h-7 md:h-8 w-auto object-contain" />
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8">
            {user && (isConsumer || isConsumerRoute) ? (
              <>
                <Link
                  to="/consumer"
                  className={`text-sm font-semibold transition-colors no-underline ${
                    location.pathname === "/consumer" ? "text-cyan-400" : "text-slate-300 hover:text-white"
                  }`}
                >
                  Dashboard & My Reports
                </Link>
                <Link
                  to="/consumer/report"
                  className={`text-sm font-semibold transition-colors no-underline ${
                    location.pathname === "/consumer/report" ? "text-cyan-400" : "text-slate-300 hover:text-white"
                  }`}
                >
                  + File MRP Report
                </Link>
                <Link
                  to="/"
                  className="text-sm font-medium text-slate-400 hover:text-white no-underline transition-colors"
                >
                  Home
                </Link>
              </>
            ) : (
              navLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  className="text-sm font-medium transition-colors hover:text-[#00B8D9] no-underline"
                  style={{ color: "#A8BDD3" }}
                >
                  {link.label}
                </a>
              ))
            )}
          </nav>

          {/* CTA / Auth Actions */}
          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                {/* Red Report Button for Consumer if not already on report page */}
                {isConsumer && location.pathname !== "/consumer/report" && (
                  <Link
                    to="/consumer/report"
                    className="btn-solid-red px-3.5 py-1.5 text-xs font-bold cursor-pointer no-underline inline-flex items-center gap-1.5 shadow-md"
                  >
                    + Report MRP Violation
                  </Link>
                )}

                {role === "INSPECTOR" && (
                  <Link
                    to="/app/dashboard"
                    className="btn-solid-blue px-4 py-2 text-xs"
                  >
                    Workspace
                  </Link>
                )}

                <div className="flex items-center gap-2 pl-3 border-l border-slate-700">
                  <UserAvatar name={user.name} profileImage={user.profile_image} />
                  <span className="text-xs text-white font-medium max-w-[120px] truncate" title={user.name}>
                    {user.name}
                  </span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    role === "INSPECTOR"
                      ? "bg-blue-500/20 text-blue-300 border border-blue-500/40"
                      : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  }`}>
                    {role === "INSPECTOR" ? "Inspector" : "Consumer"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCityModalOpen(true)}
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-900/60 text-blue-200 border border-blue-400/30 hover:bg-blue-800 transition-colors cursor-pointer"
                    title="Click to switch your city"
                  >
                    <MapPin size={10} className="text-red-400" />
                    <span>{user.city || "Delhi"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => logout()}
                    title="Sign Out"
                    className="p-1.5 text-slate-400 hover:text-white rounded transition-colors cursor-pointer"
                  >
                    <LogOut size={15} />
                  </button>
                </div>
              </>
            ) : (
              <>
                <Link
                  to="/consumer"
                  className="text-xs font-semibold text-sky-300 hover:text-white no-underline px-2 py-1"
                >
                  Consumer Portal
                </Link>
                <Link
                  to="/login"
                  className="text-sm font-medium px-4 py-2 rounded transition-colors no-underline text-white hover:text-[#00B8D9]"
                >
                  Login
                </Link>
                <Link
                  to="/consumer/report"
                  className="btn-solid-red px-3.5 py-2 text-xs font-bold cursor-pointer no-underline inline-flex items-center"
                >
                  + Report MRP Violation
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded text-white"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile Nav */}
        {mobileOpen && (
          <div
            className="md:hidden border-t px-6 py-4 flex flex-col gap-4"
            style={{ borderColor: "rgba(255, 255, 255, 0.08)", background: "#061A2E" }}
          >
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="text-sm font-medium no-underline hover:text-[#00B8D9]"
                style={{ color: "#A8BDD3" }}
              >
                {link.label}
              </a>
            ))}
            <div className="flex flex-col gap-2 pt-2 border-t" style={{ borderColor: "rgba(255, 255, 255, 0.08)" }}>
              {user ? (
                <>
                  <div className="flex items-center justify-between py-2 text-white text-xs">
                    <div className="flex items-center gap-2">
                      <UserAvatar name={user.name} profileImage={user.profile_image} />
                      <div>
                        <span className="font-bold block">{user.name}</span>
                        <span className="text-[10px] text-sky-300">{user.city || "Delhi"} &bull; {role}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { logout(); setMobileOpen(false); }}
                      className="text-slate-400 hover:text-white text-xs font-semibold px-2 py-1"
                    >
                      Sign Out
                    </button>
                  </div>
                  {isConsumer && (
                    <div className="flex flex-col gap-2 pt-1">
                      <Link
                        to="/consumer"
                        onClick={() => setMobileOpen(false)}
                        className="px-4 py-2 text-xs font-bold text-sky-200 bg-sky-950/60 border border-sky-400/30 rounded-lg text-center no-underline"
                      >
                        Citizen Dashboard & My Reports
                      </Link>
                      <Link
                        to="/consumer/report"
                        onClick={() => setMobileOpen(false)}
                        className="btn-solid-red w-full py-2.5 text-xs font-bold cursor-pointer no-underline text-center inline-block"
                      >
                        + Report MRP Violation
                      </Link>
                    </div>
                  )}
                  {role === "INSPECTOR" && (
                    <Link
                      to="/app/dashboard"
                      onClick={() => setMobileOpen(false)}
                      className="btn-primary py-2.5 text-sm w-full text-center"
                    >
                      Inspector Workspace
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link to="/login" className="text-sm font-medium py-2 no-underline text-white">Login</Link>
                  <Link
                    to="/consumer/report"
                    onClick={() => setMobileOpen(false)}
                    className="btn-solid-red py-2.5 text-xs font-bold w-full text-center no-underline"
                  >
                    Report MRP Violation
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Page Content */}
      <main className={`flex-1 ${isHomePage ? "" : "pt-20 md:pt-24"}`}>
        <Outlet />
      </main>

      {/* Consumer Report Modal */}
      <ConsumerReportModal
        isOpen={consumerReportModalOpen}
        onClose={() => setConsumerReportModalOpen(false)}
      />

      {/* City Switch / Prompt Modal */}
      <CityPromptModal
        isOpen={cityModalOpen}
        onClose={() => setCityModalOpen(false)}
        canDismiss={true}
      />
    </div>
  );
}

