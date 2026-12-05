import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  PackageCheck,
  AlertTriangle,
  ArrowRight,
  Store,
} from 'lucide-react';
import CustomerNavbar from '../../components/CustomerNavbar';
import { apiRequest, formatINR } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { STATUS_BADGE_STYLES } from '../../lib/visuals';

export default function QuotationViewPage() {
  const { accessToken } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState('');

  const loadQuotation = async () => {
    try {
      const res = await apiRequest(`/api/public/quotations/${accessToken}`, { skipAuth: true });
      setData(res);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuotation();
    const socket = getSocket();
    socket.emit('join_tracking', accessToken);
    socket.on('quotation_updated', loadQuotation);
    return () => {
      socket.off('quotation_updated', loadQuotation);
    };
  }, [accessToken]);

  const handleDecision = async (decision) => {
    setActionLoading(true);
    setError('');
    setActionMessage('');
    try {
      const res = await apiRequest(`/api/public/quotations/${accessToken}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
        skipAuth: true,
      });
      if (decision === 'accept' && res.order) {
        setActionMessage(`Order ${res.order.orderNumber} confirmed! Inventory has been updated.`);
      } else if (decision === 'decline') {
        setActionMessage('You have declined this quotation. No order was created.');
      }
      await loadQuotation();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-cream">
        <CustomerNavbar />
        <div className="mx-auto max-w-3xl px-4 py-12">
          <div className="h-64 animate-pulse rounded-2xl bg-pale-sage" />
        </div>
      </div>
    );
  }

  if (!data?.quotation) {
    return (
      <div className="min-h-screen bg-cream">
        <CustomerNavbar />
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 text-xl font-bold text-charcoal">Quotation Unavailable</h1>
          <p className="mt-1 text-sm text-muted-sage">{error || 'Invalid quotation token.'}</p>
        </div>
      </div>
    );
  }

  const { quotation, business, order } = data;
  const canCustomerAct = ['approved', 'modified_and_approved'].includes(quotation.status);

  return (
    <div className="min-h-screen bg-cream">
      <CustomerNavbar />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-2xl border border-beige-border bg-ivory p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-beige-border pb-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-sage">
                <FileText className="h-4 w-4" />
                SECURE QUOTATION
              </div>
              <h1 className="mt-1 text-2xl font-extrabold text-charcoal">
                {quotation.quotationNumber}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-sage">
                <Store className="h-4 w-4 text-muted-sage" />
                From <strong className="text-charcoal">{business?.name}</strong> ({business?.location})
              </p>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-bold uppercase ${
                STATUS_BADGE_STYLES[quotation.status] || 'bg-cream text-muted-sage border-beige-border'
              }`}
            >
              {quotation.status.replace(/_/g, ' ')}
            </span>
          </div>

          {/* Status Banner */}
          {quotation.status === 'pending_approval' && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <Clock className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-semibold">Waiting for Business Owner Approval</p>
                <p className="text-xs text-amber-800 mt-0.5">
                  This page updates automatically as soon as the store owner approves or adjusts your quotation.
                </p>
              </div>
            </div>
          )}

          {quotation.status === 'rejected' && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <XCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
              <div>
                <p className="font-semibold">Quotation Rejected by Owner</p>
                <p className="text-xs mt-0.5">{quotation.rejectionReason}</p>
              </div>
            </div>
          )}

          {actionMessage && (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
              {actionMessage}
            </div>
          )}
          {error && (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* Customer & Delivery Info */}
          <div className="mt-5 grid gap-4 rounded-xl bg-pale-sage/40 p-4 sm:grid-cols-2 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase text-muted-sage">Prepared For</p>
              <p className="mt-1 font-semibold text-charcoal">{quotation.customerName}</p>
              {quotation.customerPhone && <p className="text-xs text-muted-sage">{quotation.customerPhone}</p>}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-muted-sage">Delivery</p>
              <p className="mt-1 font-semibold text-charcoal">{quotation.deliveryDetails || 'Standard'}</p>
              {quotation.ownerNotes && (
                <p className="text-xs text-forest mt-1">Owner note: {quotation.ownerNotes}</p>
              )}
            </div>
          </div>

          {/* Itemized Table */}
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-beige-border text-xs font-semibold uppercase text-muted-sage">
                  <th className="pb-2">Product</th>
                  <th className="pb-2 text-right">Qty</th>
                  <th className="pb-2 text-right">Unit Price</th>
                  <th className="pb-2 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-border">
                {quotation.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-3 font-medium text-charcoal">{item.productName}</td>
                    <td className="py-3 text-right text-muted-sage">{item.quantity}</td>
                    <td className="py-3 text-right text-muted-sage">{formatINR(item.unitPrice)}</td>
                    <td className="py-3 text-right font-semibold text-charcoal">
                      {formatINR(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="mt-4 border-t border-beige-border pt-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-muted-sage">
              <span>Subtotal</span>
              <span>{formatINR(quotation.subtotal)}</span>
            </div>
            {quotation.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Owner Discount</span>
                <span>- {formatINR(quotation.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-extrabold text-charcoal pt-1">
              <span>Total Payable</span>
              <span className="text-forest">{formatINR(quotation.totalAmount)}</span>
            </div>
          </div>

          {/* Actions */}
          {canCustomerAct && (
            <div className="mt-6 flex flex-col gap-3 border-t border-beige-border pt-5 sm:flex-row">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleDecision('accept')}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-ivory shadow-sm transition hover:bg-emerald-hover disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                {actionLoading ? 'Confirming Order...' : 'Accept Quotation & Place Order'}
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleDecision('decline')}
                className="flex items-center justify-center gap-2 rounded-xl border border-beige-border bg-ivory px-5 py-3 text-sm font-semibold text-charcoal hover:bg-pale-sage/40 cursor-pointer"
              >
                <XCircle className="h-4 w-4 text-rose-500" />
                Decline
              </button>
            </div>
          )}

          {order && (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <PackageCheck className="h-7 w-7 text-emerald-600" />
                <div>
                  <p className="text-sm font-bold text-emerald-900">
                    Order Confirmed: {order.orderNumber}
                  </p>
                  <p className="text-xs text-emerald-700">
                    Current status: <span className="capitalize font-semibold">{order.status}</span> · Inventory updated atomically
                  </p>
                </div>
              </div>
              <Link
                to="/discover"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Browse More Stores
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
