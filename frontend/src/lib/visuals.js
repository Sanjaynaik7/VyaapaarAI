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
  indigo: 'bg-[#DDE8DF] text-[#1B4332] border-[#C5D8C9]',
  purple: 'bg-[#F8EAE6] text-[#8E4337] border-[#E88B7A]/40',
  emerald: 'bg-emerald-50 text-[#1B4332] border-emerald-200',
  blue: 'bg-[#E6EFEF] text-[#2F5D5B] border-[#C6DADA]',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  pink: 'bg-[#F6E8E4] text-[#9A4B3E] border-[#E88B7A]/40',
  cyan: 'bg-[#EAECE4] text-[#52796F] border-[#D4DACB]',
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
  modified_and_approved: 'bg-[#DDE8DF] text-[#1B4332] border-[#52796F]/30',
  accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  declined: 'bg-[#F7F4EB] text-[#6B7C72] border-[#E2DED3]',
  confirmed: 'bg-blue-50 text-blue-700 border-blue-200',
  packed: 'bg-[#DDE8DF] text-[#1B4332] border-[#52796F]/30',
  shipped: 'bg-[#F8EAE6] text-[#8E4337] border-[#E88B7A]/40',
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};
