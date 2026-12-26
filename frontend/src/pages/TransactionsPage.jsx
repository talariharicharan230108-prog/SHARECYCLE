import { useState, useEffect, useCallback } from 'react';
import {
  ArrowRightLeft,
  Download,
  Star,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { transactionsApi, reviewsApi, disputesApi } from '../api/endpoints';
import { extractErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import StarRating from '../components/StarRating';

const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'WORN'];
const DISPUTE_REASONS = [
  'DAMAGED_ITEM',
  'NOT_RETURNED',
  'CONDITION_MISMATCH',
  'LATE_RETURN_CONFLICT',
  'OTHER',
];

export default function TransactionsPage() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Active inline modal state
  const [reviewTarget, setReviewTarget] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const [disputeTarget, setDisputeTarget] = useState(null);
  const [disputeReason, setDisputeReason] = useState('DAMAGED_ITEM');
  const [disputeDesc, setDisputeDesc] = useState('');
  const [disputeFiles, setDisputeFiles] = useState([]);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await transactionsApi.list({ limit: 50 });
      setTransactions(res.data.data.transactions || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const handleTransition = async (txnId, fn, msg) => {
    setError('');
    setSuccess('');
    setBusyId(txnId);
    try {
      await fn();
      setSuccess(msg);
      await loadTransactions();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await transactionsApi.exportCsv();
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'my-sharecycle-transactions.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await reviewsApi.create({ transactionId: reviewTarget._id, rating, comment });
      setSuccess('Review submitted! Trust score recalculated.');
      setReviewTarget(null);
      setComment('');
      setRating(5);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const submitDispute = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const fd = new FormData();
      fd.append('transactionId', disputeTarget._id);
      fd.append('reason', disputeReason);
      fd.append('description', disputeDesc);
      disputeFiles.forEach((f) => fd.append('evidenceImages', f));

      await disputesApi.create(fd);
      setSuccess('Dispute opened and flagged for administrator investigation.');
      setDisputeTarget(null);
      setDisputeDesc('');
      setDisputeFiles([]);
      await loadTransactions();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Transactions</h1>
          <p className="text-sm text-slate-600">
            Track handovers, returns, overdue alerts, reviews, and disputes across your sharing history.
          </p>
        </div>
        <button type="button" onClick={handleExportCsv} className="btn-secondary">
          <Download className="h-4 w-4" />
          Export CSV (Stream)
        </button>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      <ErrorBanner message={success} type="success" onDismiss={() => setSuccess('')} />

      {loading ? (
        <LoadingSpinner message="Loading transactions..." />
      ) : transactions.length === 0 ? (
        <EmptyState
          icon={ArrowRightLeft}
          title="No transactions yet"
          description="Approved borrowing requests automatically create tracked transactions here."
        />
      ) : (
        <div className="space-y-4">
          {transactions.map((txn) => {
            const isOwner = user && String(user._id) === String(txn.owner?._id);
            const isBorrower = user && String(user._id) === String(txn.borrower?._id);
            const defaultCondition = txn.conditionAtHandover || txn.item?.condition || 'GOOD';

            return (
              <div key={txn._id} className="card p-5 space-y-4">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{txn.item?.title || 'Item'}</h3>
                      <StatusBadge status={txn.status} />
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        Role: {isOwner ? 'Owner' : 'Borrower'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">
                      Owner: <strong>{txn.owner?.fullName}</strong> • Borrower:{' '}
                      <strong>{txn.borrower?.fullName}</strong>
                    </p>
                    <p className="text-xs text-slate-500">
                      Window: {new Date(txn.startDate).toLocaleDateString()} →{' '}
                      {new Date(txn.expectedReturnDate).toLocaleDateString()}
                      {txn.actualReturnDate && ` • Returned: ${new Date(txn.actualReturnDate).toLocaleDateString()}`}
                      {txn.conditionAtHandover && ` • Handover: ${txn.conditionAtHandover}`}
                      {txn.conditionAtReturn && ` • Return: ${txn.conditionAtReturn}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {isOwner && txn.status === 'APPROVED' && (
                      <button
                        type="button"
                        disabled={busyId === txn._id}
                        onClick={() =>
                          handleTransition(
                            txn._id,
                            () => transactionsApi.handOver(txn._id, { conditionAtHandover: defaultCondition }),
                            'Handover confirmed! Item is now BORROWED.'
                          )
                        }
                        className="btn-primary py-2"
                      >
                        Confirm Handover
                      </button>
                    )}

                    {isBorrower && ['BORROWED', 'OVERDUE'].includes(txn.status) && (
                      <button
                        type="button"
                        disabled={busyId === txn._id}
                        onClick={() =>
                          handleTransition(
                            txn._id,
                            () => transactionsApi.requestReturn(txn._id, { returnNotes: 'Ready to return item' }),
                            'Return request sent to the owner.'
                          )
                        }
                        className="btn-primary py-2"
                      >
                        Request Return
                      </button>
                    )}

                    {isOwner && ['RETURN_REQUESTED', 'OVERDUE'].includes(txn.status) && (
                      <button
                        type="button"
                        disabled={busyId === txn._id}
                        onClick={() =>
                          handleTransition(
                            txn._id,
                            () => transactionsApi.confirmReturn(txn._id, { conditionAtReturn: defaultCondition }),
                            'Return confirmed! Trust scores updated.'
                          )
                        }
                        className="btn-primary py-2"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Confirm Return
                      </button>
                    )}

                    {txn.status === 'APPROVED' && (isOwner || isBorrower) && (
                      <button
                        type="button"
                        disabled={busyId === txn._id}
                        onClick={() =>
                          handleTransition(
                            txn._id,
                            () => transactionsApi.cancel(txn._id, 'Cancelled prior to handover'),
                            'Transaction cancelled.'
                          )
                        }
                        className="btn-secondary py-2"
                      >
                        Cancel
                      </button>
                    )}

                    {txn.status === 'RETURNED' && (
                      <button
                        type="button"
                        onClick={() => setReviewTarget(txn)}
                        className="btn-secondary py-2"
                      >
                        <Star className="h-4 w-4 text-amber-500" />
                        Leave Review
                      </button>
                    )}

                    {['BORROWED', 'OVERDUE', 'RETURN_REQUESTED', 'RETURNED'].includes(txn.status) && (
                      <button
                        type="button"
                        onClick={() => setDisputeTarget(txn)}
                        className="btn-secondary py-2 text-rose-700 hover:bg-rose-50"
                      >
                        <AlertTriangle className="h-4 w-4" />
                        Raise Dispute
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={submitReview} className="card w-full max-w-md space-y-4 p-6">
            <h2 className="text-lg font-bold text-slate-900">Leave a Review</h2>
            <p className="text-sm text-slate-600">Rate your experience for “{reviewTarget.item?.title}”.</p>
            <div>
              <label className="label-text">Rating</label>
              <StarRating value={rating} onChange={setRating} />
            </div>
            <div>
              <label className="label-text">Comment (optional)</label>
              <textarea
                rows={3}
                maxLength={600}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="input-field"
                placeholder="Share helpful feedback for future students..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewTarget(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={submitDispute} className="card w-full max-w-md space-y-4 p-6">
            <h2 className="text-lg font-bold text-slate-900">Report a Dispute</h2>
            <p className="text-sm text-slate-600">
              Item: <strong>{disputeTarget.item?.title}</strong>
            </p>
            <div>
              <label className="label-text">Reason</label>
              <select
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                className="input-field"
              >
                {DISPUTE_REASONS.map((r) => (
                  <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Details *</label>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={1500}
                value={disputeDesc}
                onChange={(e) => setDisputeDesc(e.target.value)}
                className="input-field"
                placeholder="Describe the issue clearly for admin review..."
              />
            </div>
            <div>
              <label className="label-text">Supporting Images (private, max 4)</label>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setDisputeFiles(Array.from(e.target.files || []).slice(0, 4))}
                className="text-sm text-slate-600"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDisputeTarget(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-danger">
                Submit Dispute
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
