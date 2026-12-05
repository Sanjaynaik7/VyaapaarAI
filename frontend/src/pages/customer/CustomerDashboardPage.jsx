import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  MessageSquareText,
  Store,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Clock,
  ShoppingBag,
} from 'lucide-react';
import CustomerNavbar from '../../components/CustomerNavbar';
import { apiRequest, formatINR } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { STATUS_BADGE_STYLES } from '../../lib/visuals';

export default function CustomerDashboardPage() {
  const { customerUser } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [error, setError] = useState('');

  const loadPortal = async () => {
    try {
      const res = await apiRequest('/api/customer/portal', { authScope: 'customer' });
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortal();
  }, []);

  const handleQuotationDecision = async (accessToken, decision) => {
    setError('');
    setActionMsg('');
    try {
      const res = await apiRequest(`/api/customer/quotations/${accessToken}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
        authScope: 'customer',
      });
      if (decision === 'accept' && res.order) {
        setActionMsg(`Order ${res.order.orderNumber} confirmed! Store inventory has been updated.`);
      } else {
        setActionMsg('Quotation declined.');
      }
      await loadPortal();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-cream">
      <CustomerNavbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-sage">
              Customer Portal
            </span>
            <h1 className="mt-1 text-2xl font-extrabold text-charcoal">
              Welcome, {customerUser?.name}
            </h1>
            <p className="text-sm text-muted-sage">
              Review your enquiries, check owner-approved quotations, and accept offers from stores.
            </p>
          </div>
          <Link
            to="/discover"
            className="inline-flex items-center gap-2 self-start rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-ivory shadow-sm hover:bg-emerald-hover"
          >
            <Store className="h-4 w-4" />
            Browse Stores &amp; Products
          </Link>
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
            {actionMsg}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-56 animate-pulse rounded-2xl bg-pale-sage" />
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Quotations Column */}
            <section className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-forest" />
                <h2 className="text-lg font-bold text-charcoal">
                  My Quotations ({data?.quotations?.length || 0})
                </h2>
              </div>

              {(data?.quotations || []).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-beige-border bg-ivory p-10 text-center">
                  <FileText className="mx-auto h-9 w-9 text-muted-sage/50" />
                  <p className="mt-2 text-sm text-muted-sage">No quotations received yet.</p>
                  <Link
                    to="/stores"
                    className="mt-4 inline-block rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-emerald-hover"
                  >
                    Browse Stores to Submit an Enquiry
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {data.quotations.map((q) => {
                    const canAct = ['approved', 'modified_and_approved'].includes(q.status);
                    return (
                      <div key={q._id} className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-extrabold text-charcoal">{q.quotationNumber}</h3>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                  STATUS_BADGE_STYLES[q.status] || 'bg-cream text-muted-sage border-beige-border'
                                }`}
                              >
                                {q.status.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted-sage">
                              Store: <strong className="text-charcoal">{q.business?.name || q.businessId}</strong> · Delivery: {q.deliveryDetails || 'Standard'}
                            </p>
                          </div>
                          <span className="text-lg font-extrabold text-forest">
                            {formatINR(q.totalAmount)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {q.items.map((it, idx) => (
                            <span key={idx} className="rounded-lg bg-pale-sage/60 px-2.5 py-1 text-xs text-charcoal">
                              {it.quantity} × {it.productName} ({formatINR(it.unitPrice)})
                            </span>
                          ))}
                        </div>

                        {q.status === 'pending_approval' && (
                          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                            <Clock className="h-3.5 w-3.5" />
                            Waiting for business owner approval before you can accept.
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-beige-border pt-3">
                          <Link
                            to={`/quote/${q.accessToken}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-forest hover:underline"
                          >
                            View Full Quotation
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>

                          {canAct && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleQuotationDecision(q.accessToken, 'accept')}
                                className="inline-flex items-center gap-1 rounded-xl bg-forest px-3.5 py-1.5 text-xs font-semibold text-ivory hover:bg-emerald-hover cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Accept &amp; Order
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuotationDecision(q.accessToken, 'decline')}
                                className="inline-flex items-center gap-1 rounded-xl border border-beige-border bg-ivory px-3 py-1.5 text-xs font-semibold text-charcoal hover:bg-pale-sage/40 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5 text-rose-500" />
                                Decline
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Enquiries & Confirmed Orders Column */}
            <section className="lg:col-span-5 space-y-6">
              <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm space-y-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
                  <MessageSquareText className="h-4 w-4 text-sage" />
                  My Submitted Enquiries ({data?.enquiries?.length || 0})
                </h2>
                {(data?.enquiries || []).length === 0 ? (
                  <p className="text-xs text-muted-sage">No enquiries submitted yet.</p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto">
                    {data.enquiries.map((e) => (
                      <div key={e._id} className="rounded-xl border border-beige-border bg-cream/60 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-charcoal">{e.business?.name || e.businessId}</span>
                          <span className="rounded-full bg-pale-sage px-2 py-0.5 text-[10px] font-bold uppercase text-forest">
                            {e.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-muted-sage">"{e.rawMessage}"</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm space-y-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
                  <ShoppingBag className="h-4 w-4 text-emerald-600" />
                  Confirmed Orders ({data?.orders?.length || 0})
                </h2>
                {(data?.orders || []).length === 0 ? (
                  <p className="text-xs text-muted-sage">Orders appear here once you accept an approved quotation.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.orders.map((ord) => (
                      <div key={ord._id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-charcoal">{ord.orderNumber}</span>
                          <span className="font-bold text-emerald-700">{formatINR(ord.totalAmount)}</span>
                        </div>
                        <p className="mt-0.5 text-muted-sage">
                          {ord.business?.name || ord.businessId} · Status: <strong className="capitalize text-charcoal">{ord.status}</strong>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
