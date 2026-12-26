import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Clock,
  Inbox,
  CheckCircle2,
  Plus,
  Search,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { usersApi, transactionsApi } from '../api/endpoints';
import { extractErrorMessage } from '../api/axios';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import TrustScoreBadge from '../components/TrustScoreBadge';
import StatusBadge from '../components/StatusBadge';

export default function StudentDashboard() {
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(null);
  const [recentTxns, setRecentTxns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [profileRes, txnsRes] = await Promise.all([
          usersApi.getProfile(),
          transactionsApi.list({ limit: 5 }),
        ]);
        if (!active) return;
        setProfile(profileRes.data.data.user);
        setStats(profileRes.data.data.stats);
        setRecentTxns(txnsRes.data.data.transactions || []);
      } catch (err) {
        if (active) setError(extractErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSpinner message="Loading your dashboard..." />;

  const cards = [
    { label: 'Listed Items', value: stats?.listedItems ?? 0, icon: Package, tone: 'text-emerald-700 bg-emerald-50', to: '/my-items' },
    { label: 'Active Borrowings', value: stats?.activeBorrowings ?? 0, icon: Clock, tone: 'text-sky-700 bg-sky-50', to: '/transactions' },
    {
      label: 'Pending Requests',
      value: (stats?.pendingRequestsReceived ?? 0) + (stats?.pendingRequestsSent ?? 0),
      icon: Inbox,
      tone: 'text-amber-700 bg-amber-50',
      to: '/requests',
    },
    { label: 'Completed Returns', value: stats?.completedTransactions ?? 0, icon: CheckCircle2, tone: 'text-brand-700 bg-brand-50', to: '/transactions?status=RETURNED' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Hello, {profile?.fullName?.split(' ')[0] || 'Student'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span>{profile?.institutionCode || 'Campus Member'}</span>
            {profile?.departmentCode && <span>• {profile.departmentCode}</span>}
            {profile?.isInstitutionVerified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Student
              </span>
            )}
            <TrustScoreBadge score={profile?.trustScore ?? 50} />
          </div>
        </div>
        <div className="flex gap-2.5">
          <Link to="/items" className="btn-secondary">
            <Search className="h-4 w-4" />
            Browse Items
          </Link>
          <Link to="/items/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            List an Item
          </Link>
        </div>
      </div>

      <ErrorBanner message={error} />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, tone, to }) => (
          <Link key={label} to={to} className="card p-5 transition hover:border-brand-300 hover:shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">{label}</span>
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
                <Icon className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-slate-900">{value}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Recent Transactions</h2>
            <Link to="/transactions" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {recentTxns.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No borrowing transactions yet. Browse campus items or list one to get started.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTxns.map((txn) => (
                <div key={txn._id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="font-semibold text-slate-900">{txn.item?.title || 'Item'}</p>
                    <p className="text-xs text-slate-500">
                      Due: {new Date(txn.expectedReturnDate).toLocaleDateString()} •{' '}
                      {String(txn.owner?._id) === String(profile?._id) ? 'Lending' : 'Borrowing'}
                    </p>
                  </div>
                  <StatusBadge status={txn.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">Trust Breakdown</h2>
          <p className="mt-1 text-xs text-slate-500">Computed exclusively by the backend.</p>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 p-4">
            <span className="text-sm font-medium text-slate-600">Current Score</span>
            <TrustScoreBadge score={profile?.trustScore ?? 50} size="lg" />
          </div>
          <dl className="mt-4 space-y-2.5 text-sm">
            {[
              ['Completed Returns', profile?.trustBreakdown?.completedReturns ?? 0],
              ['On-Time Returns', profile?.trustBreakdown?.onTimeReturns ?? 0],
              ['Overdue Records', profile?.trustBreakdown?.overdueCount ?? 0],
              ['Verified Disputes Against', profile?.trustBreakdown?.verifiedDisputesAgainst ?? 0],
              ['Reviews Received', profile?.trustBreakdown?.reviewCount ?? 0],
            ].map(([label, val]) => (
              <div key={label} className="flex justify-between">
                <dt className="text-slate-600">{label}</dt>
                <dd className="font-semibold text-slate-900">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}
