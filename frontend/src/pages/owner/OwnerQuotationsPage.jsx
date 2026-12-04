import React, { useEffect, useState } from 'react';
import { FileText, Copy, Check, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest, formatINR } from '../../lib/api';
import { STATUS_BADGE_STYLES } from '../../lib/visuals';

export default function OwnerQuotationsPage() {
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    apiRequest('/api/owner/quotations')
      .then((res) => setQuotations(res.quotations || []))
      .finally(() => setLoading(false));
  }, []);

  const copyLink = (q) => {
    const url = `${window.location.origin}/quote/${q.accessToken}`;
    navigator.clipboard.writeText(url);
    setCopiedId(q._id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Quotations</h1>
          <p className="text-sm text-slate-500">
            Track owner-approved and pending customer quotations with secure links
          </p>
        </div>
        <Link
          to="/owner/approvals"
          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          Go to Approval Centre
        </Link>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
      ) : quotations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-2 text-sm text-slate-500">No quotations generated yet.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {quotations.map((q) => (
            <div key={q._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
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
                    Customer: <strong className="text-slate-700">{q.customerName}</strong> · Delivery:{' '}
                    {q.deliveryDetails || 'Standard'}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-lg font-extrabold text-indigo-600">{formatINR(q.totalAmount)}</p>
                  {q.discountAmount > 0 && (
                    <p className="text-xs text-emerald-600">Discount: -{formatINR(q.discountAmount)}</p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {q.items.map((it, idx) => (
                  <span key={idx} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                    {it.quantity} × {it.productName} ({formatINR(it.unitPrice)} each)
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyLink(q)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedId === q._id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied Link
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Customer Quote Link
                      </>
                    )}
                  </button>
                  <Link
                    to={`/quote/${q.accessToken}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    Open Customer View
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <span className="text-xs text-slate-400">
                  {new Date(q.createdAt).toLocaleString()}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
