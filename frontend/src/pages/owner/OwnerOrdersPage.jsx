import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, ExternalLink, CheckCircle2 } from 'lucide-react';
import { apiRequest, formatINR } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { STATUS_BADGE_STYLES } from '../../lib/visuals';

export default function OwnerOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [feedback, setFeedback] = useState('');

  const loadOrders = async () => {
    try {
      const res = await apiRequest('/api/owner/orders');
      setOrders(res.orders || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
    const socket = getSocket();
    socket.on('order_updated', loadOrders);
    socket.on('workflow_update', loadOrders);
    return () => {
      socket.off('order_updated', loadOrders);
      socket.off('workflow_update', loadOrders);
    };
  }, []);

  const handleStatusChange = async (orderId, status) => {
    setUpdatingId(orderId);
    setFeedback('');
    try {
      const res = await apiRequest(`/api/owner/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (res.notificationResult?.success) {
        setFeedback(`Order ${res.order.orderNumber} updated to "${status}" and customer notified.`);
      } else {
        setFeedback(
          `Order ${res.order.orderNumber} updated to "${status}", but notification failed (retry in AI Activity Centre).`
        );
      }
      await loadOrders();
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-charcoal">Orders</h1>
        <p className="text-sm text-muted-sage">
          Orders created only after owner approval and customer acceptance, with atomic stock deduction
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl border border-sage/35 bg-pale-sage/60 p-3.5 text-xs font-medium text-forest">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-pale-sage" />
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-beige-border bg-ivory p-12 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-muted-sage/50" />
          <p className="mt-2 text-sm text-muted-sage">No confirmed orders yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => (
            <div key={ord._id} className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-extrabold text-charcoal">{ord.orderNumber}</h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        STATUS_BADGE_STYLES[ord.status] || 'bg-cream text-muted-sage border-beige-border'
                      }`}
                    >
                      {ord.status}
                    </span>
                    {ord.stockDeducted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Stock Deducted
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-sage">
                    Customer: <strong className="text-charcoal">{ord.customerName}</strong>{' '}
                    {ord.customerPhone ? `(${ord.customerPhone})` : ''} · Delivery: {ord.deliveryDetails}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-lg font-extrabold text-forest">
                    {formatINR(ord.totalAmount)}
                  </span>
                  <select
                    disabled={updatingId === ord._id}
                    value={ord.status}
                    onChange={(e) => handleStatusChange(ord._id, e.target.value)}
                    className="rounded-xl border border-beige-border bg-ivory px-3 py-1.5 text-xs font-semibold text-charcoal focus:border-forest focus:outline-none"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="packed">Packed</option>
                    <option value="shipped">Shipped</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {ord.items.map((it, idx) => (
                  <span key={idx} className="rounded-lg bg-pale-sage/60 px-2.5 py-1 text-xs text-charcoal">
                    {it.quantity} × {it.productName} = {formatINR(it.lineTotal)}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-beige-border pt-3 text-xs">
                <Link
                  to={`/track/${ord.trackingToken}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 font-semibold text-forest hover:underline"
                >
                  Customer Order Tracking Link
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <span className="text-muted-sage">{new Date(ord.createdAt).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
