import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Lightbulb,
  Sparkles,
  MapPin,
  Target,
  Clock,
  Info,
  RefreshCw,
  Send,
  CheckCircle2,
  Settings,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

export default function OwnerAdvisorPage() {
  const [data, setData] = useState(null);
  const [focus, setFocus] = useState('');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const loadAdvisor = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/owner/advisor');
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdvisor();
  }, []);

  const handleCustomFocus = async (e) => {
    e.preventDefault();
    setGenerating(true);
    setError('');
    try {
      const res = await apiRequest('/api/owner/advisor', {
        method: 'POST',
        body: JSON.stringify({ focus: focus.trim() }),
      });
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  if (loading && !data) {
    return <div className="h-64 animate-pulse rounded-2xl bg-pale-sage" />;
  }

  const profile = data?.businessProfile || {};
  const advice = data?.advice || {};
  const attr = data?.marketInfoAttribution || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-pale-sage px-3 py-0.5 text-xs font-bold text-forest">
              <Sparkles className="h-3.5 w-3.5 text-coral" />
              {data?.advisorMode || 'AI Business Advisor'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                data?.isDemoMode ? 'bg-coral/15 text-charcoal' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {data?.isDemoMode ? 'Demo Mode Engine' : 'Live Gemini Advisor'}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-charcoal">
            Experience-Based AI Business Advisor
          </h1>
          <p className="text-sm text-muted-sage">
            Tailored recommendations adapted to your business experience, location, goal, and real store data
          </p>
        </div>

        <Link
          to="/owner/settings"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-beige-border bg-ivory px-3.5 py-2 text-xs font-semibold text-charcoal hover:bg-pale-sage/50"
        >
          <Settings className="h-3.5 w-3.5" />
          Update Experience / Goal
        </Link>
      </div>

      {/* Business Profile Context Strip */}
      <div className="grid gap-3 rounded-2xl border border-beige-border bg-ivory p-4 shadow-sm sm:grid-cols-3 text-xs">
        <div className="flex items-center gap-2.5">
          <Clock className="h-4 w-4 text-forest shrink-0" />
          <div>
            <p className="text-muted-sage font-semibold uppercase text-[10px]">Experience Level</p>
            <p className="font-bold text-charcoal">{profile.experienceLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Target className="h-4 w-4 text-coral shrink-0" />
          <div>
            <p className="text-muted-sage font-semibold uppercase text-[10px]">Main Goal</p>
            <p className="font-bold text-charcoal">{profile.goalLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <MapPin className="h-4 w-4 text-sage shrink-0" />
          <div>
            <p className="text-muted-sage font-semibold uppercase text-[10px]">Location Context</p>
            <p className="font-bold text-charcoal">
              {profile.location} {profile.pinCode ? `(${profile.pinCode})` : ''}
            </p>
          </div>
        </div>
      </div>

      {/* Custom Focus Input */}
      <form onSubmit={handleCustomFocus} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          placeholder="Optional: focus on a specific goal (e.g. 'festive season inventory plan' or 'improve profit margin')..."
          className="flex-1 rounded-xl border border-beige-border bg-ivory px-4 py-2.5 text-sm text-charcoal focus:border-forest focus:outline-none"
        />
        <button
          type="submit"
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-emerald-hover disabled:opacity-60 cursor-pointer"
        >
          {generating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {generating ? 'Generating...' : 'Tailor Advice'}
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Executive Summary Banner */}
      <div className="rounded-2xl gradient-brand p-6 text-ivory shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-coral">
          <Lightbulb className="h-4 w-4" />
          {data?.advisorMode}
        </div>
        <h2 className="mt-2 text-xl font-extrabold text-ivory">{advice.headline}</h2>
        <p className="mt-2 text-sm text-cream/90 leading-relaxed">{advice.summary}</p>
      </div>

      {/* Structured Sections */}
      <div className="grid gap-5 lg:grid-cols-2">
        {(advice.sections || []).map((sec, idx) => (
          <div key={idx} className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-charcoal">{sec.title}</h3>
              {sec.badge && (
                <span className="rounded-full bg-pale-sage px-2.5 py-0.5 text-[11px] font-semibold text-forest">
                  {sec.badge}
                </span>
              )}
            </div>
            <ul className="space-y-2 text-sm text-charcoal">
              {(sec.points || []).map((pt, pIdx) => (
                <li key={pIdx} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-sage shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Practical Tips */}
      {advice.practicalTips?.length > 0 && (
        <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <h3 className="text-base font-bold text-charcoal">Practical Next Steps for Your Store</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {advice.practicalTips.map((tip, idx) => (
              <div key={idx} className="rounded-xl border border-beige-border bg-cream/70 p-3.5 text-xs text-charcoal">
                <span className="font-bold text-forest">Tip #{idx + 1}:</span> {tip}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Market Information Source & Date Attribution */}
      <div className="rounded-2xl border border-sage/35 bg-pale-sage/50 p-4 text-xs text-charcoal space-y-1">
        <div className="flex items-center gap-1.5 font-bold text-forest">
          <Info className="h-4 w-4 text-sage" />
          Market Information Source &amp; Transparency
        </div>
        <p>
          <strong>Source:</strong> {attr.source} · <strong>Reference Date:</strong> {attr.date} ·{' '}
          <strong>Season Context:</strong> {attr.season}
        </p>
        <p className="text-muted-sage">{attr.note}</p>
      </div>
    </div>
  );
}
