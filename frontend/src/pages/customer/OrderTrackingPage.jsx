import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { PackageCheck, Truck, CheckCircle2, Box, Bell, Store, AlertTriangle } from 'lucide-react';
import CustomerNavbar from '../../components/CustomerNavbar';
import { apiRequest, formatINR } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { STATUS_BADGE_STYLES } from '../../lib/visuals';

const ORDER_STEPS = [
  { key: 'confirmed', label: 'Order Confirmed', icon: CheckCircle2 },
  { key: 'packed', label: 'Packed', icon: Box },
  { key: 'shipped', label: 'Shipped', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: PackageCheck },
];

export default function OrderTrackingPage() {
  const { trackingToken } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrder = async () => {
    try {
      const res = await apiRequest(`/api/public/orders/track/${trackingToken}`, { skipAuth: true });
      setData(res);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrder();
    const socket = getSocket();
    socket.emit('join_tracking', trackingToken);
    socket.on('order_updated', loadOrder);
    return () => {
      socket.off('order_updated', loadOrder);
    };
  }, [trackingToken]);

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

  if (!data?.order) {
    return (
      <div className="min-h-screen bg-cream">
        <CustomerNavbar />
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 text-xl font-bold text-charcoal">Order Not Found</h1>
          <p className="mt-1 text-sm text-muted-sage">{error}</p>
          <Link to="/" className="mt-5 inline-block rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-emerald-hover">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const { order, business, notifications } = data;
  const currentStepIdx = ORDER_STEPS.findIndex((s) => s.key === order.status);

  return (
    <div className="min-h-screen bg-cream">
      <CustomerNavbar />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-2xl border border-beige-border bg-ivory p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-beige-border pb-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-sage">
                Live Order Tracking
              </span>
              <h1 className="mt-1 text-2xl font-extrabold text-charcoal">{order.orderNumber}</h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-sage">
                <Store className="h-4 w-4 text-muted-sage" />
                {business?.name} · {business?.location}
              </p>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-bold uppercase ${
                STATUS_BADGE_STYLES[order.status] || 'bg-cream text-muted-sage border-beige-border'
              }`}
            >
              {order.status}
            </span>
          </div>

          {/* Progress Stepper */}
          <div className="mt-6 grid grid-cols-4 gap-2">
            {ORDER_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const active = idx <= currentStepIdx;
              return (
                <div key={step.key} className="flex flex-col items-center text-center">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full border-2 ${
                      active
                        ? 'border-forest bg-forest text-ivory'
                        : 'border-beige-border bg-ivory text-muted-sage'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span
                    className={`mt-2 text-xs font-semibold ${
                      active ? 'text-forest' : 'text-muted-sage'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Items */}
          <div className="mt-8 rounded-xl bg-pale-sage/40 p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-sage">Order Summary</h2>
            <div className="mt-3 space-y-2 text-sm">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex justify-between">
                  <span className="text-charcoal">
                    {item.quantity}x {item.productName}
                  </span>
                  <span className="font-semibold text-charcoal">{formatINR(item.lineTotal)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-beige-border pt-2 font-extrabold text-charcoal">
                <span>Total Paid / Payable</span>
                <span className="text-forest">{formatINR(order.totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Notifications Sent */}
          {notifications?.length > 0 && (
            <div className="mt-6">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-charcoal">
                <Bell className="h-4 w-4 text-forest" />
                Customer Notifications
              </h2>
              <div className="mt-3 space-y-2.5">
                {notifications.map((n) => (
                  <div key={n._id} className="rounded-xl border border-beige-border p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-charcoal">{n.subject}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          n.status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {n.status}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-sage">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
