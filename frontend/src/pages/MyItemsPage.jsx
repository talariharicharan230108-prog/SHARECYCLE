import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, ToggleLeft, ToggleRight, Package, Eye } from 'lucide-react';
import { itemsApi } from '../api/endpoints';
import { extractErrorMessage, resolveFileUrl } from '../api/axios';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';

export default function MyItemsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await itemsApi.myItems({ limit: 50 });
      setItems(res.data.data.items || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleToggleAvailability = async (item) => {
    setError('');
    setSuccess('');
    setBusyId(item._id);
    try {
      await itemsApi.update(item._id, { isAvailable: !item.isAvailable });
      setSuccess(`Updated availability for "${item.title}".`);
      await loadItems();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Remove "${item.title}" from your listings?`)) return;
    setError('');
    setSuccess('');
    setBusyId(item._id);
    try {
      await itemsApi.remove(item._id);
      setSuccess(`Removed "${item.title}".`);
      setItems((prev) => prev.filter((i) => i._id !== item._id));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Listed Items</h1>
          <p className="text-sm text-slate-600">Manage availability or remove eligible listings you own.</p>
        </div>
        <Link to="/items/new" className="btn-primary">
          <Plus className="h-4 w-4" />
          Add New Item
        </Link>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      <ErrorBanner message={success} type="success" onDismiss={() => setSuccess('')} />

      {loading ? (
        <LoadingSpinner message="Loading your listings..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Package}
          title="You haven't listed any items yet"
          description="List calculators, textbooks, lab kits, or accessories that you'd like to lend to fellow students."
          action={<Link to="/items/new" className="btn-primary"><Plus className="h-4 w-4" /> Add Your First Item</Link>}
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item._id} className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                  {item.images?.[0]?.url ? (
                    <img src={resolveFileUrl(item.images[0].url)} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Package className="h-7 w-7 text-slate-400" />
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">{item.title}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{item.category}</span>
                    <StatusBadge status={item.condition} />
                    <StatusBadge status={item.status} />
                    <span>{item.borrowCount || 0} completed borrows</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/items/${item._id}`} className="btn-secondary py-2">
                  <Eye className="h-4 w-4" />
                  View
                </Link>
                <button
                  type="button"
                  disabled={busyId === item._id || ['RESERVED', 'BORROWED'].includes(item.status)}
                  onClick={() => handleToggleAvailability(item)}
                  className="btn-secondary py-2"
                >
                  {item.isAvailable ? (
                    <>
                      <ToggleRight className="h-4 w-4 text-emerald-600" />
                      Set Unavailable
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="h-4 w-4 text-slate-500" />
                      Set Available
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={busyId === item._id}
                  onClick={() => handleDelete(item)}
                  className="btn-danger py-2"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
