const STATUS_STYLES = {
  AVAILABLE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  RESERVED: 'bg-amber-100 text-amber-800 border-amber-200',
  BORROWED: 'bg-sky-100 text-sky-800 border-sky-200',
  UNAVAILABLE: 'bg-slate-200 text-slate-700 border-slate-300',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  APPROVED: 'bg-blue-100 text-blue-800 border-blue-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  RETURN_REQUESTED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  RETURNED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  OVERDUE: 'bg-rose-100 text-rose-800 border-rose-200',
  DISPUTED: 'bg-purple-100 text-purple-800 border-purple-200',
  OPEN: 'bg-rose-100 text-rose-800 border-rose-200',
  UNDER_REVIEW: 'bg-amber-100 text-amber-800 border-amber-200',
  RESOLVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  DISMISSED: 'bg-slate-100 text-slate-600 border-slate-200',
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  SUSPENDED: 'bg-rose-100 text-rose-800 border-rose-200',
  DEACTIVATED: 'bg-slate-200 text-slate-700 border-slate-300',
  NEW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  LIKE_NEW: 'bg-teal-50 text-teal-700 border-teal-200',
  GOOD: 'bg-sky-50 text-sky-700 border-sky-200',
  FAIR: 'bg-amber-50 text-amber-700 border-amber-200',
  WORN: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function StatusBadge({ status }) {
  if (!status) return null;
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {String(status).replace(/_/g, ' ')}
    </span>
  );
}
