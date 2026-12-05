import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquareText, ExternalLink, Clock } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { getSocket } from '../../lib/socket';

export default function OwnerEnquiriesPage() {
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadEnquiries = async () => {
    try {
      const res = await apiRequest('/api/owner/enquiries');
      setEnquiries(res.enquiries || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEnquiries();
    const socket = getSocket();
    socket.on('workflow_update', loadEnquiries);
    return () => socket.off('workflow_update', loadEnquiries);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-charcoal">Customer Enquiries</h1>
        <p className="text-sm text-muted-sage">
          Natural-language customer enquiries structured by the Customer Enquiry Agent
        </p>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-pale-sage" />
      ) : enquiries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-beige-border bg-ivory p-12 text-center">
          <MessageSquareText className="mx-auto h-10 w-10 text-muted-sage/50" />
          <p className="mt-2 text-sm text-muted-sage">No enquiries received yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {enquiries.map((enq) => (
            <div key={enq._id} className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-charcoal">{enq.customerName}</h3>
                    {enq.customerPhone && (
                      <span className="text-xs text-muted-sage">{enq.customerPhone}</span>
                    )}
                  </div>
                  <p className="mt-1 rounded-xl bg-cream/70 px-3 py-2 text-sm text-charcoal border border-beige-border">
                    "{enq.rawMessage}"
                  </p>
                </div>

                <div className="flex flex-col items-end gap-1.5">
                  <span className="rounded-full bg-pale-sage px-3 py-0.5 text-xs font-bold text-forest capitalize">
                    {enq.status.replace(/_/g, ' ')}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-sage">
                    <Clock className="h-3 w-3" />
                    {new Date(enq.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>

              {enq.extractedData?.items?.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-muted-sage">AI Extracted:</span>
                  {enq.extractedData.items.map((it, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg bg-pale-sage/70 px-2.5 py-1 font-medium text-forest"
                    >
                      {it.quantity || '?'} × {it.matchedProductName || it.productQuery}
                    </span>
                  ))}
                  {enq.extractedData.deliveryPreference && (
                    <span className="rounded-lg bg-coral/15 px-2.5 py-1 font-medium text-charcoal">
                      Delivery: {enq.extractedData.deliveryPreference}
                    </span>
                  )}
                </div>
              )}

              {enq.quotationId && (
                <div className="mt-3 pt-3 border-t border-beige-border flex items-center justify-between text-xs">
                  <span className="font-semibold text-muted-sage">
                    Quotation: {enq.quotationId.quotationNumber} ({enq.quotationId.status.replace(/_/g, ' ')})
                  </span>
                  <Link
                    to={`/quote/${enq.quotationId.accessToken}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 font-semibold text-forest hover:underline"
                  >
                    Customer Quote Link
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
