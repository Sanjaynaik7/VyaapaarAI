import React, { useEffect, useState } from 'react';
import { Save, ShieldAlert, Database, Bot, BellOff } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export default function OwnerSettingsPage() {
  const { setBusiness, systemHealth, refreshHealth } = useAuth();
  const [form, setForm] = useState({
    name: '',
    tagline: '',
    description: '',
    location: '',
    address: '',
    phone: '',
    email: '',
    status: 'open',
    manualBenchmarkMinutes: 25,
    categories: [],
  });
  const [allCategories, setAllCategories] = useState([]);
  const [sims, setSims] = useState({
    geminiFailure: false,
    notificationFailure: false,
    dbOutage: false,
  });
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest('/api/owner/settings'),
      apiRequest('/api/public/categories', { skipAuth: true }),
    ])
      .then(([settingsRes, catRes]) => {
        if (settingsRes.business) {
          setForm({
            name: settingsRes.business.name || '',
            tagline: settingsRes.business.tagline || '',
            description: settingsRes.business.description || '',
            location: settingsRes.business.location || '',
            address: settingsRes.business.address || '',
            phone: settingsRes.business.phone || '',
            email: settingsRes.business.email || '',
            status: settingsRes.business.status || 'open',
            manualBenchmarkMinutes: settingsRes.business.manualBenchmarkMinutes || 25,
            categories: settingsRes.business.categories || [],
          });
        }
        setAllCategories(catRes.categories || []);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (systemHealth?.simulations) {
      setSims(systemHealth.simulations);
    }
  }, [systemHealth]);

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

  const handleSave = async (e) => {
    e.preventDefault();
    setSavedMsg('');
    setError('');
    try {
      const res = await apiRequest('/api/owner/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          manualBenchmarkMinutes: Number(form.manualBenchmarkMinutes),
        }),
      });
      setBusiness(res.business);
      setSavedMsg('Business settings updated successfully.');
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleSimulation = async (key) => {
    const nextVal = !sims[key];
    try {
      if (key === 'dbOutage') {
        await apiRequest('/api/system/db-toggle', {
          method: 'POST',
          body: JSON.stringify({ dbOutage: nextVal }),
          skipAuth: true,
        });
      } else {
        await apiRequest('/api/system/simulations', {
          method: 'POST',
          body: JSON.stringify({ [key]: nextVal }),
        });
      }
      setSims((prev) => ({ ...prev, [key]: nextVal }));
      await refreshHealth();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Business Settings</h1>
        <p className="text-sm text-slate-500">
          Configure storefront profile, multi-category tags, and operational benchmarks
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800">
          {savedMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Business Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Store Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="open">Open</option>
              <option value="busy">Busy</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Tagline</label>
          <input
            type="text"
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Description</label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Manual Benchmark (mins/order)
            </label>
            <input
              type="number"
              min="1"
              value={form.manualBenchmarkMinutes}
              onChange={(e) => setForm({ ...form, manualBenchmarkMinutes: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Store Categories</label>
          <div className="flex flex-wrap gap-2">
            {allCategories.map((c) => {
              const selected = form.categories.includes(c.slug);
              return (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => toggleCategory(c.slug)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                    selected
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          Save Settings
        </button>
      </form>

      {/* Error Simulation Console for Hackathon Demo */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-6 space-y-4">
        <div className="flex items-center gap-2 text-amber-900">
          <ShieldAlert className="h-5 w-5 text-amber-600" />
          <h2 className="text-base font-bold">Resilience & Error Recovery Demo Controls</h2>
        </div>
        <p className="text-xs text-slate-600">
          Toggle failure scenarios below to demonstrate safe workflow pausing, state preservation, and recovery without corrupting inventory or orders.
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => toggleSimulation('geminiFailure')}
            className={`flex items-center justify-between rounded-xl border p-3.5 text-left text-xs font-semibold cursor-pointer ${
              sims.geminiFailure
                ? 'border-rose-300 bg-rose-50 text-rose-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <span className="flex items-center gap-2">
              <Bot className="h-4 w-4" />
              Gemini API Failure
            </span>
            <span>{sims.geminiFailure ? 'ACTIVE' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleSimulation('notificationFailure')}
            className={`flex items-center justify-between rounded-xl border p-3.5 text-left text-xs font-semibold cursor-pointer ${
              sims.notificationFailure
                ? 'border-rose-300 bg-rose-50 text-rose-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <span className="flex items-center gap-2">
              <BellOff className="h-4 w-4" />
              Notification Failure
            </span>
            <span>{sims.notificationFailure ? 'ACTIVE' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleSimulation('dbOutage')}
            className={`flex items-center justify-between rounded-xl border p-3.5 text-left text-xs font-semibold cursor-pointer ${
              sims.dbOutage
                ? 'border-rose-300 bg-rose-50 text-rose-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <span className="flex items-center gap-2">
              <Database className="h-4 w-4" />
              DB Connection Outage
            </span>
            <span>{sims.dbOutage ? 'ACTIVE' : 'OFF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
