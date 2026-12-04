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
    <div className="min-h-screen bg-slate-50">
      <CustomerNavbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Customer Portal
            </span>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Welcome, {customerUser?.name}
            </h1>
            <p className="text-sm text-slate-500">
              Review your enquiries, check owner-approved quotations, and accept offers from stores.
            </p>
          </div>
          <Link
            to="/discover"
            className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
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
          <div className="h-56 animate-pulse rounded-2xl bg-slate-200" />
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Quotations Column */}
            <section className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-600" />
                <h2 className="text-lg font-bold text-slate-900">
                  My Quotations ({data?.quotations?.length || 0})
                </h2>
              </div>

              {(data?.quotations || []).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                  <FileText className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="mt-2 text-sm text-slate-600">No quotations received yet.</p>
                  <Link
                    to="/stores"
                    className="mt-4 inline-block rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Browse Stores to Submit an Enquiry
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {data.quotations.map((q) => {
                    const canAct = ['approved', 'modified_and_approved'].includes(q.status);
                    return (
                      <div key={q._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-extrabold text-slate-900">{q.quotationNumber}</h3>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                  STATUS_BADGE_STYLES[q.status] || 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {q.status.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                              Store: <strong className="text-slate-700">{q.business?.name || q.businessId}</strong> · Delivery: {q.deliveryDetails || 'Standard'}
                            </p>
                          </div>
                          <span className="text-lg font-extrabold text-indigo-600">
                            {formatINR(q.totalAmount)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {q.items.map((it, idx) => (
                            <span key={idx} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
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

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                          <Link
                            to={`/quote/${q.accessToken}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                          >
                            View Full Quotation
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>

                          {canAct && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleQuotationDecision(q.accessToken, 'accept')}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Accept &amp; Order
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuotationDecision(q.accessToken, 'decline')}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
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
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <MessageSquareText className="h-4 w-4 text-blue-600" />
                  My Submitted Enquiries ({data?.enquiries?.length || 0})
                </h2>
                {(data?.enquiries || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No enquiries submitted yet.</p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto">
                    {data.enquiries.map((e) => (
                      <div key={e._id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">{e.business?.name || e.businessId}</span>
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                            {e.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">"{e.rawMessage}"</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <ShoppingBag className="h-4 w-4 text-emerald-600" />
                  Confirmed Orders ({data?.orders?.length || 0})
                </h2>
                {(data?.orders || []).length === 0 ? (
                  <p className="text-xs text-slate-500">Orders appear here once you accept an approved quotation.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.orders.map((ord) => (
                      <div key={ord._id} className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">{ord.orderNumber}</span>
                          <span className="font-bold text-emerald-700">{formatINR(ord.totalAmount)}</span>
                        </div>
                        <p className="mt-0.5 text-slate-600">
                          {ord.business?.name || ord.businessId} · Status: <strong className="capitalize">{ord.status}</strong>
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
