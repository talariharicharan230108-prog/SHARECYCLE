import { useState, useEffect } from 'react';
import { Save, ShieldCheck } from 'lucide-react';
import { usersApi, reviewsApi } from '../api/endpoints';
import { extractErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import TrustScoreBadge from '../components/TrustScoreBadge';
import StarRating from '../components/StarRating';

export default function ProfilePage() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [form, setForm] = useState({ fullName: '', phone: '', bio: '', yearOfStudy: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    usersApi
      .getProfile()
      .then(async (res) => {
        const u = res.data.data.user;
        setProfile(u);
        setForm({
          fullName: u.fullName || '',
          phone: u.phone || '',
          bio: u.bio || '',
          yearOfStudy: u.yearOfStudy ? String(u.yearOfStudy) : '',
        });
        const revRes = await reviewsApi.getForUser(u._id);
        setReviews(revRes.data.data.reviews || []);
      })
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || null,
        bio: form.bio.trim(),
        yearOfStudy: form.yearOfStudy ? Number(form.yearOfStudy) : null,
      };
      const res = await usersApi.updateProfile(payload);
      setProfile(res.data.data.user);
      await refreshUser();
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner message="Loading profile..." />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{profile?.fullName}</h1>
          <p className="text-sm text-slate-600">{profile?.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold">{profile?.role}</span>
            {profile?.institutionCode && <span>{profile.institutionCode}</span>}
            {profile?.departmentCode && <span>• {profile.departmentCode}</span>}
            {profile?.isInstitutionVerified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" /> Verified
              </span>
            )}
          </div>
        </div>
        <div className="text-left sm:text-right">
          <p className="mb-1 text-xs font-medium text-slate-500">ShareCycle Trust Score</p>
          <TrustScoreBadge score={profile?.trustScore ?? 50} size="lg" />
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      <ErrorBanner message={success} type="success" onDismiss={() => setSuccess('')} />

      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={handleSave} className="card space-y-4 p-6">
          <h2 className="text-lg font-bold text-slate-900">Edit Profile</h2>
          <div>
            <label className="label-text">Full Name</label>
            <input
              required
              minLength={2}
              maxLength={80}
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              className="input-field"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Year of Study</label>
              <select
                value={form.yearOfStudy}
                onChange={(e) => setForm((p) => ({ ...p, yearOfStudy: e.target.value }))}
                className="input-field"
              >
                <option value="">Not specified</option>
                {[1, 2, 3, 4, 5, 6].map((y) => (
                  <option key={y} value={y}>Year {y}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label-text">Bio</label>
            <textarea
              rows={3}
              maxLength={400}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              className="input-field"
              placeholder="Tell classmates what resources you share..."
            />
          </div>
          <button type="submit" disabled={saving} className="btn-primary w-full">
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">Reviews Received ({reviews.length})</h2>
          {reviews.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Completed borrowing transactions unlock mutual reviews here.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {reviews.map((rev) => (
                <div key={rev._id} className="rounded-lg border border-slate-100 bg-slate-50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{rev.reviewer?.fullName}</span>
                    <StarRating value={rev.rating} readonly />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {rev.item?.title} • {rev.reviewerRole}
                  </p>
                  {rev.comment && <p className="mt-2 text-sm text-slate-700">{rev.comment}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
