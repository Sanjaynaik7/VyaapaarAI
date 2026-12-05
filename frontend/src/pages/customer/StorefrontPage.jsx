import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  MapPin,
  Phone,
  Mail,
  Search,
  Send,
  Sparkles,
  Bot,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
  MessageSquare,
} from 'lucide-react';
import CustomerNavbar from '../../components/CustomerNavbar';
import { apiRequest, formatINR } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { useAuth } from '../../context/AuthContext';
import { getStoreInitials, getProductIcon, STATUS_BADGE_STYLES } from '../../lib/visuals';

export default function StorefrontPage() {
  const { businessId } = useParams();
  const { customerUser } = useAuth();
  const [business, setBusiness] = useState(null);
  const [products, setProducts] = useState([]);
  const [productCategories, setProductCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [productSearch, setProductSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Enquiry Form State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [enquiryResult, setEnquiryResult] = useState(null);
  const [enquiryError, setEnquiryError] = useState('');
  const [clarificationReply, setClarificationReply] = useState('');
  const [liveEvents, setLiveEvents] = useState([]);

  useEffect(() => {
    if (customerUser) {
      setCustomerName((v) => v || customerUser.name || '');
      setCustomerPhone((v) => v || customerUser.phone || '');
      setCustomerEmail((v) => v || customerUser.email || '');
    }
  }, [customerUser]);

  const fetchStorefront = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== 'all') params.set('category', selectedCategory);
      if (productSearch.trim()) params.set('q', productSearch.trim());
      const res = await apiRequest(`/api/public/stores/${businessId}?${params.toString()}`, {
        skipAuth: true,
      });
      setBusiness(res.business);
      setProducts(res.products || []);
      setProductCategories(res.productCategories || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStorefront();
  }, [businessId, selectedCategory, productSearch]);

  // Real-time Socket.IO listener for submitted enquiry
  useEffect(() => {
    const enquiryId = enquiryResult?.enquiry?._id;
    const trackingToken = enquiryResult?.enquiry?.trackingToken;
    if (!enquiryId) return;

    const socket = getSocket();
    socket.emit('join_enquiry', enquiryId);

    const handleActivity = (activity) => {
      setLiveEvents((prev) => [activity, ...prev].slice(0, 10));
    };

    const handleWorkflowUpdate = async () => {
      try {
        const refreshed = await apiRequest(
          `/api/public/enquiries/${enquiryId}/status?token=${encodeURIComponent(trackingToken)}`,
          { skipAuth: true }
        );
        setEnquiryResult((prev) => ({
          ...prev,
          enquiry: refreshed.enquiry,
          workflow: refreshed.enquiry.workflowId,
          quotation: refreshed.enquiry.quotationId,
        }));
      } catch {
        // Ignore transient refresh error
      }
    };

    socket.on('enquiry_activity', handleActivity);
    socket.on('workflow_update', handleWorkflowUpdate);
    return () => {
      socket.off('enquiry_activity', handleActivity);
      socket.off('workflow_update', handleWorkflowUpdate);
    };
  }, [enquiryResult?.enquiry?._id]);

  const handleQuickSample = () => {
    if (businessId === 'abc-mobile-store') {
      setCustomerName((v) => v || 'Rahul Verma');
      setCustomerPhone((v) => v || '+91 98111 55443');
      setMessage('I need 10 wireless earphones. Can you deliver tomorrow?');
    } else if (products[0]) {
      setCustomerName((v) => v || 'Aarav Patel');
      setCustomerPhone((v) => v || '+91 98200 12345');
      setMessage(`I need 2 ${products[0].name}. Can you deliver tomorrow?`);
    }
  };

  const handleSubmitEnquiry = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setEnquiryError('');
    setLiveEvents([]);
    try {
      const res = await apiRequest(`/api/public/stores/${businessId}/enquiries`, {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          message,
        }),
        authScope: 'optionalCustomer',
      });
      setEnquiryResult(res);
    } catch (err) {
      setEnquiryError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClarificationSubmit = async (e) => {
    e.preventDefault();
    if (!clarificationReply.trim() || !enquiryResult?.enquiry?._id) return;
    setSubmitting(true);
    setEnquiryError('');
    try {
      const res = await apiRequest(`/api/public/enquiries/${enquiryResult.enquiry._id}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          message: clarificationReply.trim(),
          trackingToken: enquiryResult.enquiry.trackingToken,
        }),
        skipAuth: true,
      });
      setEnquiryResult(res);
      setClarificationReply('');
    } catch (err) {
      setEnquiryError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !business) {
    return (
      <div className="min-h-screen bg-cream">
        <CustomerNavbar />
        <div className="mx-auto max-w-7xl px-4 py-12">
          <div className="h-44 animate-pulse rounded-2xl bg-pale-sage" />
        </div>
      </div>
    );
  }

  if (error || !business) {
    return (
      <div className="min-h-screen bg-cream">
        <CustomerNavbar />
        <div className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold text-charcoal">Store Not Found</h1>
          <p className="mt-2 text-sm text-muted-sage">{error || 'This storefront does not exist.'}</p>
          <Link to="/stores" className="mt-6 inline-block rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-emerald-hover">
            Back to Store Directory
          </Link>
        </div>
      </div>
    );
  }

  const activeEnquiry = enquiryResult?.enquiry;
  const activeQuote = enquiryResult?.quotation || activeEnquiry?.quotationId;
  const activeWorkflow = enquiryResult?.workflow || activeEnquiry?.workflowId;

  return (
    <div className="min-h-screen bg-cream">
      <CustomerNavbar />

      {/* Storefront Header */}
      <section className="border-b border-beige-border bg-ivory">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-ivory shadow-md"
                style={{ backgroundColor: business.brandColor || '#1B4332' }}
              >
                {getStoreInitials(business.name)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-extrabold text-charcoal sm:text-3xl">{business.name}</h1>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                      STATUS_BADGE_STYLES[business.status] || STATUS_BADGE_STYLES.open
                    }`}
                  >
                    {business.status}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-sage">{business.tagline}</p>
                <p className="mt-1.5 max-w-2xl text-sm text-muted-sage">{business.description}</p>
                <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-sage">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-muted-sage" />
                    {business.address || business.location}
                  </span>
                  {business.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5 text-muted-sage" />
                      {business.phone}
                    </span>
                  )}
                  {business.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5 text-muted-sage" />
                      {business.email}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12">
        {/* Left: Product Catalog */}
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-bold text-charcoal">Store Products ({products.length})</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-sage" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search this store..."
                className="w-full rounded-xl border border-beige-border bg-ivory py-2 pl-9 pr-3 text-sm text-charcoal focus:border-forest focus:outline-none sm:w-64"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-forest text-ivory'
                  : 'border border-beige-border bg-ivory text-muted-sage hover:bg-pale-sage/50 hover:text-charcoal'
              }`}
            >
              All Items
            </button>
            {productCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-forest text-ivory'
                    : 'border border-beige-border bg-ivory text-muted-sage hover:bg-pale-sage/50 hover:text-charcoal'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {products.map((prod) => {
              const Icon = getProductIcon(prod.category, prod.name);
              const outOfStock = prod.stock === 0;
              const lowStock = prod.stock > 0 && prod.stock <= prod.lowStockThreshold;
              return (
                <div
                  key={prod._id}
                  className="flex flex-col justify-between rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm transition hover:border-sage"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-pale-sage/70 text-forest border border-sage/20">
                        <Icon className="h-6 w-6" />
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          outOfStock
                            ? 'bg-rose-50 text-rose-700'
                            : lowStock
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {outOfStock
                          ? 'Out of stock'
                          : lowStock
                            ? `Low stock (${prod.stock} left)`
                            : `${prod.stock} in stock`}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-bold text-charcoal">{prod.name}</h3>
                    <p className="text-xs font-medium text-sage">{prod.category}</p>
                    <p className="mt-1.5 text-xs text-muted-sage line-clamp-2">{prod.description}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-beige-border pt-3">
                    <div>
                      <span className="text-lg font-extrabold text-charcoal">
                        {formatINR(prod.price)}
                      </span>
                      <span className="text-xs text-muted-sage"> / {prod.unit}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMessage(`I need 5 ${prod.name}. Can you deliver tomorrow?`)
                      }
                      className="rounded-lg bg-pale-sage px-3 py-1.5 text-xs font-semibold text-forest hover:bg-sage hover:text-ivory cursor-pointer transition"
                    >
                      Enquire
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: AI Enquiry Assistant */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 space-y-5">
            <div className="rounded-2xl border border-sage/35 bg-ivory p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest text-coral">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-charcoal">Submit AI Enquiry</h2>
                    <p className="text-xs text-muted-sage">
                      {customerUser
                        ? `Signed in as ${customerUser.name} · Instant quotation check`
                        : 'Guest checkout · Instant quotation check'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleQuickSample}
                  className="inline-flex items-center gap-1 rounded-lg border border-coral/40 bg-coral/15 px-2.5 py-1 text-[11px] font-semibold text-charcoal hover:bg-coral/25 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3 text-forest" />
                  Try Demo Prompt
                </button>
              </div>

              <form onSubmit={handleSubmitEnquiry} className="mt-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-charcoal">Your Name *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Rahul Verma"
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-charcoal">Phone / WhatsApp</label>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98..."
                      className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-charcoal">Email (optional)</label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-charcoal">
                    What would you like to order? *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder='e.g. "I need 10 wireless earphones. Can you deliver tomorrow?"'
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>

                {enquiryError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                    {enquiryError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-ivory shadow-sm transition hover:bg-emerald-hover disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'AI Agents Processing...' : 'Send Enquiry to Store'}
                </button>
              </form>
            </div>

            {/* Live AI Response / Workflow Card */}
            {activeEnquiry && (
              <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-sage">
                    Enquiry Status
                  </span>
                  <span className="rounded-full bg-pale-sage px-2.5 py-0.5 text-xs font-semibold text-forest capitalize">
                    {activeEnquiry.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {activeEnquiry.status === 'needs_info' && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                    <div className="flex items-start gap-2 text-amber-800">
                      <MessageSquare className="h-4 w-4 shrink-0 mt-0.5" />
                      <p className="text-xs font-medium">{activeEnquiry.clarificationPrompt}</p>
                    </div>
                    <form onSubmit={handleClarificationSubmit} className="flex gap-2">
                      <input
                        type="text"
                        value={clarificationReply}
                        onChange={(e) => setClarificationReply(e.target.value)}
                        placeholder="Reply with product & quantity..."
                        className="flex-1 rounded-lg border border-amber-300 bg-ivory px-3 py-1.5 text-xs focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        Reply
                      </button>
                    </form>
                  </div>
                )}

                {activeEnquiry.status === 'duplicate' && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                    <p className="font-semibold">Duplicate Enquiry Detected</p>
                    <p className="mt-1">
                      An identical enquiry was already submitted recently. We prevented duplicate processing.
                    </p>
                  </div>
                )}

                {activeEnquiry.status === 'shortage_pending' && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      Stock Shortage Detected
                    </div>
                    <p>
                      {(activeWorkflow?.stateSnapshot?.inventoryResult?.shortages || [])
                        .map((s) => s.message)
                        .join(' ')}
                    </p>
                    <p className="text-amber-700">
                      The store owner has been alerted in their Approval Centre to restock or suggest an alternative.
                    </p>
                  </div>
                )}

                {activeEnquiry.status === 'failed' && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
                    <p className="font-semibold">AI Workflow Paused Due to Error</p>
                    <p className="mt-1">{activeWorkflow?.errorDetails || enquiryResult?.error}</p>
                    <p className="mt-1 text-rose-600">
                      Your enquiry was saved safely and the owner can retry from the Approval Centre.
                    </p>
                  </div>
                )}

                {activeQuote && (
                  <div className="rounded-xl border border-sage/35 bg-pale-sage/50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-charcoal">
                        Quotation {activeQuote.quotationNumber}
                      </span>
                      <span className="text-sm font-extrabold text-forest">
                        {formatINR(activeQuote.totalAmount)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-sage">
                      {activeQuote.status === 'pending_approval' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Clock className="h-3.5 w-3.5" />
                          Generated by AI · Waiting for store owner approval
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Owner approved! Ready for your review & acceptance.
                        </span>
                      )}
                    </p>
                    <Link
                      to={`/quote/${activeQuote.accessToken}`}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-ivory hover:bg-emerald-hover"
                    >
                      Open Secure Quotation Link
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}

                {liveEvents.length > 0 && (
                  <div className="border-t border-beige-border pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-sage">
                      Live Agent Feed
                    </p>
                    <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto">
                      {liveEvents.map((ev, idx) => (
                        <div key={ev._id || idx} className="text-xs text-muted-sage flex items-start gap-1.5">
                          <ArrowRight className="h-3.5 w-3.5 text-forest shrink-0 mt-0.5" />
                          <span>
                            <strong className="text-charcoal">{ev.agentName}:</strong> {ev.title}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
