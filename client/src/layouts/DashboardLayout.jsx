import { useState, useEffect, useRef } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import {
  Users,
  Star,
  Image,
  LogOut,
  Menu,
  X,
  ReceiptText,
  Clock,
  Package,
  BarChart2,
  ShoppingBag,
  Mail,
  FileText,
  Bell,
  ChevronRight,
  ChevronDown,
  Megaphone,
  LayoutGrid,
  Award,
  LayoutTemplate,
  HelpCircle,
} from "lucide-react";
import { ToastProvider, Avatar } from "../components/ui";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";

const navGroups = [
  {
    title: "Analitik & Bisnis",
    items: [
      { name: "Insight", href: "/insights", icon: BarChart2 },
      { name: "Orders", href: "/orders", icon: ShoppingBag },
      { name: "Split Bill", href: "/split-bills", icon: ReceiptText },
      { name: "Split Later", href: "/split-later", icon: Clock },
    ],
  },
  {
    title: "Manajemen Pengguna",
    items: [
      { name: "Users", href: "/users", icon: Users },
      { name: "Reviews", href: "/reviews", icon: Star },
    ],
  },
  {
    title: "Operasional & Konten",
    items: [
      { name: "Landing Page", href: "/landing-page", icon: LayoutTemplate },
      { name: "FAQ", href: "/faqs", icon: HelpCircle },
      { name: "Campaigns", href: "/campaigns", icon: Mail },
      { name: "Ad Campaigns", href: "/ad-campaigns", icon: Megaphone },
      { name: "Entry Points", href: "/entry-points", icon: LayoutGrid },
      { name: "User Level", href: "/user-levels", icon: Award },
      { name: "Blog", href: "/blogs", icon: FileText },
      { name: "Banners", href: "/banners", icon: Image },
      { name: "Subscription", href: "/subscription-packages", icon: Package },
    ],
  },
];

