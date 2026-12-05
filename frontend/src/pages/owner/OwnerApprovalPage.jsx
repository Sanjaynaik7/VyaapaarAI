import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Bell,
  SlidersHorizontal,
  ExternalLink,
} from 'lucide-react';
import { apiRequest, formatINR } from '../../lib/api';
import { getSocket } from '../../lib/socket';

export default function OwnerApprovalPage() {
  const [approvals, setApprovals] = useState({
    pendingQuotations: [],
    shortageWorkflows: [],
    failedWorkflows: [],
    failedNotifications: [],
    catalogProducts: [],
  });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editingQuoteId, setEditingQuoteId] = useState(null);
  const [quoteEdits, setQuoteEdits] = useState({
    discountType: 'none',
    discountValue: 0,
    ownerNotes: '',
    itemsOverride: [],
  });
  const [shortageSelection, setShortageSelection] = useState({});

  const loadApprovals = async () => {
    try {
      const res = await apiRequest('/api/owner/approvals');
      setApprovals(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApprovals();
    const socket = getSocket();
    const refresh = () => loadApprovals();
    socket.on('workflow_update', refresh);
    socket.on('ai_activity', refresh);
    return () => {
      socket.off('workflow_update', refresh);
      socket.off('ai_activity', refresh);
    };
  }, []);

  const handleQuoteDecision = async (qId, decision, extra = {}) => {
    setError('');
    setMessage('');
    try {
      const res = await apiRequest(`/api/owner/quotations/${qId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, ...extra }),
      });
      setEditingQuoteId(null);
      setMessage(
        decision === 'reject'
          ? `Quotation ${res.quotation.quotationNumber} rejected.`
          : `Quotation ${res.quotation.quotationNumber} approved! Customer can now accept via their secure quotation link.`
      );
      await loadApprovals();
    } catch (err) {
      setError(err.message);
    }
  };

  const startModifyQuote = (q) => {
    setEditingQuoteId(q._id);
    setQuoteEdits({
      discountType: q.discountType || 'none',
      discountValue: q.discountValue || 0,
      ownerNotes: q.ownerNotes || '',
      itemsOverride: q.items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
    });
  };

  const handleResolveShortage = async (wf, mode) => {
    setError('');
    setMessage('');
    try {
      const sel = shortageSelection[wf._id] || {};
      const payload =
        mode === 'adjust_items'
          ? {
              resolutionType: 'adjust_items',
              adjustedItems: [
                {
                  productId: sel.productId || approvals.catalogProducts.find((p) => p.stock > 0)?._id,
                  quantity: Number(sel.quantity) || 1,
                },
              ],
            }
          : { resolutionType: 'restock_and_retry' };

      const res = await apiRequest(`/api/owner/workflows/${wf._id}/resolve-shortage`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMessage(
        `Shortage resolved! Generated quotation ${res.quotation.quotationNumber} for review below.`
      );
      await loadApprovals();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRetryWorkflow = async (wfId) => {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/owner/workflows/${wfId}/retry`, { method: 'POST' });
      setMessage('Workflow retried safely from preserved state.');
      await loadApprovals();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRetryNotification = async (notifId) => {
    setError('');
    setMessage('');
    try {
      const res = await apiRequest(`/api/owner/notifications/${notifId}/retry`, { method: 'POST' });
      setMessage(
        res.success
          ? 'Notification retried and delivered without recreating the order!'
          : `Retry failed: ${res.error}`
      );
      await loadApprovals();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-pale-sage" />;
  }

  const totalPending =
    approvals.pendingQuotations.length +
    approvals.shortageWorkflows.length +
    approvals.failedWorkflows.length +
    approvals.failedNotifications.length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-charcoal">Approval Centre</h1>
        <p className="text-sm text-muted-sage">
          Human-in-the-loop control: approve/modify/reject quotations, resolve stock shortages, and retry interrupted actions
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {totalPending === 0 && (
        <div className="rounded-2xl border border-beige-border bg-ivory p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <h3 className="mt-3 text-base font-bold text-charcoal">All Caught Up!</h3>
          <p className="mt-1 text-sm text-muted-sage">
            No pending quotations, shortages, or failed actions require owner approval right now.
          </p>
        </div>
      )}

      {/* 1. Pending Quotations */}
      {approvals.pendingQuotations.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-charcoal">
            Pending Quotation Approvals ({approvals.pendingQuotations.length})
          </h2>
          {approvals.pendingQuotations.map((q) => {
            const isEditing = editingQuoteId === q._id;
            return (
              <div key={q._id} className="rounded-2xl border border-amber-200 bg-ivory p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-extrabold text-charcoal">
                        {q.quotationNumber}
                      </span>
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                        Awaiting Owner Approval
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-sage">
                      Customer: <strong className="text-charcoal">{q.customerName}</strong> · Delivery:{' '}
                      {q.deliveryDetails}
                    </p>
                    {q.enquiryId?.rawMessage && (
                      <p className="mt-1.5 text-xs italic text-muted-sage">
                        Enquiry: "{q.enquiryId.rawMessage}"
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-extrabold text-forest">{formatINR(q.totalAmount)}</p>
                    <Link
                      to={`/quote/${q.accessToken}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-forest hover:underline mt-1"
                    >
                      Preview Customer Link
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>

                {/* Items */}
                <div className="rounded-xl bg-cream/70 border border-beige-border p-3.5 text-sm space-y-1.5">
                  {q.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between text-charcoal">
                      <span>
                        {it.quantity} × {it.productName} @ {formatINR(it.unitPrice)} (Stock at quote:{' '}
                        {it.availableStockAtQuote})
                      </span>
                      <span className="font-semibold">{formatINR(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>

                {isEditing ? (
                  <div className="rounded-xl border border-sage/35 bg-pale-sage/40 p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase text-forest">
                      Modify Items & Apply Owner Discount
                    </h4>
                    {quoteEdits.itemsOverride.map((item, idx) => (
                      <div key={item.productId} className="grid grid-cols-3 gap-2 items-center text-xs">
                        <span className="font-semibold text-charcoal">{item.productName}</span>
                        <div>
                          <label className="text-[11px] text-muted-sage">Qty</label>
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => {
                              const next = [...quoteEdits.itemsOverride];
                              next[idx].quantity = Number(e.target.value);
                              setQuoteEdits({ ...quoteEdits, itemsOverride: next });
                            }}
                            className="w-full rounded-lg border border-beige-border bg-ivory px-2.5 py-1.5 text-charcoal focus:border-forest focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-muted-sage">Unit Price (₹)</label>
                          <input
                            type="number"
                            min="0"
                            value={item.unitPrice}
                            onChange={(e) => {
                              const next = [...quoteEdits.itemsOverride];
                              next[idx].unitPrice = Number(e.target.value);
                              setQuoteEdits({ ...quoteEdits, itemsOverride: next });
                            }}
                            className="w-full rounded-lg border border-beige-border bg-ivory px-2.5 py-1.5 text-charcoal focus:border-forest focus:outline-none"
                          />
                        </div>
                      </div>
                    ))}
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="font-semibold text-charcoal">Discount Type</label>
                        <select
                          value={quoteEdits.discountType}
                          onChange={(e) => setQuoteEdits({ ...quoteEdits, discountType: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-beige-border bg-ivory px-2.5 py-1.5 text-charcoal focus:border-forest focus:outline-none"
                        >
                          <option value="none">No Discount</option>
                          <option value="flat">Flat ₹ Discount</option>
                          <option value="percent">Percentage (%)</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-semibold text-charcoal">Discount Value</label>
                        <input
                          type="number"
                          min="0"
                          value={quoteEdits.discountValue}
                          onChange={(e) => setQuoteEdits({ ...quoteEdits, discountValue: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-beige-border bg-ivory px-2.5 py-1.5 text-charcoal focus:border-forest focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-charcoal">Owner Note to Customer</label>
                      <input
                        type="text"
                        value={quoteEdits.ownerNotes}
                        onChange={(e) => setQuoteEdits({ ...quoteEdits, ownerNotes: e.target.value })}
                        placeholder="e.g. Applied special 10% loyalty discount!"
                        className="mt-1 w-full rounded-lg border border-beige-border bg-ivory px-2.5 py-1.5 text-xs text-charcoal focus:border-forest focus:outline-none"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuoteDecision(q._id, 'modify', quoteEdits)}
                        className="rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-emerald-hover cursor-pointer"
                      >
                        Save Changes & Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingQuoteId(null)}
                        className="rounded-xl border border-beige-border bg-ivory px-4 py-2 text-xs font-semibold text-charcoal hover:bg-pale-sage/40 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleQuoteDecision(q._id, 'approve')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve Quotation
                    </button>
                    <button
                      type="button"
                      onClick={() => startModifyQuote(q)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sage/35 bg-pale-sage/70 px-4 py-2 text-xs font-semibold text-forest hover:bg-pale-sage cursor-pointer"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      Modify / Add Discount
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleQuoteDecision(q._id, 'reject', {
                          rejectionReason: 'Unable to fulfill requested terms at this time.',
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 2. Stock Shortages */}
      {approvals.shortageWorkflows.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-charcoal">
            Stock Shortages Requiring Owner Resolution ({approvals.shortageWorkflows.length})
          </h2>
          {approvals.shortageWorkflows.map((wf) => {
            const shortages = wf.stateSnapshot?.inventoryResult?.shortages || [];
            const alternatives = wf.stateSnapshot?.inventoryResult?.alternatives || [];
            const sel = shortageSelection[wf._id] || {
              productId: alternatives[0]?.productId || approvals.catalogProducts[0]?._id || '',
              quantity: 1,
            };

            return (
              <div key={wf._id} className="rounded-2xl border border-rose-200 bg-ivory p-6 shadow-sm space-y-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-base font-bold text-charcoal">
                      Enquiry from {wf.enquiryId?.customerName}
                    </h3>
                    <p className="text-xs text-muted-sage mt-0.5">"{wf.enquiryId?.rawMessage}"</p>
                    <div className="mt-2 space-y-1">
                      {shortages.map((s, idx) => (
                        <p key={idx} className="text-xs font-semibold text-rose-700">
                          • {s.message}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>

                {alternatives.length > 0 && (
                  <div className="rounded-xl bg-cream/70 border border-beige-border p-3 text-xs">
                    <p className="font-semibold text-charcoal">AI Suggested In-Stock Alternatives:</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {alternatives.map((alt) => (
                        <button
                          key={alt.productId}
                          type="button"
                          onClick={() =>
                            setShortageSelection({
                              ...shortageSelection,
                              [wf._id]: { productId: alt.productId, quantity: Math.min(5, alt.stock) },
                            })
                          }
                          className="rounded-lg border border-sage/35 bg-ivory px-2.5 py-1 font-medium text-forest hover:bg-pale-sage/50 cursor-pointer"
                        >
                          {alt.name} ({formatINR(alt.price)}, {alt.stock} in stock)
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-end gap-3 border-t border-beige-border pt-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-sage">
                      Substitute / Adjust Product
                    </label>
                    <select
                      value={sel.productId}
                      onChange={(e) =>
                        setShortageSelection({
                          ...shortageSelection,
                          [wf._id]: { ...sel, productId: e.target.value },
                        })
                      }
                      className="mt-1 rounded-xl border border-beige-border bg-ivory px-3 py-1.5 text-xs text-charcoal focus:border-forest focus:outline-none"
                    >
                      {approvals.catalogProducts.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} (Stock: {p.stock}, {formatINR(p.price)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-sage">Qty</label>
                    <input
                      type="number"
                      min="1"
                      value={sel.quantity}
                      onChange={(e) =>
                        setShortageSelection({
                          ...shortageSelection,
                          [wf._id]: { ...sel, quantity: e.target.value },
                        })
                      }
                      className="mt-1 w-20 rounded-xl border border-beige-border bg-ivory px-2.5 py-1.5 text-xs text-charcoal focus:border-forest focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleResolveShortage(wf, 'adjust_items')}
                    className="rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-emerald-hover cursor-pointer"
                  >
                    Generate Adjusted Quotation
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveShortage(wf, 'restock_and_retry')}
                    className="rounded-xl border border-beige-border bg-ivory px-4 py-2 text-xs font-semibold text-charcoal hover:bg-pale-sage/40 cursor-pointer"
                  >
                    I Restocked — Re-check Inventory
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* 3. Failed Workflows & Notifications */}
      {(approvals.failedWorkflows.length > 0 || approvals.failedNotifications.length > 0) && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-charcoal">Errors & Safe Recovery Queue</h2>
          {approvals.failedWorkflows.map((wf) => (
            <div
              key={wf._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-ivory p-5"
            >
              <div>
                <p className="text-sm font-bold text-rose-800">
                  Interrupted Workflow · {wf.enquiryId?.customerName}
                </p>
                <p className="text-xs text-muted-sage mt-0.5">{wf.errorDetails}</p>
              </div>
              <button
                type="button"
                onClick={() => handleRetryWorkflow(wf._id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-emerald-hover cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Preserved Workflow
              </button>
            </div>
          ))}

          {approvals.failedNotifications.map((n) => (
            <div
              key={n._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-ivory p-5"
            >
              <div className="flex items-start gap-2.5">
                <Bell className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-charcoal">{n.subject}</p>
                  <p className="text-xs text-rose-600 mt-0.5">{n.lastError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleRetryNotification(n._id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Notification Only
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
