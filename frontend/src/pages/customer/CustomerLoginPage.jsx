import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, LogIn, ArrowLeft, ShoppingBag, Compass, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

export default function CustomerLoginPage() {
  const { customerLogin, customerUser, continueAsGuest } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [demoCustomer, setDemoCustomer] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (customerUser) navigate('/customer/dashboard');
  }, [customerUser, navigate]);

  useEffect(() => {
    apiRequest('/api/auth/demo-accounts', { skipAuth: true })
      .then((res) => setDemoCustomer(res.demoCustomer || null))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await customerLogin(email, password);
      navigate('/customer/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    if (!demoCustomer) return;
    setLoading(true);
    setError('');
    try {
      await customerLogin(demoCustomer.email, demoCustomer.password);
      navigate('/customer/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = () => {
    continueAsGuest();
    navigate('/discover');
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-sage hover:text-forest mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Welcome Page
        </Link>

        <div className="rounded-2xl border border-beige-border bg-ivory p-8 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage text-ivory">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-charcoal">Customer Login</h1>
              <p className="text-xs text-muted-sage">
                View your enquiries, quotations &amp; accept store offers
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-charcoal">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2.5 text-sm text-charcoal focus:border-forest focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-charcoal">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3.5 py-2.5 text-sm text-charcoal focus:border-forest focus:outline-none"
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-ivory hover:bg-emerald-hover disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              {loading ? 'Signing in...' : 'Sign In as Customer'}
            </button>
          </form>

          <button
            type="button"
            onClick={handleGuest}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-beige-border bg-cream/60 px-4 py-2.5 text-xs font-semibold text-charcoal hover:bg-pale-sage/50 cursor-pointer"
          >
            <Compass className="h-4 w-4 text-sage" />
            Continue as Guest
          </button>

          <p className="mt-4 text-center text-xs text-muted-sage">
            New customer?{' '}
            <Link to="/customer/register" className="font-semibold text-forest hover:underline">
              Create Customer Account
            </Link>
          </p>
        </div>

        {demoCustomer && (
          <div className="mt-6 rounded-2xl border border-sage/30 bg-pale-sage/60 p-5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
              <KeyRound className="h-3.5 w-3.5" />
              Demo Customer Account
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={handleDemoLogin}
              className="mt-3 flex w-full items-center justify-between rounded-xl border border-beige-border bg-ivory px-3.5 py-2.5 text-left transition hover:border-sage hover:bg-pale-sage/40 cursor-pointer"
            >
              <div>
                <p className="text-xs font-bold text-charcoal">{demoCustomer.name}</p>
                <p className="text-[11px] text-muted-sage">{demoCustomer.email}</p>
              </div>
              <span className="rounded-lg bg-forest px-2.5 py-1 text-[11px] font-semibold text-ivory">
                One-Click Login
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
