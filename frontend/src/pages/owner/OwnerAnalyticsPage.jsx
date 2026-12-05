import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  IndianRupee,
  ShoppingBag,
  TrendingUp,
  Clock,
  CheckCircle2,
  Percent,
} from 'lucide-react';
import { apiRequest, formatDurationMs, formatINR } from '../../lib/api';

export default function OwnerAnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/owner/analytics')
      .then((res) => setAnalytics(res.analytics))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-pale-sage" />;
  }

  if (error || !analytics) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error || 'Unable to load business analytics.'}
      </div>
    );
  }

  const k = analytics.kpis || {};
  const maxWeekRev = Math.max(1, ...(analytics.weeklySalesTrends || []).map((w) => w.revenue || 0));
  const maxCatRev = Math.max(1, ...(analytics.categoryBreakdown || []).map((c) => c.revenue || 0));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-charcoal">Business Analytics</h1>
        <p className="text-sm text-muted-sage">
          Verified revenue, conversion funnel, category performance, and AI automation ROI from MongoDB
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-sage">
            <span>Total Revenue</span>
            <IndianRupee className="h-4 w-4 text-forest" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-charcoal">{formatINR(k.totalRevenue)}</p>
          <p className="mt-0.5 text-[11px] text-muted-sage">Avg order: {formatINR(k.avgOrderValue)}</p>
        </div>

        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-sage">
            <span>Enquiry → Order Conversion</span>
            <Percent className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-charcoal">{k.enquiryToOrderRate}%</p>
          <p className="mt-0.5 text-[11px] text-muted-sage">
            {k.totalOrders} orders from {k.totalEnquiries} enquiries
          </p>
        </div>

        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-sage">
            <span>Quote Acceptance Rate</span>
            <CheckCircle2 className="h-4 w-4 text-coral" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-charcoal">{k.quoteAcceptanceRate}%</p>
          <p className="mt-0.5 text-[11px] text-muted-sage">{k.totalQuotations} total quotations</p>
        </div>

        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-sage">
            <span>Operations Time Saved</span>
            <Clock className="h-4 w-4 text-sage" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-charcoal">
            {formatDurationMs(k.totalTimeSavedMs)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-sage">
            Stock value: {formatINR(k.totalInventoryValue)}
          </p>
        </div>
      </div>

      {/* Weekly Revenue & Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
            <TrendingUp className="h-4 w-4 text-forest" />
            Weekly Revenue Trend
          </h2>
          <div className="mt-5 space-y-3">
            {(analytics.weeklySalesTrends || []).map((w) => {
              const pct = Math.round(((w.revenue || 0) / maxWeekRev) * 100);
              return (
                <div key={w.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-charcoal">{w.label}</span>
                    <span className="font-bold text-charcoal">
                      {formatINR(w.revenue)} ({w.orders} orders)
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-pale-sage/60 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-forest"
                      style={{ width: `${Math.max(pct, w.revenue > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
            <BarChart3 className="h-4 w-4 text-sage" />
            Revenue by Product Category
          </h2>
          {(analytics.categoryBreakdown || []).length === 0 ? (
            <p className="mt-4 text-xs text-muted-sage">No category revenue recorded yet.</p>
          ) : (
            <div className="mt-5 space-y-3">
              {analytics.categoryBreakdown.map((c, idx) => {
                const pct = Math.round(((c.revenue || 0) / maxCatRev) * 100);
                const barColors = ['bg-sage', 'bg-forest', 'bg-coral'];
                const barCls = barColors[idx % barColors.length];
                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-charcoal">{c.category}</span>
                      <span className="font-bold text-charcoal">
                        {formatINR(c.revenue)} ({c.units} units)
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-pale-sage/60 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barCls}`}
                        style={{ width: `${Math.max(pct, c.revenue > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quotation Funnel & Top Products */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-charcoal">Quotation &amp; Workflow Funnel</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="text-amber-700 font-semibold">Pending Owner Approval</p>
              <p className="mt-1 text-xl font-extrabold text-amber-900">
                {analytics.quotationFunnel.pendingApproval}
              </p>
            </div>
            <div className="rounded-xl bg-pale-sage/70 p-3">
              <p className="text-forest font-semibold">Awaiting Customer</p>
              <p className="mt-1 text-xl font-extrabold text-forest-deep">
                {analytics.quotationFunnel.approvedAwaitingCustomer}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-emerald-700 font-semibold">Accepted &amp; Ordered</p>
              <p className="mt-1 text-xl font-extrabold text-emerald-900">
                {analytics.quotationFunnel.accepted}
              </p>
            </div>
            <div className="rounded-xl bg-cream p-3 border border-beige-border">
              <p className="text-muted-sage font-semibold">Rejected / Declined</p>
              <p className="mt-1 text-xl font-extrabold text-charcoal">
                {analytics.quotationFunnel.rejectedOrDeclined}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
            <ShoppingBag className="h-4 w-4 text-emerald-600" />
            Top Products by All-Time Revenue
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-beige-border text-[11px] font-semibold uppercase text-muted-sage">
                <tr>
                  <th className="pb-2">Product</th>
                  <th className="pb-2 text-right">Units Sold</th>
                  <th className="pb-2 text-right">Stock Left</th>
                  <th className="pb-2 text-right">Total Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-border">
                {(analytics.topProductsByRevenue || []).map((p) => (
                  <tr key={p.productId}>
                    <td className="py-2.5 font-semibold text-charcoal">{p.name}</td>
                    <td className="py-2.5 text-right">{p.unitsSoldAllTime}</td>
                    <td className="py-2.5 text-right">{p.currentStock}</td>
                    <td className="py-2.5 text-right font-bold text-forest">
                      {formatINR(p.revenueAllTime)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
