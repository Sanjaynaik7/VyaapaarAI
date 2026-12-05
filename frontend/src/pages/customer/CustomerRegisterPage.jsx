import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, UserPlus, ShoppingBag } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function CustomerRegisterPage() {
  const { customerRegister, customerUser } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    city: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (customerUser) navigate('/customer/dashboard');
  }, [customerUser, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await customerRegister(form);
      navigate('/customer/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/customer/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-sage hover:text-forest mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customer Login
        </Link>

        <div className="rounded-2xl border border-beige-border bg-ivory p-8 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage text-ivory">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-charcoal">Customer Registration</h1>
              <p className="text-xs text-muted-sage">
                Create your account to save enquiries &amp; accept quotations across stores
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-charcoal">Full Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Ananya Verma"
                className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal">Email Address *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal">Password (min 6) *</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-charcoal">Phone / WhatsApp</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98..."
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">City</label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Bengaluru"
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-ivory hover:bg-emerald-hover disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              {loading ? 'Creating Account...' : 'Register & Continue'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
