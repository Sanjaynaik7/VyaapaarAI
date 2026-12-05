import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquareText,
  FileText,
  ShoppingBag,
  IndianRupee,
  AlertTriangle,
  Clock,
  Zap,
  ArrowRight,
  Activity,
  TrendingUp,
  Lightbulb,
  MessageSquareQuote,
} from 'lucide-react';
import { apiRequest, formatINR, formatDurationMs } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { useAuth } from '../../context/AuthContext';

export default function OwnerDashboardPage() {
  const { business } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      const res = await apiRequest('/api/owner/dashboard');
      setData(res);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    const socket = getSocket();
    const refresh = () => loadDashboard();
    socket.on('ai_activity', refresh);
    socket.on('workflow_update', refresh);
    socket.on('order_updated', refresh);
    return () => {
      socket.off('ai_activity', refresh);
      socket.off('workflow_update', refresh);
      socket.off('order_updated', refresh);
    };
  }, [business?.businessId]);

  if (loading && !data) {
    return <div className="h-64 animate-pulse rounded-2xl bg-pale-sage" />;
  }

  const m = data?.metrics || {};
  const kpis = [
    {
      label: 'Total Enquiries',
      value: m.totalEnquiries ?? 0,
      icon: MessageSquareText,
      color: 'bg-pale-sage text-forest',
    },
    {
      label: 'Pending Quotations',
      value: m.pendingQuotations ?? 0,
      icon: FileText,
      color: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Confirmed Orders',
      value: m.confirmedOrders ?? 0,
      icon: ShoppingBag,
      color: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Total Revenue',
      value: formatINR(m.totalRevenue ?? 0),
      icon: IndianRupee,
      color: 'bg-pale-sage text-forest',
    },
    {
      label: 'Low-Stock Products',
      value: m.lowStockCount ?? 0,
      icon: AlertTriangle,
      color: m.lowStockCount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-cream text-muted-sage',
    },
    {
      label: 'Avg AI Completion Time',
      value: formatDurationMs(m.avgWorkflowCompletionMs ?? 0),
      icon: Zap,
      color: 'bg-coral/15 text-charcoal',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-charcoal">Business Dashboard</h1>
          <p className="text-sm text-muted-sage">
            Real-time operations overview for {data?.business?.name}
          </p>
        </div>

        {(m.pendingApprovalsCount > 0 || m.shortagePendingCount > 0) && (
          <Link
            to="/owner/approvals"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-amber-600"
          >
            <AlertTriangle className="h-4 w-4" />
            {m.pendingApprovalsCount + m.shortagePendingCount} Item(s) Need Your Approval
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {/* Time Saved Highlight Banner */}
      <div className="rounded-2xl gradient-brand p-6 text-ivory shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-coral/30 px-3 py-1 text-xs font-semibold text-cream">
              <Clock className="h-3.5 w-3.5 text-coral" />
              Measurable Operations Impact
            </div>
            <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl text-ivory">
              {formatDurationMs(m.totalTimeSavedMs ?? 0)} Estimated Time Saved
            </h2>
            <p className="mt-1 text-xs text-cream/80 sm:text-sm">
              Across {m.completedWorkflowsCount ?? 0} completed workflow(s) vs manual benchmark (
              {data?.business?.manualBenchmarkMinutes || 25} mins/order)
            </p>
          </div>
          <Link
            to="/owner/ai-activity"
            className="inline-flex items-center gap-2 self-start rounded-xl bg-ivory px-4 py-2.5 text-xs font-bold text-forest shadow-sm hover:bg-pale-sage"
          >
            <Activity className="h-4 w-4" />
            Open AI Activity Centre
          </Link>
        </div>
      </div>

      {/* Quick AI Copilot Shortcuts */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          to="/owner/query-desk"
          className="group rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm transition hover:border-sage hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pale-sage text-forest">
              <MessageSquareQuote className="h-5 w-5" />
            </span>
            <ArrowRight className="h-4 w-4 text-muted-sage group-hover:text-forest" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-charcoal">Owner Query Desk (RAG)</h3>
          <p className="mt-1 text-xs text-muted-sage">
            Ask natural-language questions backed by MongoDB &amp; Atlas Vector Search.
          </p>
        </Link>

        <Link
          to="/owner/inventory-insights"
          className="group rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm transition hover:border-sage hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pale-sage text-sage">
              <TrendingUp className="h-5 w-5" />
            </span>
            <ArrowRight className="h-4 w-4 text-muted-sage group-hover:text-forest" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-charcoal">AI Inventory Insights</h3>
          <p className="mt-1 text-xs text-muted-sage">
            Moving average demand forecasts, fast/slow movers &amp; reorder review.
          </p>
        </Link>

        <Link
          to="/owner/advisor"
          className="group rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm transition hover:border-sage hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-coral/15 text-charcoal">
              <Lightbulb className="h-5 w-5 text-forest" />
            </span>
            <ArrowRight className="h-4 w-4 text-muted-sage group-hover:text-forest" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-charcoal">AI Business Advisor</h3>
          <p className="mt-1 text-xs text-muted-sage">
            Experience-tailored strategy adapted to your store stage &amp; goals.
          </p>
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="flex items-center justify-between rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm"
            >
              <div>
                <p className="text-xs font-semibold text-muted-sage">{kpi.label}</p>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">{kpi.value}</p>
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${kpi.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Low Stock Alert */}
        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-charcoal">Low-Stock Products</h2>
            <Link to="/owner/inventory" className="text-xs font-semibold text-forest hover:underline">
              Manage Inventory
            </Link>
          </div>
          {data?.lowStockProducts?.length === 0 ? (
            <p className="mt-4 text-sm text-muted-sage">All products are well stocked.</p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data?.lowStockProducts?.map((p) => (
                <div
                  key={p._id}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-charcoal">{p.name}</p>
                    <p className="text-xs text-muted-sage">
                      Threshold: {p.lowStockThreshold} {p.unit}
                    </p>
                  </div>
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                    {p.stock} left
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent AI Activities */}
        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-charcoal">Recent AI Activities</h2>
            <Link to="/owner/ai-activity" className="text-xs font-semibold text-forest hover:underline">
              View Live Feed
            </Link>
          </div>
          <div className="mt-4 space-y-2.5 max-h-72 overflow-y-auto">
            {(data?.recentActivities || []).map((act) => (
              <div key={act._id} className="rounded-xl border border-beige-border bg-cream/60 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-forest">{act.agentName}</span>
                  <span className="text-[11px] text-muted-sage">
                    {new Date(act.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="mt-0.5 font-semibold text-charcoal">{act.title}</p>
                {act.description && <p className="mt-0.5 text-muted-sage">{act.description}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
