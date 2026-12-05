import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ShoppingBag,
  ShieldCheck,
  ArrowRight,
  UserPlus,
  LogIn,
  Compass,
  Bot,
  BarChart3,
  Database,
  CheckCircle2,
  Store,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function WelcomePage() {
  const { user, customerUser, systemHealth, continueAsGuest } = useAuth();
  const navigate = useNavigate();
  const isDemoAI = systemHealth?.ai?.isDemoMode;

  const handleGuest = () => {
    continueAsGuest();
    navigate('/discover');
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-beige-border bg-ivory/95 backdrop-blur">
        {isDemoAI && (
          <div className="bg-forest-deep px-4 py-1.5 text-center text-xs font-medium text-cream">
            <span className="inline-flex items-center gap-1.5">
              <Bot className="h-3.5 w-3.5 text-coral" />
              Demo AI Mode Active (Configure GEMINI_API_KEY &amp; MONGODB_URI in backend/.env for live Gemini + Atlas Vector Search)
            </span>
          </div>
        )}
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-brand text-coral shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight text-charcoal">
                Vyapaar<span className="text-sage">AI</span>
              </span>
              <p className="text-[11px] font-medium text-muted-sage">
                Agentic AI Operations Copilot
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {customerUser && (
              <Link
                to="/customer/dashboard"
                className="rounded-xl border border-sage/30 bg-pale-sage px-3.5 py-2 text-xs font-semibold text-forest hover:bg-pale-sage/80"
              >
                Customer Portal ({customerUser.name.split(' ')[0]})
              </Link>
            )}
            {user && (
              <Link
                to="/owner/dashboard"
                className="rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-ivory hover:bg-emerald-hover"
              >
                Owner Dashboard
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Hero + Two Portals */}
      <main className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-pale-sage/35 via-cream to-ivory pointer-events-none" />
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sage/30 bg-pale-sage px-3.5 py-1 text-xs font-semibold text-forest">
              <Sparkles className="h-3.5 w-3.5 text-coral" />
              Multi-Store Agentic AI Platform for Indian Businesses
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-charcoal sm:text-5xl">
              Welcome to{' '}
              <span className="text-forest">
                VyapaarAI
              </span>
            </h1>
            <p className="mt-4 text-base text-muted-sage sm:text-lg">
              Choose your portal below. Customers can explore verified local stores and request AI-assisted quotations, while Business Owners manage operations, inventory forecasting, RAG intelligence, and approvals.
            </p>
          </div>

          {/* Two Clearly Separated Portal Cards */}
          <div className="mt-10 grid gap-8 lg:grid-cols-2">
            {/* Customer Card */}
            <div className="flex flex-col justify-between rounded-3xl border border-beige-border bg-ivory p-8 shadow-sm transition hover:shadow-md">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pale-sage text-forest border border-sage/25">
                    <ShoppingBag className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-pale-sage px-3 py-1 text-xs font-bold text-forest">
                    For Shoppers &amp; Buyers
                  </span>
                </div>

                <h2 className="mt-5 text-2xl font-extrabold text-charcoal">Customer Portal</h2>
                <p className="mt-2 text-sm text-muted-sage">
                  Browse multi-category stores (Electronics, Clothing, Grocery), submit natural-language enquiries, view owner-approved quotations, and accept orders.
                </p>

                <ul className="mt-5 space-y-2.5 text-sm text-charcoal">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-sage shrink-0" />
                    Browse independent stores by category &amp; product availability
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-sage shrink-0" />
                    Submit plain-English enquiries &amp; receive itemized quotations
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-sage shrink-0" />
                    Sign in to manage all your quotations, or continue as a Guest
                  </li>
                </ul>
              </div>

              <div className="mt-8 space-y-3 border-t border-beige-border pt-6">
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    to={customerUser ? '/customer/dashboard' : '/customer/login'}
                    className="flex items-center justify-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-ivory shadow-sm transition hover:bg-emerald-hover"
                  >
                    <LogIn className="h-4 w-4" />
                    {customerUser ? 'Open My Portal' : 'Customer Login'}
                  </Link>
                  <Link
                    to="/customer/register"
                    className="flex items-center justify-center gap-2 rounded-xl border border-sage/30 bg-pale-sage/70 px-4 py-3 text-sm font-semibold text-forest transition hover:bg-pale-sage"
                  >
                    <UserPlus className="h-4 w-4" />
                    Register
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={handleGuest}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-beige-border bg-cream/60 px-4 py-2.5 text-sm font-semibold text-charcoal transition hover:bg-pale-sage/50 cursor-pointer"
                >
                  <Compass className="h-4 w-4 text-sage" />
                  Continue as Guest &amp; Browse Stores
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Business Owner Card */}
            <div className="flex flex-col justify-between rounded-3xl border border-sage/40 bg-ivory p-8 shadow-sm transition hover:shadow-md relative overflow-hidden">
              <div className="absolute top-0 right-0 h-24 w-24 rounded-bl-full bg-gradient-to-br from-coral/20 to-pale-sage/60 pointer-events-none" />
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl gradient-brand text-coral shadow-sm">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-coral/15 border border-coral/35 px-3 py-1 text-xs font-bold text-charcoal">
                    For Store Owners &amp; Operators
                  </span>
                </div>

                <h2 className="mt-5 text-2xl font-extrabold text-charcoal">Business Owner Portal</h2>
                <p className="mt-2 text-sm text-muted-sage">
                  Run your isolated store workspace with multi-agent automation, owner approval gates, Moving Average inventory intelligence, Atlas Vector Search RAG, and experience-based advice.
                </p>

                <ul className="mt-5 space-y-2.5 text-sm text-charcoal">
                  <li className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-forest shrink-0" />
                    AI Inventory Insights, Moving Average forecasting &amp; Analytics
                  </li>
                  <li className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-sage shrink-0" />
                    Owner Query Desk powered by MongoDB + Atlas Vector Search RAG
                  </li>
                  <li className="flex items-center gap-2">
                    <Store className="h-4 w-4 text-forest shrink-0" />
                    Strict approval workflow &amp; real-time Socket.IO AI Activity Centre
                  </li>
                </ul>
              </div>

              <div className="mt-8 space-y-3 border-t border-beige-border pt-6">
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    to={user ? '/owner/dashboard' : '/owner/login'}
                    className="flex items-center justify-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-ivory shadow-sm transition hover:bg-emerald-hover"
                  >
                    <LogIn className="h-4 w-4" />
                    {user ? 'Owner Dashboard' : 'Owner Login'}
                  </Link>
                  <Link
                    to="/owner/register"
                    className="flex items-center justify-center gap-2 rounded-xl border border-sage/30 bg-pale-sage/70 px-4 py-3 text-sm font-semibold text-forest transition hover:bg-pale-sage"
                  >
                    <Store className="h-4 w-4" />
                    Register Business
                  </Link>
                </div>

                <p className="text-center text-xs text-muted-sage">
                  Demo stores included for ABC Mobile Store, Fashion Hub &amp; Fresh Mart
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
