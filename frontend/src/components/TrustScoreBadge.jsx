import { ShieldCheck } from 'lucide-react';

export default function TrustScoreBadge({ score = 50, size = 'sm' }) {
  let tone = 'bg-amber-50 text-amber-800 border-amber-200';
  if (score >= 75) tone = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  else if (score < 40) tone = 'bg-rose-50 text-rose-800 border-rose-200';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-semibold ${tone} ${
        size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'
      }`}
      title="Server-calculated ShareCycle Trust Score (0–100)"
    >
      <ShieldCheck className={size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
      {Number(score).toFixed(1)}
    </span>
  );
}
