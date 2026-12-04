import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Store,
  ShieldCheck,
  ArrowRight,
  Bot,
  FileText,
  LogIn,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function CustomerNavbar() {
  const { user, customerUser, customerLogout, systemHealth } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isDemoAI = systemHealth?.ai?.isDemoMode;

  const handleCustomerLogout = () => {
    customerLogout();
    navigate('/');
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
            to="/discover"
            className={`transition hover:text-indigo-600 ${
              location.pathname === '/discover' ? 'text-indigo-600 font-semibold' : ''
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
          {customerUser && (
            <Link
              to="/customer/dashboard"
              className={`inline-flex items-center gap-1.5 transition hover:text-blue-600 ${
                location.pathname === '/customer/dashboard' ? 'text-blue-600 font-semibold' : ''
              }`}
            >
              <FileText className="h-4 w-4" />
              My Quotations
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to="/stores"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:hidden"
          >
            <Store className="h-4 w-4 text-indigo-600" />
            Stores
          </Link>

          {customerUser ? (
            <>
              <Link
                to="/customer/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 md:hidden"
              >
                <FileText className="h-3.5 w-3.5" />
                My Quotes
              </Link>
              <button
                type="button"
                onClick={handleCustomerLogout}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                title="Sign out customer account"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          ) : (
            <Link
              to="/customer/login"
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Customer Login</span>
            </Link>
          )}

          <Link
            to={user ? '/owner/dashboard' : '/owner/login'}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{user ? 'Owner Dashboard' : 'Owner Portal'}</span>
            <ArrowRight className="h-3.5 w-3.5 hidden sm:inline" />
          </Link>
        </div>
      </div>
    </header>
  );
}
