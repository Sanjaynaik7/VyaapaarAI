import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ArrowRight, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { getStoreInitials, STATUS_BADGE_STYLES } from '../lib/visuals';

export default function StoreCard({ store, categoriesMap = {} }) {
  const StatusIcon =
    store.status === 'open' ? CheckCircle2 : store.status === 'busy' ? Clock : XCircle;

  return (
    <div className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white shadow-sm"
              style={{ backgroundColor: store.brandColor || '#4f46e5' }}
            >
              {getStoreInitials(store.name)}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-600 transition">
                {store.name}
              </h3>
              <p className="flex items-center gap-1 text-xs text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {store.location}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
              STATUS_BADGE_STYLES[store.status] || STATUS_BADGE_STYLES.open
            }`}
          >
            <StatusIcon className="h-3 w-3" />
            {store.status || 'open'}
          </span>
        </div>

        <p className="mt-3 line-clamp-2 text-sm text-slate-600">
          {store.description || store.tagline}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(store.categories || []).map((catSlug) => (
            <span
              key={catSlug}
              className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
            >
              {categoriesMap[catSlug]?.name || catSlug.replace(/-/g, ' ')}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">AI-Assisted Storefront</span>
        <Link
          to={`/store/${store.businessId}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition group-hover:bg-indigo-600"
        >
          View Store
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
