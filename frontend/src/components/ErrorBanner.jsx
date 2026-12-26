import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export default function ErrorBanner({ message, type = 'error', onDismiss }) {
  if (!message) return null;

  const isSuccess = type === 'success';
  const styles = isSuccess
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : 'border-rose-200 bg-rose-50 text-rose-800';
  const Icon = isSuccess ? CheckCircle2 : AlertCircle;

  return (
    <div className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${styles}`} role="alert">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded p-0.5 hover:bg-black/5"
          aria-label="Dismiss message"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
