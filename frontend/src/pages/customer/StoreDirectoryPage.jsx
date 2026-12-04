import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Search, Filter, Store } from 'lucide-react';
import CustomerNavbar from '../../components/CustomerNavbar';
import StoreCard from '../../components/StoreCard';
import { apiRequest } from '../../lib/api';

export default function StoreDirectoryPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [stores, setStores] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(slug || 'all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSelectedCategory(slug || 'all');
  }, [slug]);

  useEffect(() => {
    apiRequest('/api/public/categories', { skipAuth: true })
      .then((res) => setCategories(res.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const loadStores = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedCategory && selectedCategory !== 'all') params.set('category', selectedCategory);
        if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter);
        if (searchText.trim()) params.set('q', searchText.trim());
        const res = await apiRequest(`/api/public/stores?${params.toString()}`, { skipAuth: true });
        setStores(res.stores || []);
      } catch {
        setStores([]);
      } finally {
        setLoading(false);
      }
    };
    loadStores();
  }, [selectedCategory, statusFilter, searchText]);

  const categoriesMap = {};
  categories.forEach((c) => {
    categoriesMap[c.slug] = c;
  });

  const activeCategoryObj = categoriesMap[selectedCategory];

  return (
    <div className="min-h-screen bg-slate-50">
      <CustomerNavbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Store Directory
            </span>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              {activeCategoryObj ? activeCategoryObj.name : 'All Registered Businesses'}
            </h1>
            <p className="text-sm text-slate-500">
              {activeCategoryObj?.description ||
                'Choose any store below to browse products and submit an AI-assisted enquiry.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search store or location..."
                className="rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2">
              <Filter className="h-4 w-4 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-transparent text-sm text-slate-700 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open Now</option>
                <option value="busy">Busy</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Pills */}
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate('/stores')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => navigate(`/categories/${cat.slug}`)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                selectedCategory === cat.slug
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat.name} ({cat.storeCount})
            </button>
          ))}
        </div>

        {/* Store Grid */}
        {loading ? (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        ) : stores.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Store className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-800">No stores found</h3>
            <p className="mt-1 text-sm text-slate-500">
              Try switching categories or clearing your search filter.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => (
              <StoreCard key={store.businessId} store={store} categoriesMap={categoriesMap} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
