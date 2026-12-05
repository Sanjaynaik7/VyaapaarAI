import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, ArrowLeft, Store } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

const EXPERIENCE_OPTIONS = [
  { value: 'planning', label: 'Planning to start a business' },
  { value: 'less_than_6_months', label: 'Less than 6 months' },
  { value: '6_months_to_1_year', label: '6 months–1 year' },
  { value: '1_to_3_years', label: '1–3 years' },
  { value: '3_to_5_years', label: '3–5 years' },
  { value: 'more_than_5_years', label: 'More than 5 years' },
];

const GOAL_OPTIONS = [
  { value: 'increase_sales', label: 'Increase sales' },
  { value: 'improve_inventory', label: 'Improve inventory' },
  { value: 'reduce_expenses', label: 'Reduce expenses' },
  { value: 'find_profitable_products', label: 'Find profitable products' },
  { value: 'expand', label: 'Expand' },
];

export default function OwnerRegisterPage() {
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    ownerName: '',
    email: '',
    password: '',
    businessName: '',
    categories: ['electronics'],
    businessExperience: 'planning',
    country: 'India',
    state: '',
    city: '',
    pinCode: '',
    mainGoal: 'increase_sales',
    phone: '',
    tagline: '',
    description: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) navigate('/owner/dashboard');
  }, [user, navigate]);

  useEffect(() => {
    apiRequest('/api/public/categories', { skipAuth: true })
      .then((res) => setCategories(res.categories || []))
      .catch(() => {});
  }, []);

  const toggleCategory = (slug) => {
    setForm((prev) => {
      const exists = prev.categories.includes(slug);
      if (exists && prev.categories.length === 1) return prev;
      return {
        ...prev,
        categories: exists ? prev.categories.filter((c) => c !== slug) : [...prev.categories, slug],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const derivedLocation = [form.city, form.state, form.country].filter(Boolean).join(', ');
      await register({
        ...form,
        location: derivedLocation || form.country || 'India',
      });
      navigate('/owner/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream py-10 px-4 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link
          to="/owner/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-sage hover:text-forest mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Owner Login
        </Link>

        <div className="rounded-2xl border border-beige-border bg-ivory p-8 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-brand text-coral">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-charcoal">Register Your Business</h1>
              <p className="text-xs text-muted-sage">
                Personalize your AI Business Advisor &amp; isolated owner operations dashboard
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-charcoal">Owner Full Name *</label>
                <input
                  type="text"
                  required
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">Email Address *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-charcoal">Password (min 6) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">Business Name *</label>
                <input
                  type="text"
                  required
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  placeholder="e.g. Sharma Electronics"
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            {/* Business Experience & Main Goal */}
            <div className="rounded-xl border border-sage/30 bg-pale-sage/40 p-4 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-forest">
                Business Experience &amp; Goals (Powers AI Advisor)
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-charcoal">
                    How long have you been running your business? *
                  </label>
                  <select
                    value={form.businessExperience}
                    onChange={(e) => setForm({ ...form, businessExperience: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  >
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-charcoal">
                    Main Business Goal *
                  </label>
                  <select
                    value={form.mainGoal}
                    onChange={(e) => setForm({ ...form, mainGoal: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  >
                    {GOAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Location: Country, State, City, PIN */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-charcoal">Country *</label>
                <input
                  type="text"
                  required
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">State *</label>
                <input
                  type="text"
                  required
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  placeholder="e.g. Karnataka"
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">City *</label>
                <input
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="e.g. Bengaluru"
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">PIN Code (optional)</label>
                <input
                  type="text"
                  value={form.pinCode}
                  onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                  placeholder="e.g. 560001"
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-charcoal">Phone</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98..."
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">Tagline (optional)</label>
                <input
                  type="text"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  placeholder="Quality products with fast delivery"
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal mb-1.5">
                Business Categories (select one or more) *
              </label>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => {
                  const selected = form.categories.includes(c.slug);
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => toggleCategory(c.slug)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                        selected
                          ? 'bg-forest text-ivory'
                          : 'border border-beige-border bg-cream text-muted-sage hover:text-charcoal'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal">Short Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-ivory hover:bg-emerald-hover cursor-pointer"
            >
              <Store className="h-4 w-4" />
              {loading ? 'Creating Business...' : 'Create Store & Open Owner Dashboard'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
