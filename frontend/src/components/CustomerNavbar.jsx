import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Sparkles, Store, Search, ShieldCheck, ArrowRight, Bot } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function CustomerNavbar() {
  const { user, systemHealth } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [lookupToken, setLookupToken] = useState('');
  const [showLookup, setShowLookup] = useState(false);

  const isDemoAI = systemHealth?.ai?.isDemoMode;

  const handleLookup = (e) => {
    e.preventDefault();
    const raw = lookupToken.trim();
    if (!raw) return;
    if (raw.includes('/quote/')) {
      navigate(`/quote/${raw.split('/quote/').pop()}`);
    } else if (raw.includes('/track/')) {
      navigate(`/track/${raw.split('/track/').pop()}`);
    } else {
      navigate(`/track/${raw}`);
    }
    setShowLookup(false);
    setLookupToken('');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      {isDemoAI && (
        <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-1.5 text-center text-xs font-medium text-white">
          <span className="inline-flex items-center gap-1.5">
            <Bot className="h-3.5 w-3.5" />
            Demo Mode Active (Simulated AI — configure GEMINI_API_KEY in backend/.env for live Gemini API)
          </span>
        </div>
      )}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-brand text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Vyapaar<span className="text-indigo-600">AI</span>
            </span>
            <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
              From Enquiry to Order
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
          <Link
            to="/"
            className={`transition hover:text-indigo-600 ${
              location.pathname === '/' ? 'text-indigo-600 font-semibold' : ''
            }`}
          >
            Discover
          </Link>
          <Link
            to="/stores"
            className={`transition hover:text-indigo-600 ${
              location.pathname.startsWith('/stores') || location.pathname.startsWith('/categories')
                ? 'text-indigo-600 font-semibold'
                : ''
            }`}
          >
            Browse Stores
          </Link>
          <button
            type="button"
            onClick={() => setShowLookup((v) => !v)}
            className="inline-flex items-center gap-1.5 transition hover:text-indigo-600 cursor-pointer"
          >
            <Search className="h-4 w-4" />
            Track Order / Quote
          </button>
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            to="/stores"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:hidden"
          >
            <Store className="h-4 w-4 text-indigo-600" />
            Stores
          </Link>
          <Link
            to={user ? '/owner/dashboard' : '/owner/login'}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{user ? 'Owner Dashboard' : 'Business Owner Login'}</span>
            <ArrowRight className="h-3.5 w-3.5 hidden sm:inline" />
          </Link>
        </div>
      </div>

      {showLookup && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
          <form onSubmit={handleLookup} className="mx-auto flex max-w-2xl gap-2">
            <input
              type="text"
              value={lookupToken}
              onChange={(e) => setLookupToken(e.target.value)}
              placeholder="Paste your quotation link, tracking link, or tracking token..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Open
            </button>
          </form>
        </div>
      )}
    </header>
  );
}