const breadcrumbLabels = {
  "split-bills": "Split Bill",
  "split-later": "Split Later",
  "orders": "Orders",
  "users": "Users",
  "subscription-packages": "Subscription Packages",
  "insights": "Insight",
  "campaigns": "Campaigns",
  "ad-campaigns": "Ad Campaigns",
  "entry-points": "Entry Points",
  "landing-page": "Landing Page",
  "faqs": "FAQ",
  "user-levels": "User Level",
  "blogs": "Blog",
  "banners": "Banners",
  "reviews": "Reviews",
  "new": "Tulis Baru",
};

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [kpis, setKpis] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  useEffect(() => {
    const fetchKpis = async () => {
      try {
        const res = await apiFetch("/api/insights");
        if (res.ok) {
          const result = await res.json();
          if (result.success) {
            setKpis(result.data.kpis);
          }
        }
      } catch (err) {
        console.error("Failed to fetch KPIs for DashboardLayout", err);
      }
    };
    fetchKpis();

    // Refresh every 5 minutes
    const interval = setInterval(fetchKpis, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Close header popovers on click outside or Escape
  useEffect(() => {
    function handleClickOutside(event) {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    }
    function handleKey(event) {
      if (event.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const displayName = user?.name || "Admin";
  const avatarSrc = user?.image || user?.avatar;

  const getBreadcrumbs = () => {
    const pathnames = location.pathname.split("/").filter((x) => x);
    if (pathnames.length === 0) {
      return [{ name: "Akun Pengguna", href: "/" }];
    }

    const crumbs = [{ name: "Dashboard", href: "/" }];
    let currentPath = "";

    pathnames.forEach((segment, index) => {
      currentPath += `/${segment}`;
      let name = breadcrumbLabels[segment] || segment;

      if (index > 0 && !breadcrumbLabels[segment]) {
        const parent = pathnames[index - 1];
        if (parent === "split-bills") name = "Detail Split Bill";
        else if (parent === "split-later") name = "Detail Split Later";
        else if (parent === "orders") name = "Detail Order";
        else if (parent === "users") name = "Detail Pengguna";
        else if (parent === "campaigns") name = "Detail Campaign";
        else if (parent === "blogs") name = "Edit Blog";
      }
      crumbs.push({ name, href: currentPath });
    });

    return crumbs;
  };

  const alerts = [];
  if (kpis?.pendingOrders > 0) {
    alerts.push({
      id: "pending-orders",
      title: "Pending Orders",
      message: `Ada ${kpis.pendingOrders} order pending yang membutuhkan perhatian.`,
      href: "/orders",
      type: "warning",
    });
  }
  if (kpis?.expiredSubscribers > 0) {
    alerts.push({
      id: "expired-subscribers",
      title: "Subscription Expired",
      message: `Ada ${kpis.expiredSubscribers} pelanggan dengan status langganan kedaluwarsa.`,
      href: "/insights",
      type: "info",
    });
  }

  return (
    <ToastProvider>
      <div className="flex h-screen overflow-hidden bg-background">
        {/* Mobile backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/50 lg:hidden backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-30 w-56 flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 bg-white border-r border-border ${sidebarOpen ? "translate-x-0" : "-translate-x-full"
            }`}
        >
          {/* Logo */}
          <div className="flex items-center justify-start h-12 px-6 flex-shrink-0 border-b border-border relative">
            <div className="flex items-center gap-2">
              <img
                src="/img/split-bill-logo-basic.png"
                alt="Split Bill"
                className="w-28 h-auto"
              />
            </div>
            <button
              className="absolute right-4 lg:hidden p-1.5 rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              onClick={() => setSidebarOpen(false)}
            >
              <X size={18} />
            </button>
          </div>

          {/* Nav */}
          <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
            {navGroups.map((group) => (
              <div key={group.title}>
                <p className="px-3 text-[11px] font-semibold text-muted-foreground/70 uppercase tracking-wider mb-1.5">
                  {group.title}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive =
                      item.href === "/"
                        ? location.pathname === "/"
                        : location.pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.name}
                        to={item.href}
                        onClick={() => setSidebarOpen(false)}
                        className={`relative flex items-center gap-3 px-3 py-2 rounded-xs text-sm transition-colors duration-150 group ${isActive
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground font-medium hover:bg-muted hover:text-foreground"
                          }`}
                      >
                        {isActive && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary" />
                        )}
                        <item.icon
                          className={`h-4.5 w-4.5 flex-shrink-0 transition-colors ${isActive
                            ? "text-primary"
                            : "text-muted-foreground group-hover:text-foreground"
                            }`}
                        />
                        <span className="flex-1">{item.name}</span>
                        {item.name === "Orders" && kpis?.pendingOrders > 0 && (
                          <span className="bg-destructive/10 text-destructive text-[11px] font-bold px-1.5 py-0.5 rounded-xs">
                            {kpis.pendingOrders}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        {/* Main */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {/* Header */}
          <header
            className="flex items-center justify-between h-12 px-6 flex-shrink-0 bg-white"
            style={{
              borderBottom: "1px solid var(--border)",
            }}
          >
            <div className="flex items-center gap-3">
              <button
                className="lg:hidden p-2 rounded-sm text-foreground hover:bg-muted transition-colors"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu size={20} />
              </button>

              {/* Breadcrumbs */}
              <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                {getBreadcrumbs().map((crumb, idx) => {
                  const isLast = idx === getBreadcrumbs().length - 1;
                  return (
                    <div key={crumb.href} className="flex items-center gap-1.5">
                      {idx > 0 && <ChevronRight size={14} className="text-muted-foreground/30" />}
                      {isLast ? (
                        <span className="text-foreground font-semibold">{crumb.name}</span>
                      ) : (
                        <Link to={crumb.href} className="hover:text-foreground transition-colors">
                          {crumb.name}
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center ml-auto gap-2">
              {/* Notification Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => {
                    setNotifOpen(!notifOpen);
                    setProfileOpen(false);
                  }}
                  aria-label="Notifikasi"
                  className="relative p-2 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-all duration-150"
                >
                  <Bell size={20} />
                  {alerts.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-destructive border-2 border-white animate-pulse" />
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-sm border border-border shadow-lg py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="px-4 py-2 border-b border-border">
                      <h4 className="font-semibold text-sm text-foreground">Notifikasi & Alert</h4>
                    </div>
                    <div className="max-h-64 overflow-y-auto">
                      {alerts.length === 0 ? (
                        <div className="px-4 py-6 text-center text-xs text-muted-foreground">
                          Tidak ada notifikasi baru
                        </div>
                      ) : (
                        alerts.map((alert) => (
                          <Link
                            key={alert.id}
                            to={alert.href}
                            onClick={() => setNotifOpen(false)}
                            className="block px-4 py-3 hover:bg-muted/50 border-b border-border/50 last:border-b-0 transition-colors"
                          >
                            <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                              <span className={`h-1.5 w-1.5 rounded-full ${alert.type === "warning" ? "bg-warning" : "bg-primary"}`} />
                              {alert.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-1 leading-normal">
                              {alert.message}
                            </p>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile menu */}
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => {
                    setProfileOpen(!profileOpen);
                    setNotifOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  aria-label="Menu profil"
                  className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-muted transition-colors duration-150"
                >
                  <Avatar name={displayName} src={avatarSrc} size="sm" />
                  <span className="hidden md:block max-w-[140px] truncate text-sm font-semibold text-foreground">
                    {displayName}
                  </span>
                  <ChevronDown
                    size={14}
                    className={`text-muted-foreground transition-transform duration-150 ${profileOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 bg-white rounded-sm border border-border shadow-lg py-1 z-50 animate-in fade-in slide-in-from-top-2 duration-200"
                  >
                    <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border">
                      <Avatar name={displayName} src={avatarSrc} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{displayName}</p>
                        {user?.email && (
                          <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                        )}
                      </div>
                    </div>
                    <div className="p-1">
                      <button
                        role="menuitem"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xs text-sm font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors duration-150"
                      >
                        <LogOut className="h-4 w-4 flex-shrink-0" />
                        Logout
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Page content */}
          <main className="flex-1 overflow-y-auto p-4">
            <Outlet />
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}

