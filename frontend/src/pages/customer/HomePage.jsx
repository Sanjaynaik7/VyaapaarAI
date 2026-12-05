import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Sparkles,
  Store,
  TrendingUp,
  Clock,
  ArrowRight,
  Bot,
  CheckCircle2,
  Package,
} from 'lucide-react';
import CustomerNavbar from '../../components/CustomerNavbar';
import StoreCard from '../../components/StoreCard';
import { apiRequest, formatINR } from '../../lib/api';
import { CATEGORY_ICON_MAP, CATEGORY_COLORS } from '../../lib/visuals';

export default function HomePage() {
  const [data, setData] = useState(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDiscovery = async (searchText = '') => {
    setLoading(true);
    setError('');
    try {
      const qs = searchText ? `?q=${encodeURIComponent(searchText)}` : '';
      const res = await apiRequest(`/api/public/discovery${qs}`, { skipAuth: true });
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDiscovery();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchDiscovery(query.trim());
  };

  const categoriesMap = {};
  (data?.categories || []).forEach((c) => {
    categoriesMap[c.slug] = c;
  });

  return (
    <div className="min-h-screen bg-cream">
      <CustomerNavbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-beige-border bg-ivory">
        <div className="absolute inset-0 bg-gradient-to-br from-pale-sage/40 via-ivory to-cream/70 pointer-events-none" />
        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sage/30 bg-pale-sage px-3.5 py-1 text-xs font-semibold text-forest">
              <Sparkles className="h-3.5 w-3.5 text-coral" />
              Agentic AI Operations Copilot for Indian MSMEs
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-charcoal sm:text-5xl">
              Your AI Business Assistant –{' '}
              <span className="text-forest">
                From Enquiry to Order
              </span>
            </h1>
            <p className="mt-4 text-base text-muted-sage sm:text-lg">
              Discover trusted local stores, ask for products in plain English, get instant inventory-verified
              quotations approved by the store owner, and confirm orders seamlessly.
            </p>

            {/* Search Bar */}
            <form onSubmit={handleSearchSubmit} className="mt-8 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-sage" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (e.target.value === '') fetchDiscovery('');
                  }}
                  placeholder="Search stores, categories, or products (e.g. Wireless Earphones, Shirt, Rice)..."
                  className="w-full rounded-xl border border-beige-border bg-ivory py-3.5 pl-11 pr-4 text-sm text-charcoal shadow-sm focus:border-forest focus:outline-none focus:ring-2 focus:ring-pale-sage"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-forest px-6 py-3.5 text-sm font-semibold text-ivory shadow-sm transition hover:bg-emerald-hover cursor-pointer"
              >
                Search Marketplace
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-muted-sage">
              <span className="inline-flex items-center gap-1">
                <Bot className="h-4 w-4 text-forest" />
                Guest or Registered Customer
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Real-Time Inventory Check
              </span>
              <span className="inline-flex items-center gap-1">
                <Store className="h-4 w-4 text-sage" />
                Owner-Approved Quotations
              </span>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Search Results Section */}
        {data?.searchResults && (
          <section className="rounded-2xl border border-sage/35 bg-ivory p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-charcoal">
                Search Results for "{query}"
              </h2>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  fetchDiscovery('');
                }}
                className="text-xs font-semibold text-forest hover:underline cursor-pointer"
              >
                Clear search
              </button>
            </div>

            {data.searchResults.stores.length === 0 &&
              data.searchResults.products.length === 0 &&
              data.searchResults.categories.length === 0 && (
                <p className="mt-4 text-sm text-muted-sage">
                  No stores, categories, or products matched your search.
                </p>
              )}

            {data.searchResults.stores.length > 0 && (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-sage">
                  Matching Stores
                </h3>
                <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {data.searchResults.stores.map((s) => (
                    <StoreCard key={s.businessId} store={s} categoriesMap={categoriesMap} />
                  ))}
                </div>
              </div>
            )}

            {data.searchResults.products.length > 0 && (
              <div className="mt-6">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-sage">
                  Matching Products Across Stores
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {data.searchResults.products.map((p) => (
                    <Link
                      key={p._id}
                      to={`/store/${p.businessId}`}
                      className="flex items-center justify-between rounded-xl border border-beige-border p-3.5 transition hover:border-sage hover:bg-pale-sage/40"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pale-sage text-forest">
                          <Package className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-charcoal">{p.name}</p>
                          <p className="text-xs text-muted-sage">
                            {p.businessName} · Stock: {p.stock}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-forest">{formatINR(p.price)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Categories */}
        <section>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-charcoal">Browse by Category</h2>
              <p className="text-sm text-muted-sage">
                Select a category to discover verified local stores
              </p>
            </div>
            <Link
              to="/stores"
              className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:text-emerald-hover"
            >
              All Stores <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
            {(data?.categories || []).map((cat) => {
              const IconComp = CATEGORY_ICON_MAP[cat.icon] || Store;
              const colorCls = CATEGORY_COLORS[cat.accentColor] || CATEGORY_COLORS.indigo;
              return (
                <Link
                  key={cat.slug}
                  to={`/categories/${cat.slug}`}
                  className="group flex flex-col items-center rounded-2xl border border-beige-border bg-ivory p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-sage hover:shadow-md"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl border ${colorCls} transition group-hover:scale-105`}
                  >
                    <IconComp className="h-6 w-6" />
                  </div>
                  <h3 className="mt-3 text-xs font-bold text-charcoal group-hover:text-forest">
                    {cat.name}
                  </h3>
                  <span className="mt-1 rounded-full bg-pale-sage/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-sage">
                    {cat.storeCount} {cat.storeCount === 1 ? 'store' : 'stores'}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Featured Stores */}
        <section>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-coral" />
            <h2 className="text-xl font-bold text-charcoal">Featured Stores</h2>
          </div>
          {loading ? (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-48 animate-pulse rounded-2xl bg-pale-sage/70" />
              ))}
            </div>
          ) : (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {(data?.featuredStores || []).map((store) => (
                <StoreCard key={store.businessId} store={store} categoriesMap={categoriesMap} />
              ))}
            </div>
          )}
        </section>

        {/* Popular & Recently Added */}
        <div className="grid gap-10 lg:grid-cols-2">
          <section>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-forest" />
              <h2 className="text-lg font-bold text-charcoal">Popular Stores</h2>
            </div>
            <div className="mt-4 grid gap-4">
              {(data?.popularStores || []).slice(0, 3).map((store) => (
                <StoreCard key={store.businessId} store={store} categoriesMap={categoriesMap} />
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-sage" />
              <h2 className="text-lg font-bold text-charcoal">Recently Added Stores</h2>
            </div>
            <div className="mt-4 grid gap-4">
              {(data?.recentStores || []).slice(0, 3).map((store) => (
                <StoreCard key={store.businessId} store={store} categoriesMap={categoriesMap} />
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
