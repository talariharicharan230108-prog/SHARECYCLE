import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, MapPin, Package, ShieldCheck, Send } from 'lucide-react';
import { itemsApi, borrowApi } from '../api/endpoints';
import { resolveFileUrl, extractErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import StatusBadge from '../components/StatusBadge';
import TrustScoreBadge from '../components/TrustScoreBadge';

export default function ItemDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [item, setItem] = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const today = new Date().toISOString().split('T')[0];
  const defaultEnd = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoading(true);
    itemsApi
      .getById(id)
      .then((res) => setItem(res.data.data.item))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [id]);

  const handleRequestBorrow = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await borrowApi.create({ itemId: item._id, startDate, endDate, message });
      setSuccess('Borrowing request submitted! Track approval status on the Requests page.');
      setMessage('');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner message="Loading item details..." />;
  if (!item) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error || 'Item not found'} />
        <Link to="/items" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" /> Back to items
        </Link>
      </div>
    );
  }

  const isOwner = user && String(user._id) === String(item.owner?._id);
  const images = item.images || [];
  const mainImg = images[activeImage]?.url ? resolveFileUrl(images[activeImage].url) : null;

  return (
    <div className="space-y-6">
      <Link to="/items" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Back to browse
      </Link>

      <div className="grid gap-8 lg:grid-cols-5">
        {/* Images */}
        <div className="space-y-3 lg:col-span-3">
          <div className="card overflow-hidden">
            <div className="flex h-80 items-center justify-center bg-slate-100 sm:h-96">
              {mainImg ? (
                <img src={mainImg} alt={item.title} className="h-full w-full object-contain" />
              ) : (
                <Package className="h-20 w-20 text-slate-300" />
              )}
            </div>
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {images.map((img, idx) => (
                <button
                  key={img.filename}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                    idx === activeImage ? 'border-brand-600' : 'border-transparent'
                  }`}
                >
                  <img src={resolveFileUrl(img.url)} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          <div className="card p-6">
            <h2 className="text-lg font-bold text-slate-900">Description</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {item.description}
            </p>
            {item.tags?.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {item.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Details + Borrow Form */}
        <div className="space-y-5 lg:col-span-2">
          <div className="card p-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={item.status} />
              <StatusBadge status={item.condition} />
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                {item.category}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-bold text-slate-900">{item.title}</h1>

            <div className="mt-4 space-y-2 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-slate-400" />
                <span>{item.pickupLocation || 'Campus pickup'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-slate-400" />
                <span>Maximum borrow duration: {item.maxBorrowDays} days</span>
              </div>
            </div>

            {item.owner && (
              <div className="mt-5 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <div>
                  <p className="text-xs font-medium text-slate-500">Listed by</p>
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                    {item.owner.fullName}
                    {item.owner.isInstitutionVerified && (
                      <ShieldCheck className="h-4 w-4 text-emerald-600" title="Verified Student" />
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[item.owner.institutionCode, item.owner.departmentCode].filter(Boolean).join(' • ')}
                  </p>
                </div>
                <TrustScoreBadge score={item.owner.trustScore ?? 50} size="lg" />
              </div>
            )}
          </div>

          {item.bookedRanges?.length > 0 && (
            <div className="card p-5">
              <h3 className="text-sm font-bold text-slate-900">Already Reserved Dates</h3>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                {item.bookedRanges.map((r, i) => (
                  <li key={i} className="flex items-center justify-between rounded bg-amber-50 px-2.5 py-1.5">
                    <span>
                      {new Date(r.startDate).toLocaleDateString()} → {new Date(r.endDate).toLocaleDateString()}
                    </span>
                    <StatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card p-6">
            <h2 className="text-lg font-bold text-slate-900">Request to Borrow (Free)</h2>
            <div className="mt-3 space-y-2">
              <ErrorBanner message={error} onDismiss={() => setError('')} />
              <ErrorBanner message={success} type="success" onDismiss={() => setSuccess('')} />
            </div>

            {isOwner ? (
              <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                This is your listing. You can manage it from{' '}
                <Link to="/my-items" className="font-semibold text-brand-700 hover:underline">
                  My Listings
                </Link>
                .
              </div>
            ) : (
              <form onSubmit={handleRequestBorrow} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label-text" htmlFor="startDate">Start Date</label>
                    <input
                      id="startDate"
                      type="date"
                      min={today}
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor="endDate">Return Date</label>
                    <input
                      id="endDate"
                      type="date"
                      min={startDate || today}
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="input-field"
                    />
                  </div>
                </div>
                <div>
                  <label className="label-text" htmlFor="message">Message to owner (optional)</label>
                  <textarea
                    id="message"
                    rows={3}
                    maxLength={500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Briefly mention why you need it and preferred pickup time..."
                    className="input-field"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting || item.status === 'UNAVAILABLE'}
                  className="btn-primary w-full py-3"
                >
                  <Send className="h-4 w-4" />
                  {!isAuthenticated
                    ? 'Sign in to Request'
                    : submitting
                    ? 'Submitting...'
                    : 'Submit Borrowing Request'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
