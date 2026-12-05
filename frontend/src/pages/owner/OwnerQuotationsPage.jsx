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
          <h1 className="text-2xl font-extrabold text-charcoal">Quotations</h1>
          <p className="text-sm text-muted-sage">
            Track owner-approved and pending customer quotations with secure links
          </p>
        </div>
        <Link
          to="/owner/approvals"
          className="rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-emerald-hover"
        >
          Go to Approval Centre
        </Link>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-pale-sage" />
      ) : quotations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-beige-border bg-ivory p-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-muted-sage/50" />
          <p className="mt-2 text-sm text-muted-sage">No quotations generated yet.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {quotations.map((q) => (
            <div key={q._id} className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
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
                    Customer: <strong className="text-charcoal">{q.customerName}</strong> · Delivery:{' '}
                    {q.deliveryDetails || 'Standard'}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-lg font-extrabold text-forest">{formatINR(q.totalAmount)}</p>
                  {q.discountAmount > 0 && (
                    <p className="text-xs text-emerald-600">Discount: -{formatINR(q.discountAmount)}</p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {q.items.map((it, idx) => (
                  <span key={idx} className="rounded-lg bg-pale-sage/60 px-2.5 py-1 text-xs text-charcoal">
                    {it.quantity} × {it.productName} ({formatINR(it.unitPrice)} each)
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-beige-border pt-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyLink(q)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border px-3 py-1.5 text-xs font-semibold text-charcoal hover:bg-pale-sage/40 cursor-pointer"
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
                    className="inline-flex items-center gap-1 rounded-lg bg-pale-sage px-3 py-1.5 text-xs font-semibold text-forest hover:bg-sage hover:text-ivory transition"
                  >
                    Open Customer View
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <span className="text-xs text-muted-sage">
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
