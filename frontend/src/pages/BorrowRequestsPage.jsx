import { useState, useEffect, useCallback } from 'react';
import { Check, X, Inbox } from 'lucide-react';
import { borrowApi } from '../api/endpoints';
import { extractErrorMessage } from '../api/axios';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import StatusBadge from '../components/StatusBadge';
import TrustScoreBadge from '../components/TrustScoreBadge';
import EmptyState from '../components/EmptyState';

export default function BorrowRequestsPage() {
  const [tab, setTab] = useState('received');
  const [received, setReceived] = useState([]);
  const [sent, setSent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [recRes, sentRes] = await Promise.all([
        borrowApi.received({ limit: 50 }),
        borrowApi.sent({ limit: 50 }),
      ]);
      setReceived(recRes.data.data.requests || []);
      setSent(sentRes.data.data.requests || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const performAction = async (id, actionFn, successMsg) => {
    setError('');
    setSuccess('');
    setBusyId(id);
    try {
      await actionFn();
      setSuccess(successMsg);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const list = tab === 'received' ? received : sent;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Borrowing Requests</h1>
        <p className="text-sm text-slate-600">Review incoming requests for your items or track requests you sent.</p>
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        {[
          { key: 'received', label: `Received (${received.length})` },
          { key: 'sent', label: `Sent (${sent.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              tab === t.key
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      <ErrorBanner message={success} type="success" onDismiss={() => setSuccess('')} />

      {loading ? (
        <LoadingSpinner message="Loading borrowing requests..." />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={tab === 'received' ? 'No incoming requests yet' : 'No sent requests yet'}
          description={
            tab === 'received'
              ? 'When classmates request your listed items, they will appear here for approval.'
              : 'Browse campus resources and submit a borrowing request to get started.'
          }
        />
      ) : (
        <div className="space-y-4">
          {list.map((reqItem) => {
            const peer = tab === 'received' ? reqItem.borrower : reqItem.owner;
            return (
              <div key={reqItem._id} className="card p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{reqItem.item?.title || 'Item'}</h3>
                      <StatusBadge status={reqItem.status} />
                    </div>
                    <p className="text-sm text-slate-600">
                      Dates:{' '}
                      <span className="font-medium text-slate-900">
                        {new Date(reqItem.startDate).toLocaleDateString()} →{' '}
                        {new Date(reqItem.endDate).toLocaleDateString()}
                      </span>
                    </p>
                    {peer && (
                      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                        <span>{tab === 'received' ? 'Borrower' : 'Owner'}:</span>
                        <span className="font-semibold text-slate-900">{peer.fullName}</span>
                        <TrustScoreBadge score={peer.trustScore ?? 50} />
                      </div>
                    )}
                    {reqItem.message && (
                      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                        “{reqItem.message}”
                      </p>
                    )}
                    {reqItem.decisionNote && (
                      <p className="text-xs text-slate-500">Decision note: {reqItem.decisionNote}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    {tab === 'received' && reqItem.status === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === reqItem._id}
                          onClick={() =>
                            performAction(
                              reqItem._id,
                              () => borrowApi.approve(reqItem._id, 'Approved via ShareCycle dashboard'),
                              'Request approved! Transaction created under Transactions.'
                            )
                          }
                          className="btn-primary py-2"
                        >
                          <Check className="h-4 w-4" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === reqItem._id}
                          onClick={() =>
                            performAction(
                              reqItem._id,
                              () => borrowApi.reject(reqItem._id, 'Unavailable for those dates'),
                              'Request rejected.'
                            )
                          }
                          className="btn-danger py-2"
                        >
                          <X className="h-4 w-4" />
                          Reject
                        </button>
                      </>
                    )}

                    {tab === 'sent' && reqItem.status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={busyId === reqItem._id}
                        onClick={() =>
                          performAction(
                            reqItem._id,
                            () => borrowApi.cancel(reqItem._id),
                            'Request cancelled.'
                          )
                        }
                        className="btn-secondary py-2"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
