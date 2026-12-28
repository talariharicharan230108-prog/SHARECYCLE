import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { institutionsApi } from '../api/endpoints';
import { extractErrorMessage } from '../api/axios';
import ErrorBanner from '../components/ErrorBanner';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [institutions, setInstitutions] = useState([]);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    institutionCode: 'AURORA',
    departmentCode: 'AIML',
    studentRollNumber: '',
    yearOfStudy: '3',
    phone: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    institutionsApi
      .listPublic()
      .then((res) => {
        const list = res.data?.data?.institutions || [];
        setInstitutions(list);
        if (list.length > 0) {
          setForm((prev) => ({
            ...prev,
            institutionCode: prev.institutionCode || list[0].code,
            departmentCode: prev.departmentCode || list[0].departments?.[0]?.code || '',
          }));
        }
      })
      .catch(() => {
        // Non-fatal; backend still validates free-text codes if offline
      });
  }, []);

  const selectedInst = institutions.find((i) => i.code === form.institutionCode);
  const departments = selectedInst?.departments || [];

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        institutionCode: form.institutionCode || undefined,
        departmentCode: form.departmentCode || undefined,
        studentRollNumber: form.studentRollNumber.trim() || undefined,
        yearOfStudy: form.yearOfStudy ? Number(form.yearOfStudy) : undefined,
        phone: form.phone.trim() || undefined,
      };
      await register(payload);
      navigate('/dashboard');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl py-4">
      <div className="card p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
            <UserPlus className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Student Registration</h1>
            <p className="text-sm text-slate-500">Join ShareCycle to borrow and lend academic resources for free.</p>
          </div>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="label-text" htmlFor="fullName">Full Name *</label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              required
              minLength={2}
              value={form.fullName}
              onChange={handleChange}
              placeholder="e.g. Ananya Sharma"
              className="input-field"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="email">ENTER VALID MAIL HERE *</label>
              <input
                id="email"
                name="email"
                type="email"
                required
                value={form.email}
                onChange={handleChange}
                placeholder="ENTER VALID MAIL HERE"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="phone">Phone (optional)</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                placeholder="+91 9876543210"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="label-text" htmlFor="password">Password *</label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={handleChange}
              placeholder="8+ chars with upper, lower, number & symbol"
              className="input-field"
            />
            <p className="mt-1 text-xs text-slate-500">
              Minimum 8 characters including uppercase, lowercase, a digit, and a special character.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="institutionCode">Institution</label>
              {institutions.length > 0 ? (
                <select
                  id="institutionCode"
                  name="institutionCode"
                  value={form.institutionCode}
                  onChange={handleChange}
                  className="input-field"
                >
                  {institutions.map((inst) => (
                    <option key={inst.id} value={inst.code}>
                      {inst.name} ({inst.code})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="institutionCode"
                  name="institutionCode"
                  type="text"
                  value={form.institutionCode}
                  onChange={handleChange}
                  className="input-field"
                />
              )}
            </div>
            <div>
              <label className="label-text" htmlFor="departmentCode">Department</label>
              {departments.length > 0 ? (
                <select
                  id="departmentCode"
                  name="departmentCode"
                  value={form.departmentCode}
                  onChange={handleChange}
                  className="input-field"
                >
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="departmentCode"
                  name="departmentCode"
                  type="text"
                  value={form.departmentCode}
                  onChange={handleChange}
                  placeholder="AIML"
                  className="input-field"
                />
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text" htmlFor="studentRollNumber">Roll Number (optional)</label>
              <input
                id="studentRollNumber"
                name="studentRollNumber"
                type="text"
                value={form.studentRollNumber}
                onChange={handleChange}
                placeholder="AIML2024001"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="yearOfStudy">Year of Study</label>
              <select
                id="yearOfStudy"
                name="yearOfStudy"
                value={form.yearOfStudy}
                onChange={handleChange}
                className="input-field"
              >
                {[1, 2, 3, 4, 5, 6].map((y) => (
                  <option key={y} value={y}>
                    Year {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            {submitting ? 'Creating account...' : 'Create Student Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:underline">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
