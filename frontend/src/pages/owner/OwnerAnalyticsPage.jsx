import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  IndianRupee,
  ShoppingBag,
  TrendingUp,
  Clock,
  CheckCircle2,
  Percent,
  CalendarRange,
  Store,
  Layers,
  Upload,
  Package,
} from 'lucide-react';
import { apiRequest, formatDurationMs, formatINR } from '../../lib/api';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMonthLabel(year, month) {
  const mIdx = Math.max(0, Math.min(11, (Number(month) || 1) - 1));
  return `${MONTH_NAMES[mIdx]} ${year}`;
}

export default function OwnerAnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [historicalStats, setHistoricalStats] = useState(null);
  const [selectedMonthKey, setSelectedMonthKey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest('/api/owner/analytics'),
      apiRequest('/api/owner/historical-sales/stats').catch(() => ({ stats: null })),
    ])
      .then(([analyticsRes, histRes]) => {
        setAnalytics(analyticsRes.analytics);
        setHistoricalStats(histRes?.stats || null);
      })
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

  const monthlySeries = [...(historicalStats?.monthlyBreakdown || [])].sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.month - b.month
  );
  const maxMonthRev = Math.max(1, ...monthlySeries.map((m) => m.revenue || 0));
  const maxHistCatRev = Math.max(1, ...(historicalStats?.categoryBreakdown || []).map((c) => c.revenue || 0));
  const maxHistProdRev = Math.max(1, ...(historicalStats?.topProducts || []).map((p) => p.revenue || 0));
  const activeMonth =
    monthlySeries.find((m) => `${m.year}-${m.month}` === selectedMonthKey) ||
    monthlySeries[monthlySeries.length - 1] ||
    null;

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

      {/* Historical Sales Data Trends & Profitability */}
      <section className="space-y-5 pt-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-pale-sage px-3 py-0.5 text-[11px] font-bold text-forest">
              <CalendarRange className="h-3.5 w-3.5" />
              Historical Sales Intelligence
            </div>
            <h2 className="mt-1.5 text-xl font-extrabold text-charcoal">
              Imported Historical Sales Trends
            </h2>
            <p className="text-xs text-muted-sage">
              Monthly revenue, gross profit, category performance, and store trends from imported CSV/Excel records
            </p>
          </div>

          {historicalStats?.totalRecords > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {historicalStats.earliestDate && historicalStats.latestDate && (
                <span className="rounded-full border border-beige-border bg-ivory px-3 py-1 font-semibold text-charcoal">
                  {new Date(historicalStats.earliestDate).toLocaleDateString('en-IN', {
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  –{' '}
                  {new Date(historicalStats.latestDate).toLocaleDateString('en-IN', {
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              )}
              {Object.entries(historicalStats.sourceBreakdown || {})
                .filter(([, count]) => count > 0)
                .map(([src, count]) => (
                  <span
                    key={src}
                    className="rounded-full border border-sage/30 bg-pale-sage/60 px-2.5 py-1 font-semibold uppercase text-forest"
                  >
                    {src}: {count}
                  </span>
                ))}
            </div>
          )}
        </div>

        {!historicalStats || historicalStats.totalRecords === 0 ? (
          <div className="rounded-2xl border border-dashed border-beige-border bg-ivory p-8 text-center">
            <BarChart3 className="mx-auto h-9 w-9 text-muted-sage/60" />
            <h3 className="mt-3 text-sm font-bold text-charcoal">No Historical Sales Data Imported Yet</h3>
            <p className="mt-1 max-w-md mx-auto text-xs text-muted-sage">
              Import your past CSV or Excel sales sheets in Business Settings to visualize monthly revenue trends, profit margins, and top historical products here.
            </p>
            <Link
              to="/owner/settings"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-emerald-hover"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Historical Sales
            </Link>
          </div>
        ) : (
          <>
            {/* Historical KPI Strip */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-sage">
                  <span>Historical Revenue</span>
                  <IndianRupee className="h-4 w-4 text-forest" />
                </div>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">
                  {formatINR(historicalStats.totalRevenue)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-sage">
                  Avg entry: {formatINR(historicalStats.avgOrderValue)} ({historicalStats.totalRecords} records)
                </p>
              </div>

              <div className="rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-sage">
                  <span>Historical Gross Profit</span>
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">
                  {formatINR(historicalStats.grossProfit)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-sage">
                  Total cost: {formatINR(historicalStats.totalCost)}
                </p>
              </div>

              <div className="rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-sage">
                  <span>Historical Profit Margin</span>
                  <Percent className="h-4 w-4 text-coral" />
                </div>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">
                  {Number(historicalStats.profitMargin || 0).toFixed(1)}%
                </p>
                <p className="mt-0.5 text-[11px] text-muted-sage">
                  {historicalStats.totalCost > 0
                    ? 'Calculated from revenue & purchase cost'
                    : 'No purchase cost supplied in dataset'}
                </p>
              </div>

              <div className="rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-sage">
                  <span>Historical Units Sold</span>
                  <Package className="h-4 w-4 text-sage" />
                </div>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">
                  {(historicalStats.totalQuantity || 0).toLocaleString('en-IN')}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-sage">
                  {historicalStats.uniqueProductsCount} products · {historicalStats.uniqueStoresCount} store(s)
                </p>
              </div>
            </div>

            {/* Monthly Historical Revenue & Profit Trend Chart */}
            {monthlySeries.length > 0 && (
              <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-base font-bold text-charcoal">
                      <TrendingUp className="h-4 w-4 text-forest" />
                      Monthly Historical Revenue &amp; Profit Trend
                    </h3>
                    <p className="text-xs text-muted-sage">
                      Click or hover any month column to inspect revenue, cost, profit, and unit volume
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-semibold text-muted-sage">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-forest" />
                      Revenue
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-coral" />
                      Gross Profit
                    </span>
                  </div>
                </div>

                {/* Vertical Column Chart */}
                <div className="overflow-x-auto pt-2">
                  <div className="min-w-[480px] grid grid-flow-col auto-cols-fr gap-3 items-end h-52 border-b border-beige-border px-2 pb-2">
                    {monthlySeries.map((m) => {
                      const key = `${m.year}-${m.month}`;
                      const revPct = Math.max(6, Math.round(((m.revenue || 0) / maxMonthRev) * 100));
                      const profitPct =
                        m.profit > 0
                          ? Math.max(4, Math.round((m.profit / maxMonthRev) * 100))
                          : 0;
                      const isSelected = activeMonth && `${activeMonth.year}-${activeMonth.month}` === key;

                      return (
                        <button
                          key={key}
                          type="button"
                          onMouseEnter={() => setSelectedMonthKey(key)}
                          onClick={() => setSelectedMonthKey(key)}
                          className={`group flex h-full flex-col justify-end items-center gap-1.5 rounded-xl px-1.5 py-1 transition cursor-pointer ${
                            isSelected ? 'bg-pale-sage/60' : 'hover:bg-pale-sage/30'
                          }`}
                        >
                          <span className="text-[10px] font-bold text-charcoal truncate max-w-full">
                            {formatINR(m.revenue)}
                          </span>
                          <div className="flex h-36 w-full max-w-[44px] items-end justify-center gap-1">
                            <div
                              className={`w-1/2 rounded-t-md transition-all ${
                                isSelected ? 'bg-emerald-hover' : 'bg-forest'
                              }`}
                              style={{ height: `${revPct}%` }}
                              title={`Revenue: ${formatINR(m.revenue)}`}
                            />
                            {historicalStats.totalCost > 0 && (
                              <div
                                className="w-1/2 rounded-t-md bg-coral transition-all"
                                style={{ height: `${profitPct}%` }}
                                title={`Profit: ${formatINR(m.profit)}`}
                              />
                            )}
                          </div>
                          <span className="text-[11px] font-semibold text-muted-sage whitespace-nowrap">
                            {formatMonthLabel(m.year, m.month)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Month Inspector Bar */}
                {activeMonth && (
                  <div className="grid gap-3 rounded-xl border border-beige-border bg-cream/70 p-3.5 text-xs sm:grid-cols-5">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-sage">Selected Month</p>
                      <p className="mt-0.5 font-extrabold text-forest">
                        {formatMonthLabel(activeMonth.year, activeMonth.month)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-sage">Revenue</p>
                      <p className="mt-0.5 font-bold text-charcoal">{formatINR(activeMonth.revenue)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-sage">Gross Profit</p>
                      <p className="mt-0.5 font-bold text-emerald-700">{formatINR(activeMonth.profit)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-sage">Profit Margin</p>
                      <p className="mt-0.5 font-bold text-charcoal">{activeMonth.profitMargin}%</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-sage">Volume</p>
                      <p className="mt-0.5 font-bold text-charcoal">
                        {activeMonth.quantity} units ({activeMonth.records} records)
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Historical Top Products, Category Breakdown & Store Breakdown */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-6 rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
                <h3 className="flex items-center gap-2 text-base font-bold text-charcoal">
                  <ShoppingBag className="h-4 w-4 text-forest" />
                  Top Products in Historical Sales
                </h3>
                {(historicalStats.topProducts || []).length === 0 ? (
                  <p className="mt-4 text-xs text-muted-sage">No historical product data available.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {historicalStats.topProducts.slice(0, 6).map((p) => {
                      const pct = Math.round(((p.revenue || 0) / maxHistProdRev) * 100);
                      return (
                        <div key={p.productId || p.productName} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-semibold text-charcoal truncate">
                              {p.productName}
                              {p.sku ? (
                                <span className="ml-1.5 font-mono text-[10px] text-muted-sage">
                                  ({p.sku})
                                </span>
                              ) : null}
                            </span>
                            <span className="font-bold text-charcoal whitespace-nowrap">
                              {formatINR(p.revenue)} · {p.quantity} units
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-pale-sage/60 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-forest"
                              style={{ width: `${Math.max(pct, p.revenue > 0 ? 4 : 0)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 space-y-6">
                <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
                  <h3 className="flex items-center gap-2 text-base font-bold text-charcoal">
                    <Layers className="h-4 w-4 text-sage" />
                    Historical Revenue by Category
                  </h3>
                  {(historicalStats.categoryBreakdown || []).length === 0 ? (
                    <p className="mt-4 text-xs text-muted-sage">No category breakdown available.</p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {historicalStats.categoryBreakdown.map((c, idx) => {
                        const pct = Math.round(((c.revenue || 0) / maxHistCatRev) * 100);
                        const barColors = ['bg-sage', 'bg-forest', 'bg-coral'];
                        return (
                          <div key={c.category} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-semibold text-charcoal">{c.category}</span>
                              <span className="font-bold text-charcoal">
                                {formatINR(c.revenue)} ({c.quantity} units · {c.records} records)
                              </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-pale-sage/60 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColors[idx % barColors.length]}`}
                                style={{ width: `${Math.max(pct, c.revenue > 0 ? 4 : 0)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {(historicalStats.storeBreakdown || []).length > 0 && (
                  <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-base font-bold text-charcoal">
                      <Store className="h-4 w-4 text-forest" />
                      Historical Performance by Store
                    </h3>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-beige-border text-[11px] font-semibold uppercase text-muted-sage">
                          <tr>
                            <th className="pb-2">Store</th>
                            <th className="pb-2 text-right">Records</th>
                            <th className="pb-2 text-right">Units</th>
                            <th className="pb-2 text-right">Margin</th>
                            <th className="pb-2 text-right">Revenue</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-beige-border">
                          {historicalStats.storeBreakdown.map((s) => (
                            <tr key={s.storeId || 'main'}>
                              <td className="py-2 font-semibold text-charcoal">{s.storeId || 'main'}</td>
                              <td className="py-2 text-right text-muted-sage">{s.records}</td>
                              <td className="py-2 text-right text-muted-sage">{s.quantity}</td>
                              <td className="py-2 text-right text-emerald-700 font-semibold">
                                {s.profitMargin}%
                              </td>
                              <td className="py-2 text-right font-bold text-forest">
                                {formatINR(s.revenue)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
