import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  AlertTriangle,
  Package,
  IndianRupee,
  RefreshCw,
  Bot,
  CheckCircle2,
  XCircle,
  Clock,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest, formatINR } from '../../lib/api';

export default function OwnerInventoryInsightsPage() {
  const [insights, setInsights] = useState(null);
  const [aiExplanation, setAiExplanation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [explaining, setExplaining] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadInsights = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/owner/inventory-insights');
      setInsights(res.insights);
      setAiExplanation(res.aiExplanation);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInsights();
  }, []);

  const handleRegenerateExplanation = async () => {
    setExplaining(true);
    try {
      const res = await apiRequest('/api/owner/inventory-insights/explain', { method: 'POST' });
      setAiExplanation(res.aiExplanation);
    } catch (err) {
      setError(err.message);
    } finally {
      setExplaining(false);
    }
  };

  const handleReviewReorder = async (item, status) => {
    setFeedback('');
    setError('');
    try {
      await apiRequest('/api/owner/inventory-insights/reorder-review', {
        method: 'POST',
        body: JSON.stringify({
          productId: item.productId,
          status,
          suggestedQty: item.suggestedReorderQty,
        }),
      });
      setFeedback(
        `Marked "${item.name}" reorder suggestion as "${status.replace(/_/g, ' ')}". Stock was NOT modified automatically.`
      );
      await loadInsights();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading && !insights) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  }

  const s = insights?.summary || {};
  const maxTrendRev = Math.max(1, ...(insights?.salesTrends || []).map((t) => t.revenue || 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">AI Inventory Insights</h1>
          <p className="text-sm text-slate-500">
            {insights?.forecastingMethod} · Human-approved restock intelligence
          </p>
        </div>
        <button
          type="button"
          onClick={loadInsights}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Forecast
        </button>
      </div>

      {/* Human-in-the-loop Safety Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900">
        <ShieldAlert className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <strong>Owner Review Required:</strong> {insights?.dataCoverageNote} VyapaarAI never places purchase orders or alters inventory quantities automatically.
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Stock KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Inventory Value</span>
            <IndianRupee className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatINR(s.totalInventoryValue ?? 0)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {s.totalUnitsOnHand ?? 0} units across {s.totalSKUs ?? 0} SKUs
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">30-Day Sales</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatINR(s.revenue30d ?? 0)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {s.unitsSold30d ?? 0} units sold · {s.totalOrdersAnalyzed ?? 0} orders
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Low-Stock / Risk Alerts</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{s.lowStockCount ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {s.outOfStockCount ?? 0} out of stock
          </p>
        </div>

        <div className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Excess-Stock Alerts</span>
            <Layers className="h-4 w-4 text-violet-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-violet-700">{s.excessStockCount ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {s.fastMovingCount ?? 0} fast · {s.slowMovingCount ?? 0} slow movers
          </p>
        </div>
      </div>

      {/* Gemini Plain-Language Explanation */}
      {aiExplanation && (
        <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg gradient-brand text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">AI Inventory Summary</h2>
                <p className="text-[11px] text-slate-500">{aiExplanation.model}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  aiExplanation.isDemoMode
                    ? 'bg-violet-50 text-violet-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {aiExplanation.isDemoMode ? 'Demo Mode Summary' : 'Live Gemini Explanation'}
              </span>
              <button
                type="button"
                disabled={explaining}
                onClick={handleRegenerateExplanation}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {explaining ? 'Analyzing...' : 'Re-explain'}
              </button>
            </div>
          </div>
          <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {aiExplanation.explanation}
          </div>
        </div>
      )}

      {/* 4-Week Sales Trends & Fast/Slow Movers */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">4-Week Sales Trends (MongoDB Orders)</h2>
          <p className="text-xs text-slate-500">Used as the baseline for Moving Average forecasting</p>

          <div className="mt-5 space-y-3">
            {(insights?.salesTrends || []).map((wk) => {
              const pct = Math.round(((wk.revenue || 0) / maxTrendRev) * 100);
              return (
                <div key={wk.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      {wk.label}{' '}
                      <span className="font-normal text-slate-400">
                        ({wk.startDate} to {wk.endDate})
                      </span>
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatINR(wk.revenue)} · {wk.units} units ({wk.orders} orders)
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
                      style={{ width: `${Math.max(pct, wk.revenue > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-emerald-800">Fast-Moving Products</h3>
            <p className="text-[11px] text-slate-500">Highest 30-day unit velocity</p>
            <div className="mt-3 space-y-2.5">
              {(insights?.fastMovingProducts || []).length === 0 ? (
                <p className="text-xs text-slate-400">No fast-moving items recorded in 30d yet.</p>
              ) : (
                insights.fastMovingProducts.slice(0, 5).map((p) => (
                  <div key={p.productId} className="flex items-center justify-between rounded-xl bg-emerald-50/60 px-3 py-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-[11px] text-slate-500">Stock: {p.currentStock}</p>
                    </div>
                    <span className="font-bold text-emerald-700">{p.unitsSold30d} sold</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-800">Slow-Moving &amp; Excess Watch</h3>
            <p className="text-[11px] text-slate-500">Low 30-day movement</p>
            <div className="mt-3 space-y-2.5">
              {(insights?.slowMovingProducts || []).slice(0, 5).map((p) => (
                <div key={p.productId} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="text-[11px] text-slate-500">
                      Stock: {p.currentStock} {p.isExcessStock ? '· Excess!' : ''}
                    </p>
                  </div>
                  <span className="font-semibold text-slate-600">{p.unitsSold30d} sold</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Suggested Reorder Quantities (Owner Review Table) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Suggested Reorder Quantities (Owner Review Queue)
            </h2>
            <p className="text-xs text-slate-500">
              Computed from 21-day target stock cover minus current stock using 4-week Moving Average
            </p>
          </div>
        </div>

        {(insights?.reorderSuggestions || []).length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500 mb-2" />
            All products currently have adequate stock cover.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-400">
                <tr>
                  <th className="pb-2">Product</th>
                  <th className="pb-2 text-right">Current Stock</th>
                  <th className="pb-2 text-right">4-Wk Avg/Wk</th>
                  <th className="pb-2 text-right">Est. Days Left</th>
                  <th className="pb-2 text-right">Suggested Reorder</th>
                  <th className="pb-2">Owner Review Status</th>
                  <th className="pb-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {insights.reorderSuggestions.map((item) => (
                  <tr key={item.productId} className="hover:bg-slate-50/70">
                    <td className="py-3">
                      <p className="font-bold text-slate-900">{item.name}</p>
                      <p className="text-[11px] text-slate-500">{item.category}</p>
                    </td>
                    <td className="py-3 text-right font-bold text-rose-700">
                      {item.currentStock} {item.unit}
                    </td>
                    <td className="py-3 text-right text-slate-700">{item.movingAvgWeekly}</td>
                    <td className="py-3 text-right text-slate-700">
                      {item.estimatedDaysOfStockLeft !== null ? `${item.estimatedDaysOfStockLeft}d` : '—'}
                    </td>
                    <td className="py-3 text-right font-extrabold text-indigo-600">
                      +{item.suggestedReorderQty} {item.unit}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          item.reviewStatus === 'approved_for_manual_po'
                            ? 'bg-emerald-50 text-emerald-700'
                            : item.reviewStatus === 'dismissed'
                              ? 'bg-slate-100 text-slate-500'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {item.reviewStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReviewReorder(item, 'approved_for_manual_po')}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          Approve PO
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewReorder(item, 'dismissed')}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Full Demand Forecast Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">Per-Product Demand Forecast (Moving Average)</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-400">
              <tr>
                <th className="pb-2">Product</th>
                <th className="pb-2">Velocity</th>
                <th className="pb-2 text-right">Stock</th>
                <th className="pb-2 text-right">30d Sold</th>
                <th className="pb-2 text-right">7d Forecast</th>
                <th className="pb-2 text-right">14d Forecast</th>
                <th className="pb-2 text-right">30d Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(insights?.products || []).map((p) => (
                <tr key={p.productId}>
                  <td className="py-2.5 font-semibold text-slate-900">{p.name}</td>
                  <td className="py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        p.velocityTag === 'fast_moving'
                          ? 'bg-emerald-50 text-emerald-700'
                          : p.velocityTag === 'steady'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {p.velocityTag.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">{p.currentStock}</td>
                  <td className="py-2.5 text-right">{p.unitsSold30d}</td>
                  <td className="py-2.5 text-right">{p.projected7DayDemand}</td>
                  <td className="py-2.5 text-right">{p.projected14DayDemand}</td>
                  <td className="py-2.5 text-right font-semibold">{formatINR(p.revenue30d)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
