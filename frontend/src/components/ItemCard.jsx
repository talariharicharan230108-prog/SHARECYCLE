import { Link } from 'react-router-dom';
import { Package, MapPin, Calendar } from 'lucide-react';
import { resolveFileUrl } from '../api/axios';
import StatusBadge from './StatusBadge';
import TrustScoreBadge from './TrustScoreBadge';

export default function ItemCard({ item }) {
  const thumb = item.images?.[0]?.url ? resolveFileUrl(item.images[0].url) : null;

  return (
    <Link
      to={`/items/${item._id}`}
      className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
    >
      <div className="relative h-44 w-full overflow-hidden bg-slate-100">
        {thumb ? (
          <img
            src={thumb}
            alt={item.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-50 to-slate-100 text-brand-600">
            <Package className="h-12 w-12 opacity-60" />
          </div>
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <StatusBadge status={item.status} />
        </div>
        <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-slate-700 shadow-sm">
          Free Borrow
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-medium text-brand-700">{item.category}</span>
          <StatusBadge status={item.condition} />
        </div>

        <h3 className="mt-2 line-clamp-1 text-base font-semibold text-slate-900 group-hover:text-brand-700">
          {item.title}
        </h3>
        <p className="mt-1 line-clamp-2 flex-1 text-sm text-slate-600">{item.description}</p>

        <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{item.pickupLocation || 'Campus pickup'}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Up to {item.maxBorrowDays} days
            </span>
            {item.owner && (
              <span className="inline-flex items-center gap-1.5">
                <span className="truncate font-medium text-slate-700">
                  {item.owner.fullName?.split(' ')[0]}
                </span>
                <TrustScoreBadge score={item.owner.trustScore ?? 50} />
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
