import React, { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, X, Package } from 'lucide-react';
import { apiRequest, formatINR } from '../../lib/api';

const EMPTY_PRODUCT = {
  name: '',
  sku: '',
  category: '',
  description: '',
  price: '',
  stock: '',
  lowStockThreshold: 5,
  unit: 'piece',
};

export default function OwnerInventoryPage() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_PRODUCT);
  const [error, setError] = useState('');

  const loadProducts = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (filter !== 'all') params.set('filter', filter);
      const res = await apiRequest(`/api/owner/products?${params.toString()}`);
      setProducts(res.products || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, [search, filter]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_PRODUCT);
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditingId(p._id);
    setForm({
      name: p.name,
      sku: p.sku || '',
      category: p.category,
      description: p.description || '',
      price: p.price,
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      unit: p.unit || 'piece',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        stock: Number(form.stock),
        lowStockThreshold: Number(form.lowStockThreshold),
      };
      if (editingId) {
        await apiRequest(`/api/owner/products/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/owner/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadProducts();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this product from your inventory?')) return;
    try {
      await apiRequest(`/api/owner/products/${id}`, { method: 'DELETE' });
      await loadProducts();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-charcoal">Inventory Management</h1>
          <p className="text-sm text-muted-sage">
            Manage products, prices, live stock, and low-stock alert thresholds
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-ivory shadow-sm hover:bg-emerald-hover cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Product
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-sage" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, or category..."
            className="w-full rounded-xl border border-beige-border bg-ivory py-2 pl-9 pr-3 text-sm text-charcoal focus:border-forest focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'All Items' },
            { id: 'available', label: 'Healthy Stock' },
            { id: 'low_stock', label: 'Low Stock' },
            { id: 'out_of_stock', label: 'Out of Stock' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                filter === f.id
                  ? 'bg-forest text-ivory'
                  : 'border border-beige-border bg-ivory text-muted-sage hover:bg-pale-sage/50 hover:text-charcoal'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-beige-border bg-ivory shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-beige-border bg-pale-sage/40 text-xs font-semibold uppercase text-muted-sage">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Threshold</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-beige-border">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-sage">
                    Loading inventory...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-sage">
                    <Package className="mx-auto h-8 w-8 text-muted-sage/50 mb-2" />
                    No products match your filter.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const isOut = p.stock === 0;
                  const isLow = p.stock > 0 && p.stock <= p.lowStockThreshold;
                  return (
                    <tr key={p._id} className="hover:bg-pale-sage/25">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-charcoal">{p.name}</p>
                        {p.sku && <p className="text-xs font-mono text-muted-sage">{p.sku}</p>}
                      </td>
                      <td className="px-4 py-3 text-muted-sage">{p.category}</td>
                      <td className="px-4 py-3 text-right font-semibold text-charcoal">
                        {formatINR(p.price)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-charcoal">
                        {p.stock} <span className="text-xs font-normal text-muted-sage">{p.unit}</span>
                      </td>
                      <td className="px-4 py-3 text-right text-muted-sage">{p.lowStockThreshold}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isOut
                              ? 'bg-rose-50 text-rose-700'
                              : isLow
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'Available'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="rounded-lg border border-beige-border p-1.5 text-charcoal hover:bg-pale-sage/50 cursor-pointer"
                            title="Edit product"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p._id)}
                            className="rounded-lg border border-beige-border p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete product"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-forest-deep/45 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-beige-border bg-ivory p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-beige-border pb-3">
              <h2 className="text-lg font-bold text-charcoal">
                {editingId ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-muted-sage hover:text-charcoal">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-charcoal">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-charcoal">Category *</label>
                  <input
                    type="text"
                    required
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="e.g. Audio & Earphones"
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-charcoal">Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-charcoal">Stock *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-charcoal">Low Threshold *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.lowStockThreshold}
                    onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-charcoal">SKU</label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-charcoal">Unit</label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="piece, kg, box"
                    className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-beige-border bg-ivory px-3 py-2 text-sm text-charcoal focus:border-forest focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-beige-border bg-ivory px-4 py-2 text-sm font-semibold text-charcoal hover:bg-pale-sage/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-ivory hover:bg-emerald-hover"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
