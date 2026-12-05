import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, LogIn, ArrowLeft, Store, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

export default function OwnerLoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) navigate('/owner/dashboard');
  }, [user, navigate]);

  useEffect(() => {
    apiRequest('/api/auth/demo-accounts', { skipAuth: true })
      .then((res) => setDemoAccounts(res.accounts || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(email, password);
      navigate('/owner/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (acc) => {
    setLoading(true);
    setError('');
    try {
      await login(acc.email, acc.password);
      navigate('/owner/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-sage hover:text-forest mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Welcome Portal
        </Link>

        <div className="rounded-2xl border border-beige-border bg-ivory p-8 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-brand text-coral">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-charcoal">Business Owner Login</h1>
              <p className="text-xs text-muted-sage">Access your isolated VyapaarAI Copilot dashboard</p>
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
                placeholder="owner@yourbusiness.in"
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
              {loading ? 'Signing in...' : 'Sign In to Dashboard'}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-muted-sage">
            New business on VyapaarAI?{' '}
            <Link to="/owner/register" className="font-semibold text-forest hover:underline">
              Register your store
            </Link>
          </p>
        </div>

        {/* Demo Quick Login */}
        {demoAccounts.length > 0 && (
          <div className="mt-6 rounded-2xl border border-sage/30 bg-pale-sage/60 p-5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
              <KeyRound className="h-3.5 w-3.5" />
              Demo Stores — One-Click Owner Login
            </div>
            <p className="mt-1 text-xs text-muted-sage">
              Test multi-business tenant isolation across the 3 sample stores:
            </p>
            <div className="mt-3 space-y-2">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.businessId}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(acc)}
                  className="flex w-full items-center justify-between rounded-xl border border-beige-border bg-ivory px-3.5 py-2.5 text-left transition hover:border-sage hover:bg-pale-sage/40 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Store className="h-4 w-4 text-forest" />
                    <div>
                      <p className="text-xs font-bold text-charcoal">{acc.businessName}</p>
                      <p className="text-[11px] text-muted-sage">
                        {acc.ownerName} · {acc.category} {acc.experience ? `· ${acc.experience}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-forest px-2.5 py-1 text-[11px] font-semibold text-ivory">
                    Login
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
