import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, SlidersHorizontal, Plus, Package } from 'lucide-react';
import { itemsApi } from '../api/endpoints';
import { extractErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import ItemCard from '../components/ItemCard';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';

const CATEGORIES = [
  'Books',
  'Electronics',
  'Academic Equipment',
  'Sports Equipment',
  'Accessories',
  'Other',
];

const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'WORN'];

export default function BrowseItemsPage() {
  const { isAuthenticated } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    category: searchParams.get('category') || '',
    condition: searchParams.get('condition') || '',
    available: searchParams.get('available') || '',
    sort: searchParams.get('sort') || 'newest',
    page: Number(searchParams.get('page')) || 1,
  });

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchItems = useCallback(async (activeFilters) => {
    setLoading(true);
    setError('');
    try {
      const params = Object.fromEntries(
        Object.entries(activeFilters).filter(([, v]) => v !== '' && v !== null && v !== undefined)
      );
      const res = await itemsApi.list({ ...params, limit: 12 });
      setItems(res.data.data.items || []);
      setPagination(res.data.meta || null);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems(filters);
    const cleanParams = {};
    Object.entries(filters).forEach(([k, v]) => {
      if (v && !(k === 'page' && v === 1) && !(k === 'sort' && v === 'newest')) {
        cleanParams[k] = String(v);
      }
    });
    setSearchParams(cleanParams, { replace: true });
  }, [filters, fetchItems, setSearchParams]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: key === 'page' ? value : 1 }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Browse Shared Resources</h1>
          <p className="text-sm text-slate-600">Discover items available for free peer-to-peer borrowing on campus.</p>
        </div>
        {isAuthenticated && (
          <Link to="/items/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            Add Item
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="grid gap-3 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search calculators, textbooks, Arduino..."
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="input-field pl-9"
            />
          </div>

          <select
            value={filters.category}
            onChange={(e) => updateFilter('category', e.target.value)}
            className="input-field"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={filters.condition}
            onChange={(e) => updateFilter('condition', e.target.value)}
            className="input-field"
          >
            <option value="">Any Condition</option>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>{c.replace('_', ' ')}</option>
            ))}
          </select>

          <select
            value={filters.sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            className="input-field"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="popular">Most Borrowed</option>
            <option value="title_asc">Title A–Z</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={filters.available === 'true'}
              onChange={(e) => updateFilter('available', e.target.checked ? 'true' : '')}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Show available items only
          </label>
          <button
            type="button"
            onClick={() => setFilters({ search: '', category: '', condition: '', available: '', sort: 'newest', page: 1 })}
            className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>
      </div>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingSpinner message="Searching campus resources..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No matching items found"
          description="Try broadening your search or filters, or be the first to share a resource in this category."
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => (
              <ItemCard key={item._id} item={item} />
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={!pagination.hasPrevPage}
                onClick={() => updateFilter('page', filters.page - 1)}
                className="btn-secondary"
              >
                Previous
              </button>
              <span className="text-sm font-medium text-slate-600">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
              </span>
              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() => updateFilter('page', filters.page + 1)}
                className="btn-secondary"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
