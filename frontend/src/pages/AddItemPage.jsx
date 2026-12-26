import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, Plus } from 'lucide-react';
import { itemsApi } from '../api/endpoints';
import { extractErrorMessage } from '../api/axios';
import ErrorBanner from '../components/ErrorBanner';

const CATEGORIES = [
  'Books',
  'Electronics',
  'Academic Equipment',
  'Sports Equipment',
  'Accessories',
  'Other',
];

const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'WORN'];

export default function AddItemPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Academic Equipment',
    condition: 'GOOD',
    pickupLocation: '',
    maxBorrowDays: '14',
    tags: '',
  });
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleFiles = (e) => {
    const selected = Array.from(e.target.files || []).slice(0, 5);
    setFiles(selected);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== '') fd.append(k, v);
      });
      files.forEach((f) => fd.append('images', f));

      const res = await itemsApi.create(fd);
      const created = res.data?.data?.item;
      navigate(created?._id ? `/items/${created._id}` : '/my-items');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">List a Resource for Free Borrowing</h1>
        <p className="text-sm text-slate-600">Help fellow students save money by sharing items you rarely use.</p>
      </div>

      <div className="card p-6 sm:p-8">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          <div>
            <label className="label-text" htmlFor="title">Item Name *</label>
            <input
              id="title"
              name="title"
              required
              minLength={3}
              maxLength={100}
              value={form.title}
              onChange={handleChange}
              placeholder="e.g. Casio FX-991EX Scientific Calculator"
              className="input-field"
            />
          </div>

          <div>
            <label className="label-text" htmlFor="description">Description *</label>
            <textarea
              id="description"
              name="description"
              rows={4}
              required
              minLength={10}
              maxLength={1500}
              value={form.description}
              onChange={handleChange}
              placeholder="Include accessories, wear notes, edition, or special handling instructions..."
              className="input-field"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="category">Category *</label>
              <select id="category" name="category" value={form.category} onChange={handleChange} className="input-field">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text" htmlFor="condition">Condition *</label>
              <select id="condition" name="condition" value={form.condition} onChange={handleChange} className="input-field">
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>{c.replace('_', ' ')}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="pickupLocation">Preferred Pickup Point</label>
              <input
                id="pickupLocation"
                name="pickupLocation"
                maxLength={150}
                value={form.pickupLocation}
                onChange={handleChange}
                placeholder="e.g. Central Library Entrance"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="maxBorrowDays">Max Borrow Days (1–60)</label>
              <input
                id="maxBorrowDays"
                name="maxBorrowDays"
                type="number"
                min={1}
                max={60}
                value={form.maxBorrowDays}
                onChange={handleChange}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="label-text" htmlFor="tags">Tags (comma-separated, optional)</label>
            <input
              id="tags"
              name="tags"
              value={form.tags}
              onChange={handleChange}
              placeholder="calculator, exam, casio"
              className="input-field"
            />
          </div>

          <div>
            <label className="label-text">Photos (up to 5 JPEG/PNG/WebP images, max 5 MB each)</label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-brand-400">
              <Upload className="h-7 w-7 text-slate-400" />
              <span className="mt-2 text-sm font-medium text-slate-700">
                {files.length > 0
                  ? `${files.length} image(s) selected: ${files.map((f) => f.name).join(', ')}`
                  : 'Click to select item photos'}
              </span>
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={handleFiles} className="hidden" />
            </label>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            <Plus className="h-4 w-4" />
            {submitting ? 'Publishing listing...' : 'Publish Listing'}
          </button>
        </form>
      </div>
    </div>
  );
}
