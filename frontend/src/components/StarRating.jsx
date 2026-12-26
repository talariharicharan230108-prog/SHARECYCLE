import { Star } from 'lucide-react';

export default function StarRating({ value = 0, onChange, readonly = false }) {
  return (
    <div className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readonly}
          onClick={() => onChange && onChange(star)}
          className={readonly ? 'cursor-default' : 'cursor-pointer transition hover:scale-110'}
          aria-label={`Rate ${star} out of 5`}
        >
          <Star
            className={`h-5 w-5 ${
              star <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
            }`}
          />
        </button>
      ))}
    </div>
  );
}
