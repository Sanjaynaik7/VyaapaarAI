import {
  Cpu,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Sparkles,
  Dumbbell,
  Store,
  Headphones,
  Watch,
  Package,
} from 'lucide-react';

export const CATEGORY_ICON_MAP = {
  Cpu,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Sparkles,
  Dumbbell,
  Store,
};

export const CATEGORY_COLORS = {
  indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
  purple: 'bg-purple-50 text-purple-600 border-purple-100',
  emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  blue: 'bg-blue-50 text-blue-600 border-blue-100',
  amber: 'bg-amber-50 text-amber-600 border-amber-100',
  pink: 'bg-pink-50 text-pink-600 border-pink-100',
  cyan: 'bg-cyan-50 text-cyan-600 border-cyan-100',
};

export function getStoreInitials(name = 'V') {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

export function getProductIcon(category = '', name = '') {
  const txt = `${category} ${name}`.toLowerCase();
  if (txt.includes('earphone') || txt.includes('speaker') || txt.includes('audio') || txt.includes('neckband')) {
    return Headphones;
  }
  if (txt.includes('watch')) return Watch;
  if (txt.includes('charger') || txt.includes('glass') || txt.includes('mobile')) return Smartphone;
  if (txt.includes('shirt') || txt.includes('jeans') || txt.includes('kurta') || txt.includes('sneaker')) return Shirt;
  if (txt.includes('rice') || txt.includes('oil') || txt.includes('honey') || txt.includes('mango') || txt.includes('atta')) {
    return ShoppingBasket;
  }
  return Package;
}

export const STATUS_BADGE_STYLES = {
  open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  busy: 'bg-amber-50 text-amber-700 border-amber-200',
  closed: 'bg-rose-50 text-rose-700 border-rose-200',
  pending_approval: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-blue-50 text-blue-700 border-blue-200',
  modified_and_approved: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  declined: 'bg-slate-100 text-slate-700 border-slate-200',
  confirmed: 'bg-blue-50 text-blue-700 border-blue-200',
  packed: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  shipped: 'bg-purple-50 text-purple-700 border-purple-200',
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};
