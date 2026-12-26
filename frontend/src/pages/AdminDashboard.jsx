import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Package,
  AlertTriangle,
  Download,
  RefreshCw,
  ShieldAlert,
  Database,
} from 'lucide-react';
import { adminApi, disputesApi } from '../api/endpoints';
import { extractErrorMessage } from '../api/axios';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import StatusBadge from '../components/StatusBadge';
import TrustScoreBadge from '../components/TrustScoreBadge';

export default function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, usersRes, txnRes, dispRes, logRes] = await Promise.all([
        adminApi.dashboard(),
        adminApi.users({ limit: 50 }),
        adminApi.transactions({ limit: 50 }),
        adminApi.disputes({ limit: 50 }),
        adminApi.auditLogs({ limit: 50 }),
      ]);
      setStats(dashRes.data.data);
      setUsers(usersRes.data.data.users || []);
      setTransactions(txnRes.data.data.transactions || []);
      setDisputes(dispRes.data.data.disputes || []);
      setAuditLogs(logRes.data.data.logs || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const downloadBlob = (blob, filename, mime = 'text/csv') => {
    const url = window.URL.createObjectURL(new Blob([blob], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleRunOverdueScan = async () => {
    setError('');
    setSuccess('');
    try {
      const res = await adminApi.triggerOverdueScan();
      const { markedOverdueCount, remindersSentCount } = res.data.data;
      setSuccess(`Overdue scan finished: ${markedOverdueCount} marked overdue, ${remindersSentCount} reminders sent.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleUserStatus = async (userId, nextStatus) => {
    setError('');
    setSuccess('');
    try {
      await adminApi.updateUserStatus(userId, {
        accountStatus: nextStatus,
        reason: `Updated by admin to ${nextStatus}`,
      });
      setSuccess(`User status updated to ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleResolveDispute = async (disputeId, outcome) => {
    setError('');
    setSuccess('');
    try {
      await disputesApi.resolve(disputeId, {
        status: 'RESOLVED',
        outcome,
        resolutionNotes: `Admin resolved dispute with outcome: ${outcome.replace(/_/g, ' ')}.`,
        transactionStatus: 'RETURNED',
      });
      setSuccess('Dispute resolved and trust scores recalculated.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner message="Loading admin console..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ShieldAlert className="h-6 w-6 text-brand-600" />
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Monitor users, overdue transactions, disputes, SQLite registry stats, and immutable audit logs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleRunOverdueScan} className="btn-secondary">
            <RefreshCw className="h-4 w-4" />
            Run Overdue Scan
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await adminApi.exportTransactionsCsv();
                downloadBlob(res.data, 'sharecycle-all-transactions.csv');
              } catch (err) {
                setError(extractErrorMessage(err));
              }
            }}
            className="btn-primary"
          >
            <Download className="h-4 w-4" />
            Export Transactions CSV
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      <ErrorBanner message={success} type="success" onDismiss={() => setSuccess('')} />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        {[
          ['overview', 'Overview'],
          ['users', `Users (${users.length})`],
          ['transactions', `Transactions (${transactions.length})`],
          ['disputes', `Disputes (${disputes.length})`],
          ['audit', `Audit Logs (${auditLogs.length})`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              tab === key
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && stats && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Total Users', stats.users.total, `${stats.users.active} active / ${stats.users.suspended} suspended`, Users],
              ['Listed Items', stats.items.total, `${stats.items.available} available right now`, Package],
              ['Overdue Txns', stats.transactions.overdue, `${stats.transactions.borrowed} currently borrowed`, AlertTriangle],
              ['Open Disputes', stats.disputes.open, `${stats.registry.institutions} verified SQLite institutions`, Database],
            ].map(([label, val, sub, Icon]) => (
              <div key={label} className="card p-5">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-medium">{label}</span>
                  <Icon className="h-5 w-5 text-brand-600" />
                </div>
                <p className="mt-2 text-3xl font-extrabold text-slate-900">{val}</p>
                <p className="mt-1 text-xs text-slate-500">{sub}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="card p-6">
              <h2 className="font-bold text-slate-900">Items by Category</h2>
              <div className="mt-4 space-y-2 text-sm">
                {(stats.items.byCategory || []).map((row) => (
                  <div key={row.category} className="flex justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-700">{row.category}</span>
                    <span className="font-semibold text-slate-900">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="card p-6">
              <h2 className="font-bold text-slate-900">SQLite Registry Summary</h2>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-600">Registered Institutions</dt>
                  <dd className="font-semibold">{stats.registry.institutions}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-600">Departments</dt>
                  <dd className="font-semibold">{stats.registry.departments}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Verified Student Records</dt>
                  <dd className="font-semibold">{stats.registry.verifiedRecords}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Trust</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{u.fullName}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">{u.role}</td>
                  <td className="px-4 py-3"><TrustScoreBadge score={u.trustScore ?? 50} /></td>
                  <td className="px-4 py-3"><StatusBadge status={u.accountStatus} /></td>
                  <td className="px-4 py-3 text-right">
                    {u.role !== 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUserStatus(u._id, u.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')
                        }
                        className="btn-secondary py-1.5 text-xs"
                      >
                        {u.accountStatus === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Borrower</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((t) => (
                <tr key={t._id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{t.item?.title}</td>
                  <td className="px-4 py-3">{t.owner?.fullName}</td>
                  <td className="px-4 py-3">{t.borrower?.fullName}</td>
                  <td className="px-4 py-3">{new Date(t.expectedReturnDate).toLocaleDateString()}</td>
                  <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'disputes' && (
        <div className="space-y-3">
          {disputes.length === 0 ? (
            <div className="card p-8 text-center text-sm text-slate-500">No disputes filed.</div>
          ) : (
            disputes.map((d) => (
              <div key={d._id} className="card p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900">{d.item?.title}</h3>
                    <StatusBadge status={d.status} />
                  </div>
                  <span className="text-xs text-slate-500">{d.reason?.replace(/_/g, ' ')}</span>
                </div>
                <p className="text-sm text-slate-700">{d.description}</p>
                <p className="text-xs text-slate-500">
                  Reporter: {d.reporter?.fullName} • Respondent: {d.respondent?.fullName}
                </p>
                {['OPEN', 'UNDER_REVIEW'].includes(d.status) && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d._id, 'UPHELD_AGAINST_BORROWER')}
                      className="btn-danger py-1.5 text-xs"
                    >
                      Fault: Borrower
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d._id, 'UPHELD_AGAINST_OWNER')}
                      className="btn-danger py-1.5 text-xs"
                    >
                      Fault: Owner
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d._id, 'NO_FAULT')}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      Resolve (No Fault)
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await adminApi.exportAuditLogsCsv();
                  downloadBlob(res.data, 'sharecycle-audit-logs.csv');
                } catch (err) {
                  setError(extractErrorMessage(err));
                }
              }}
              className="btn-secondary py-2"
            >
              <Download className="h-4 w-4" />
              Export Audit Logs CSV
            </button>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Resource</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="px-4 py-2.5 text-slate-500">{new Date(log.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-800">
                      {log.actor?.fullName || log.actorRole}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-brand-700">{log.action}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {log.resourceType} {log.resourceId ? `(${String(log.resourceId).slice(-6)})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
