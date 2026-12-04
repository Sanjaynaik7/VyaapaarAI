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
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  }

  const profile = data?.businessProfile || {};
  const advice = data?.advice || {};
  const attr = data?.marketInfoAttribution || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-0.5 text-xs font-bold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              {data?.advisorMode || 'AI Business Advisor'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                data?.isDemoMode ? 'bg-violet-50 text-violet-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {data?.isDemoMode ? 'Demo Mode Engine' : 'Live Gemini Advisor'}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
            Experience-Based AI Business Advisor
          </h1>
          <p className="text-sm text-slate-500">
            Tailored recommendations adapted to your business experience, location, goal, and real store data
          </p>
        </div>

        <Link
          to="/owner/settings"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Settings className="h-3.5 w-3.5" />
          Update Experience / Goal
        </Link>
      </div>

      {/* Business Profile Context Strip */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3 text-xs">
        <div className="flex items-center gap-2.5">
          <Clock className="h-4 w-4 text-indigo-600 shrink-0" />
          <div>
            <p className="text-slate-400 font-semibold uppercase text-[10px]">Experience Level</p>
            <p className="font-bold text-slate-900">{profile.experienceLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Target className="h-4 w-4 text-violet-600 shrink-0" />
          <div>
            <p className="text-slate-400 font-semibold uppercase text-[10px]">Main Goal</p>
            <p className="font-bold text-slate-900">{profile.goalLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <MapPin className="h-4 w-4 text-blue-600 shrink-0" />
          <div>
            <p className="text-slate-400 font-semibold uppercase text-[10px]">Location Context</p>
            <p className="font-bold text-slate-900">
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
          className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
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
      <div className="rounded-2xl gradient-brand p-6 text-white shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-100">
          <Lightbulb className="h-4 w-4" />
          {data?.advisorMode}
        </div>
        <h2 className="mt-2 text-xl font-extrabold">{advice.headline}</h2>
        <p className="mt-2 text-sm text-indigo-50 leading-relaxed">{advice.summary}</p>
      </div>

      {/* Structured Sections */}
      <div className="grid gap-5 lg:grid-cols-2">
        {(advice.sections || []).map((sec, idx) => (
          <div key={idx} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{sec.title}</h3>
              {sec.badge && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                  {sec.badge}
                </span>
              )}
            </div>
            <ul className="space-y-2 text-sm text-slate-700">
              {(sec.points || []).map((pt, pIdx) => (
                <li key={pIdx} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Practical Tips */}
      {advice.practicalTips?.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900">Practical Next Steps for Your Store</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {advice.practicalTips.map((tip, idx) => (
              <div key={idx} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-700">
                <span className="font-bold text-indigo-600">Tip #{idx + 1}:</span> {tip}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Market Information Source & Date Attribution */}
      <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 text-xs text-slate-700 space-y-1">
        <div className="flex items-center gap-1.5 font-bold text-blue-900">
          <Info className="h-4 w-4 text-blue-600" />
          Market Information Source &amp; Transparency
        </div>
        <p>
          <strong>Source:</strong> {attr.source} · <strong>Reference Date:</strong> {attr.date} ·{' '}
          <strong>Season Context:</strong> {attr.season}
        </p>
        <p className="text-slate-600">{attr.note}</p>
      </div>
    </div>
  );
}
