import React, { useEffect, useState, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  Save,
  ShieldAlert,
  Database,
  Bot,
  BellOff,
  Upload,
  Download,
  FileText,
  AlertCircle,
  CheckCircle,
  Loader2,
  X,
  Trash2,
  BarChart3,
  Store,
  DollarSign,
  TrendingUp,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { apiRequest, OWNER_TOKEN_KEY } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export default function OwnerSettingsPage() {
  const { setBusiness, systemHealth, refreshHealth, business } = useAuth();
  const [form, setForm] = useState({
    name: '',
    tagline: '',
    description: '',
    location: '',
    country: 'India',
    state: '',
    city: '',
    pinCode: '',
    businessExperience: '1_to_3_years',
    mainGoal: 'increase_sales',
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

  // Historical Sales State
  const [salesData, setSalesData] = useState({
    stats: null,
    sales: [],
    pagination: null,
    loading: false,
    error: null,
    uploading: false,
    preview: null,
    previewError: null,
    showPreview: false,
  });

  // Determine if historical sales section should be visible
  const showHistoricalSales = business?.businessExperience &&
    !['planning', 'less_than_6_months'].includes(business.businessExperience);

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
            country: settingsRes.business.country || 'India',
            state: settingsRes.business.state || '',
            city: settingsRes.business.city || '',
            pinCode: settingsRes.business.pinCode || '',
            businessExperience: settingsRes.business.businessExperience || '1_to_3_years',
            mainGoal: settingsRes.business.mainGoal || 'increase_sales',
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

  // Historical Sales API Functions
  const fetchSalesStats = useCallback(async () => {
    try {
      const res = await apiRequest('/api/owner/historical-sales/stats');
      setSalesData((prev) => ({ ...prev, stats: res.stats }));
    } catch (err) {
      setSalesData((prev) => ({ ...prev, error: err.message }));
    }
  }, []);

  const fetchSalesList = useCallback(async (page = 1, limit = 20) => {
    setSalesData((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await apiRequest(`/api/owner/historical-sales?page=${page}&limit=${limit}`);
      setSalesData((prev) => ({
        ...prev,
        sales: res.sales,
        pagination: res.pagination,
        loading: false,
      }));
    } catch (err) {
      setSalesData((prev) => ({ ...prev, loading: false, error: err.message }));
    }
  }, []);

  useEffect(() => {
    if (showHistoricalSales) {
      fetchSalesStats();
      fetchSalesList();
    }
  }, [showHistoricalSales, fetchSalesStats, fetchSalesList]);

  const downloadTemplate = async () => {
    try {
      const token = localStorage.getItem(OWNER_TOKEN_KEY);
      const apiBase = import.meta.env.VITE_API_URL || '';
      const res = await fetch(`${apiBase}/api/owner/historical-sales/template`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error('Failed to download template');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'historical_sales_template.csv';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError('Failed to download template');
    }
  };

  const handleFilePreview = async (file) => {
    if (!file) return;
    setSalesData((prev) => ({ ...prev, preview: null, previewError: null, showPreview: true }));

    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      if (jsonData.length === 0) throw new Error('Empty file');

      const headers = Object.keys(jsonData[0]);
      const previewRows = jsonData.slice(0, 5);

      setSalesData((prev) => ({
        ...prev,
        preview: { headers, rows: previewRows, totalRows: jsonData.length, file },
        showPreview: true
      }));
    } catch (err) {
      setSalesData((prev) => ({ ...prev, previewError: err.message, showPreview: true }));
    }
  };

  const handleFileUpload = async (file, confirmed = false) => {
    if (!file) return;

    setSalesData((prev) => ({ ...prev, uploading: true, error: null }));

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await apiRequest('/api/owner/historical-sales/bulk', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });

      setSalesData((prev) => ({ ...prev, uploading: false, showPreview: false, preview: null }));
      setSavedMsg(`Successfully imported ${res.importedCount} sales records${res.failedCount > 0 ? ` (${res.failedCount} failed)` : ''}`);
      fetchSalesStats();
      fetchSalesList();
    } catch (err) {
      setSalesData((prev) => ({ ...prev, uploading: false, error: err.message }));
    }
  };

  const confirmImport = () => {
    if (salesData.preview?.file) {
      handleFileUpload(salesData.preview.file, true);
    }
  };

  const deleteSale = async (id) => {
    if (!confirm('Are you sure you want to delete this sales record?')) return;
    try {
      await apiRequest(`/api/owner/historical-sales/${id}`, { method: 'DELETE' });
      setSavedMsg('Sales record deleted successfully');
      fetchSalesStats();
      fetchSalesList();
    } catch (err) {
      setError(err.message);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
  };

  const formatNumber = (value) => {
    return new Intl.NumberFormat('en-IN').format(value || 0);
  };

  const getExperienceLabel = (exp) => {
    const labels = {
      planning: 'Planning to start a business',
      less_than_6_months: 'Less than 6 months',
      '6_months_to_1_year': '6 months–1 year',
      '1_to_3_years': '1–3 years',
      '3_to_5_years': '3–5 years',
      more_than_5_years: 'More than 5 years',
    };
    return labels[exp] || exp;
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-extrabold text-charcoal">Business Settings</h1>
        <p className="text-sm text-muted-sage">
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

      <form onSubmit={handleSave} className="rounded-2xl border border-beige-border bg-ivory p-6 shadow-sm space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-charcoal">Business Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-charcoal">Store Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            >
              <option value="open">Open</option>
              <option value="busy">Busy</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-charcoal">Tagline</label>
          <input
            type="text"
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-charcoal">Description</label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-charcoal">Business Experience</label>
            <select
              value={form.businessExperience}
              onChange={(e) => setForm({ ...form, businessExperience: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            >
              <option value="planning">Planning to start a business</option>
              <option value="less_than_6_months">Less than 6 months</option>
              <option value="6_months_to_1_year">6 months–1 year</option>
              <option value="1_to_3_years">1–3 years</option>
              <option value="3_to_5_years">3–5 years</option>
              <option value="more_than_5_years">More than 5 years</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-charcoal">Main Business Goal</label>
            <select
              value={form.mainGoal}
              onChange={(e) => setForm({ ...form, mainGoal: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            >
              <option value="increase_sales">Increase sales</option>
              <option value="improve_inventory">Improve inventory</option>
              <option value="reduce_expenses">Reduce expenses</option>
              <option value="find_profitable_products">Find profitable products</option>
              <option value="expand">Expand</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-charcoal">Country</label>
            <input
              type="text"
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-charcoal">State</label>
            <input
              type="text"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-charcoal">City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-charcoal">PIN Code</label>
            <input
              type="text"
              value={form.pinCode}
              onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-charcoal">Storefront Location Label</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-charcoal">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-charcoal">
              Manual Benchmark (mins/order)
            </label>
            <input
              type="number"
              min="1"
              value={form.manualBenchmarkMinutes}
              onChange={(e) => setForm({ ...form, manualBenchmarkMinutes: e.target.value })}
              className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-charcoal mb-1.5">Store Categories</label>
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

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-emerald-hover cursor-pointer"
        >
          <Save className="h-4 w-4" />
          Save Settings
        </button>
      </form>

      {/* Historical Sales Data Section - Conditional Visibility */}
      {showHistoricalSales && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-sage/35 bg-pale-sage/40 p-4">
            <div className="flex items-center gap-2 text-forest">
              <BarChart3 className="h-5 w-5 text-forest" />
              <h2 className="text-base font-bold">Historical Sales Data</h2>
            </div>
            <p className="text-xs text-muted-sage mt-1">
              Upload historical sales data (CSV/Excel) to power AI Demand Forecasting, Business Advisor, and RAG-powered Owner Query Desk.
              Available for businesses with 6+ months of operation.
            </p>
          </div>

          {/* Stats Cards */}
          {salesData.stats && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-beige-border bg-ivory p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-pale-sage">
                    <FileText className="h-4 w-4 text-forest" />
                  </div>
                  <span className="text-xs font-semibold text-muted-sage">Total Records</span>
                </div>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">{formatNumber(salesData.stats.totalRecords)}</p>
              </div>
              <div className="rounded-xl border border-beige-border bg-ivory p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100">
                    <DollarSign className="h-4 w-4 text-emerald-700" />
                  </div>
                  <span className="text-xs font-semibold text-muted-sage">Total Revenue</span>
                </div>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">{formatCurrency(salesData.stats.totalRevenue)}</p>
              </div>
              <div className="rounded-xl border border-beige-border bg-ivory p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100">
                    <TrendingUp className="h-4 w-4 text-amber-700" />
                  </div>
                  <span className="text-xs font-semibold text-muted-sage">Gross Profit</span>
                </div>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">{formatCurrency(salesData.stats.grossProfit)}</p>
              </div>
              <div className="rounded-xl border border-beige-border bg-ivory p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-coral/20">
                    <Store className="h-4 w-4 text-charcoal" />
                  </div>
                  <span className="text-xs font-semibold text-muted-sage">Profit Margin</span>
                </div>
                <p className="mt-1 text-2xl font-extrabold text-charcoal">{salesData.stats.profitMargin?.toFixed(1) || 0}%</p>
              </div>
            </div>
          )}

          {/* Upload Area */}
          <div className="rounded-2xl border border-beige-border bg-ivory p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-charcoal">Upload Historical Sales Data</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={downloadTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-beige-border px-3 py-1.5 text-xs font-semibold text-charcoal hover:bg-pale-sage/40 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Template
                </button>
              </div>
            </div>

            <p className="text-xs text-muted-sage">
              Supports CSV, XLSX, and XLS files. Columns: date, product_name, sku, quantity, unit_price, purchase_cost,
              customer_name, customer_phone, customer_category, store_id, notes
            </p>

            {salesData.showPreview && salesData.preview ? (
              /* Preview Mode */
              <div className="space-y-3">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-800">Preview: {salesData.preview.totalRows} records detected</span>
                    <button
                      type="button"
                      onClick={() => setSalesData((prev) => ({ ...prev, showPreview: false, preview: null, previewError: null }))}
                      className="text-amber-600 hover:text-amber-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {salesData.previewError && (
                    <p className="text-xs text-rose-600 mt-1">{salesData.previewError}</p>
                  )}
                </div>

                {salesData.preview.rows.length > 0 && (
                  <div className="rounded-lg border border-beige-border overflow-hidden max-h-64 overflow-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-pale-sage/40">
                        <tr>
                          {salesData.preview.headers.map((h) => (
                            <th key={h} className="px-2 py-1.5 text-left font-semibold text-charcoal border-b border-beige-border">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {salesData.preview.rows.map((row, i) => (
                          <tr key={i} className="border-b border-beige-border hover:bg-pale-sage/25">
                            {salesData.preview.headers.map((h) => (
                              <td key={h} className="px-2 py-1.5 text-muted-sage">{row[h] || ''}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={confirmImport}
                    disabled={salesData.uploading || salesData.previewError}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-ivory hover:bg-emerald-hover cursor-pointer disabled:opacity-50"
                  >
                    {salesData.uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                    {salesData.uploading ? 'Importing...' : 'Confirm Import'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSalesData((prev) => ({ ...prev, showPreview: false, preview: null, previewError: null }))}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-beige-border px-4 py-2 text-sm font-semibold text-charcoal hover:bg-pale-sage/40 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              /* Upload Drop Zone */
              <div
                className={`relative rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                  salesData.uploading
                    ? 'border-forest bg-pale-sage/50'
                    : 'border-beige-border hover:border-sage hover:bg-pale-sage/25'
                }`}
              >
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => handleFilePreview(e.target.files[0])}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  disabled={salesData.uploading}
                />
                <div className="relative">
                  <Upload className="mx-auto h-10 w-10 text-muted-sage" />
                  <p className="mt-3 text-sm font-medium text-charcoal">Drag & drop or click to select CSV/Excel file</p>
                  <p className="text-xs text-muted-sage mt-1">Max 5MB • CSV, XLSX, XLS formats</p>
                </div>
                {salesData.uploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-ivory/85 rounded-xl">
                    <div className="text-center">
                      <Loader2 className="mx-auto h-8 w-8 animate-spin text-forest" />
                      <p className="mt-2 text-sm font-medium text-charcoal">Processing file...</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {salesData.error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 flex items-center gap-2 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{salesData.error}</span>
                <button
                  type="button"
                  onClick={() => setSalesData((prev) => ({ ...prev, error: null }))}
                  className="ml-auto text-rose-500 hover:text-rose-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Sales History Table */}
          {salesData.sales.length > 0 && (
            <div className="rounded-2xl border border-beige-border bg-ivory shadow-sm overflow-hidden">
              <div className="border-b border-beige-border px-4 py-3">
                <h3 className="text-sm font-bold text-charcoal">Sales Records ({salesData.pagination?.total || salesData.sales.length} total)</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-pale-sage/40">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-charcoal border-b border-beige-border">Date</th>
                      <th className="px-3 py-2 text-left font-semibold text-charcoal border-b border-beige-border">Product</th>
                      <th className="px-3 py-2 text-left font-semibold text-charcoal border-b border-beige-border">SKU</th>
                      <th className="px-3 py-2 text-left font-semibold text-charcoal border-b border-beige-border">Category</th>
                      <th className="px-3 py-2 text-left font-semibold text-charcoal border-b border-beige-border">Store</th>
                      <th className="px-3 py-2 text-right font-semibold text-charcoal border-b border-beige-border">Qty</th>
                      <th className="px-3 py-2 text-right font-semibold text-charcoal border-b border-beige-border">Unit Price</th>
                      <th className="px-3 py-2 text-right font-semibold text-charcoal border-b border-beige-border">Revenue</th>
                      <th className="px-3 py-2 text-right font-semibold text-charcoal border-b border-beige-border">Profit</th>
                      <th className="px-3 py-2 text-left font-semibold text-charcoal border-b border-beige-border">Source</th>
                      <th className="px-3 py-2 text-center font-semibold text-charcoal border-b border-beige-border">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesData.sales.map((sale) => (
                      <tr key={sale._id} className="border-b border-beige-border hover:bg-pale-sage/25">
                        <td className="px-3 py-2 text-muted-sage">{new Date(sale.saleDate).toLocaleDateString('en-IN')}</td>
                        <td className="px-3 py-2 text-charcoal font-medium">{sale.productName}</td>
                        <td className="px-3 py-2 text-muted-sage font-mono text-xs">{sale.sku || '-'}</td>
                        <td className="px-3 py-2 text-muted-sage">{sale.productCategory || '-'}</td>
                        <td className="px-3 py-2 text-muted-sage">{sale.storeId || 'main'}</td>
                        <td className="px-3 py-2 text-right text-muted-sage">{formatNumber(sale.quantity)}</td>
                        <td className="px-3 py-2 text-right text-muted-sage">{formatCurrency(sale.unitPrice)}</td>
                        <td className="px-3 py-2 text-right text-charcoal font-medium">{formatCurrency(sale.totalAmount)}</td>
                        <td className="px-3 py-2 text-right text-emerald-700 font-medium">
                          {formatCurrency(Math.round((sale.totalAmount - (sale.totalCost || 0)) * 100) / 100)}
                        </td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                            sale.source === 'csv' ? 'bg-amber-100 text-amber-800' :
                            sale.source === 'pos' ? 'bg-pale-sage text-forest' :
                            'bg-cream text-muted-sage'
                          }`}>
                            {sale.source}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => deleteSale(sale._id)}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {salesData.pagination && salesData.pagination.totalPages > 1 && (
                <div className="border-t border-beige-border px-4 py-3 flex items-center justify-between">
                  <span className="text-xs text-muted-sage">
                    Page {salesData.pagination.page} of {salesData.pagination.totalPages}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => fetchSalesList(salesData.pagination.page - 1)}
                      disabled={!salesData.pagination.hasPrev || salesData.loading}
                      className="rounded-lg border border-beige-border px-2.5 py-1.5 text-xs font-semibold text-charcoal hover:bg-pale-sage/40 disabled:opacity-50 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() => fetchSalesList(salesData.pagination.page + 1)}
                      disabled={!salesData.pagination.hasNext || salesData.loading}
                      className="rounded-lg border border-beige-border px-2.5 py-1.5 text-xs font-semibold text-charcoal hover:bg-pale-sage/40 disabled:opacity-50 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {salesData.stats && salesData.sales.length === 0 && !salesData.loading && (
            <div className="rounded-2xl border border-beige-border bg-ivory p-8 text-center">
              <FileText className="mx-auto h-12 w-12 text-muted-sage/50" />
              <p className="mt-3 text-sm text-muted-sage">No sales records found. Upload your historical data to get started.</p>
            </div>
          )}
        </div>
      )}

      {/* Show message when historical sales is not available */}
      {!showHistoricalSales && (
        <div className="rounded-2xl border border-beige-border bg-ivory/80 p-6 text-center">
          <BarChart3 className="mx-auto h-10 w-10 text-muted-sage/50" />
          <h3 className="mt-3 text-sm font-semibold text-charcoal">Historical Sales Data</h3>
          <p className="mt-1 text-xs text-muted-sage">
            This feature is available for businesses with 6+ months of operation.
            Your current experience level: <strong className="text-charcoal">{getExperienceLabel(form.businessExperience)}</strong>.
          </p>
          <p className="mt-2 text-xs text-muted-sage">
            Update your Business Experience in the settings above to unlock historical sales tracking,
            AI Demand Forecasting, and RAG-powered business intelligence.
          </p>
        </div>
      )}

      {/* Error Simulation Console for Hackathon Demo */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-6 space-y-4">
        <div className="flex items-center gap-2 text-amber-900">
          <ShieldAlert className="h-5 w-5 text-amber-600" />
          <h2 className="text-base font-bold">Resilience & Error Recovery Demo Controls</h2>
        </div>
        <p className="text-xs text-muted-sage">
          Toggle failure scenarios below to demonstrate safe workflow pausing, state preservation, and recovery without corrupting inventory or orders.
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => toggleSimulation('geminiFailure')}
            className={`flex items-center justify-between rounded-xl border p-3.5 text-left text-xs font-semibold cursor-pointer ${
              sims.geminiFailure
                ? 'border-rose-300 bg-rose-50 text-rose-800'
                : 'border-beige-border bg-ivory text-charcoal hover:bg-pale-sage/40'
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
                : 'border-beige-border bg-ivory text-charcoal hover:bg-pale-sage/40'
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
                : 'border-beige-border bg-ivory text-charcoal hover:bg-pale-sage/40'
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
