import React, { useEffect, useState } from 'react';
import { Outlet, NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  TrendingUp,
  Lightbulb,
  MessageSquareQuote,
  MessageSquareText,
  FileText,
  ShoppingBag,
  CheckSquare,
  Activity,
  BarChart3,
  Settings,
  LogOut,
  ExternalLink,
  Sparkles,
  Wifi,
  WifiOff,
  Bot,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../lib/socket';
import { getStoreInitials } from '../lib/visuals';

const NAV_ITEMS = [
  { to: '/owner/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/owner/inventory', label: 'Inventory', icon: Package },
  { to: '/owner/inventory-insights', label: 'AI Inventory Insights', icon: TrendingUp },
  { to: '/owner/advisor', label: 'AI Business Advisor', icon: Lightbulb },
  { to: '/owner/query-desk', label: 'Owner Query Desk', icon: MessageSquareQuote },
  { to: '/owner/enquiries', label: 'Enquiries', icon: MessageSquareText },
  { to: '/owner/quotations', label: 'Quotations', icon: FileText },
  { to: '/owner/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/owner/approvals', label: 'Approval Centre', icon: CheckSquare },
  { to: '/owner/ai-activity', label: 'AI Activity', icon: Activity },
  { to: '/owner/analytics', label: 'Business Analytics', icon: BarChart3 },
  { to: '/owner/settings', label: 'Business Settings', icon: Settings },
];

export default function OwnerLayout() {
  const { user, business, systemHealth, logout } = useAuth();
  const navigate = useNavigate();
  const [socketConnected, setSocketConnected] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!business?.businessId) return;
    const socket = getSocket();
    const join = () => {
      setSocketConnected(true);
      socket.emit('join_business', business.businessId);
    };
    const onDisconnect = () => setSocketConnected(false);

    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);

    return () => {
      socket.emit('leave_business', business.businessId);
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
    };
  }, [business?.businessId]);

  const handleLogout = () => {
    logout();
    navigate('/owner/login');
  };

  const isDemoAI = systemHealth?.ai?.isDemoMode;

  return (
    <div className="min-h-screen bg-cream flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-forest bg-forest-deep text-cream flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest border border-sage/40 text-coral">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <span className="text-base font-bold text-ivory">
                  Vyapaar<span className="text-coral">AI</span>
                </span>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-cream/70">
                  Owner Copilot
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-cream/80 hover:text-ivory"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Active Business Pill */}
          <div className="mx-4 mt-4 rounded-xl border border-sage/40 bg-forest/80 p-3">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-ivory"
                style={{ backgroundColor: business?.brandColor || '#52796F' }}
              >
                {getStoreInitials(business?.name || 'B')}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ivory">{business?.name}</p>
                <p className="truncate text-[11px] font-mono text-pale-sage">
                  {business?.businessId}
                </p>
              </div>
            </div>
            <Link
              to={`/store/${business?.businessId}`}
              className="mt-2.5 flex items-center justify-center gap-1 rounded-lg bg-ivory px-2.5 py-1.5 text-xs font-semibold text-forest border border-beige-border hover:bg-pale-sage"
            >
              View Customer Storefront
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>

          <nav className="mt-4 space-y-1 px-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-pale-sage text-forest-deep shadow-sm'
                        : 'text-cream/85 hover:bg-forest hover:text-ivory'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-white/10 p-4 space-y-3">
          <div className="text-xs text-cream/75">
            <p className="font-semibold text-ivory">{user?.name}</p>
            <p className="truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-sage/50 px-3 py-2 text-xs font-semibold text-cream hover:bg-forest hover:text-ivory cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-beige-border bg-ivory/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-beige-border p-1.5 text-charcoal lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-muted-sage hidden sm:inline">
              Isolated Tenant Workspace · <span className="text-forest">{business?.name}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                isDemoAI
                  ? 'bg-pale-sage text-forest border border-sage/30'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              {isDemoAI ? 'Demo AI Mode' : 'Live Gemini AI'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                socketConnected
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-cream text-muted-sage border border-beige-border'
              }`}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? 'Live' : 'Offline'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
