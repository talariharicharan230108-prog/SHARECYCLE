import { useState, useEffect, useCallback } from 'react';
import {
  healthApi,
  authApi,
  institutionsApi,
  itemsApi,
  borrowApi,
  transactionsApi,
  adminApi,
} from './api/endpoints';
import { extractErrorMessage } from './api/axios';

const CATEGORIES = ['Books', 'Electronics', 'Academic Equipment', 'Sports Equipment', 'Accessories', 'Other'];
const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'WORN'];

const futureISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export default function App() {
  const [user, setUser] = useState(null);
  const [health, setHealth] = useState(null);
  const [tab, setTab] = useState('items');
  const [notice, setNotice] = useState(null);
  const [institutions, setInstitutions] = useState([]);

  // Auth form states
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    password: '',
    institutionCode: '',
    departmentCode: 'AIML',
    studentRollNumber: '',
  });

  // Items state
  const [items, setItems] = useState([]);
  const [filters, setFilters] = useState({ search: '', category: '', sort: 'newest' });
  const [newItem, setNewItem] = useState({
    title: '',
    description: '',
    category: 'Academic Equipment',
    condition: 'GOOD',
    maxBorrowDays: 14,
  });
  const [imageFile, setImageFile] = useState(null);

  // Borrowing state
  const [received, setReceived] = useState([]);
  const [sent, setSent] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [approveModal, setApproveModal] = useState(null); // { id, itemTitle, borrowerName }
  const [ownerPhoneInput, setOwnerPhoneInput] = useState('');
  const [approveError, setApproveError] = useState('');
  const [approving, setApproving] = useState(false);

  // Admin state
  const [adminStats, setAdminStats] = useState(null);
  const [adminInstitutions, setAdminInstitutions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const notify = (text, isError = false) => {
    setNotice({ text, isError });
    setTimeout(() => setNotice(null), 4500);
  };

  const loadItems = useCallback(async (activeFilters = filters) => {
    try {
      const res = await itemsApi.list(activeFilters);
      setItems(res.data.data.items || []);
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  }, [filters]);

  const loadBorrowing = useCallback(async () => {
    try {
      const [recvRes, sentRes, txnRes] = await Promise.all([
        borrowApi.received(),
        borrowApi.sent(),
        transactionsApi.list(),
      ]);
      setReceived(recvRes.data.data.requests || []);
      setSent(sentRes.data.data.requests || []);
      setTransactions(txnRes.data.data.transactions || []);
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  }, []);

  const loadAdmin = useCallback(async () => {
    try {
      const [dashRes, instRes, logRes] = await Promise.all([
        adminApi.dashboard(),
        institutionsApi.listAll(),
        adminApi.auditLogs(),
      ]);
      setAdminStats(dashRes.data.data);
      setAdminInstitutions(instRes.data.data.institutions || []);
      setAuditLogs(logRes.data.data.logs || []);
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  }, []);

  useEffect(() => {
    healthApi()
      .then((res) => setHealth(res.data))
      .catch(() => setHealth({ success: false }));

    institutionsApi
      .listPublic()
      .then((res) => setInstitutions(res.data.data.institutions || []))
      .catch(() => {});

    if (localStorage.getItem('sharecycle_token')) {
      authApi
        .me()
        .then((res) => {
          const me = res.data.data.user;
          setUser(me);
          loadItems();
          loadBorrowing();
          if (me.role === 'ADMIN') loadAdmin();
        })
        .catch(() => localStorage.removeItem('sharecycle_token'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await authApi.login(loginForm);
      localStorage.setItem('sharecycle_token', res.data.data.token);
      const me = res.data.data.user;
      setUser(me);
      notify(`Welcome back, ${me.fullName}`);
      loadItems();
      loadBorrowing();
      if (me.role === 'ADMIN') loadAdmin();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    try {
      const res = await authApi.register(regForm);
      localStorage.setItem('sharecycle_token', res.data.data.token);
      setUser(res.data.data.user);
      notify(`Registered! SQLite verification: ${res.data.data.verificationSource}`);
      loadItems();
      loadBorrowing();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      /* ignore */
    }
    localStorage.removeItem('sharecycle_token');
    setUser(null);
    setTab('items');
    notify('Logged out and JWT revoked server-side.');
  };

  const handleCreateItem = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(newItem).forEach(([k, v]) => fd.append(k, String(v)));
      if (imageFile) fd.append('images', imageFile);
      await itemsApi.create(fd);
      setNewItem({ title: '', description: '', category: 'Academic Equipment', condition: 'GOOD', maxBorrowDays: 14 });
      setImageFile(null);
      notify('Item listed successfully.');
      loadItems();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const handleRequestBorrow = async (itemId) => {
    try {
      await borrowApi.create({
        itemId,
        startDate: futureISO(1),
        endDate: futureISO(4),
        message: 'Requested via ShareCycle UI',
      });
      notify('Borrow request submitted (next 3 days).');
      loadBorrowing();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const handleDeleteItem = async (itemId) => {
    try {
      await itemsApi.remove(itemId);
      notify('Item deleted.');
      loadItems();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const openApproveModal = (request) => {
    setApproveError('');
    setOwnerPhoneInput(user?.phone || '');
    setApproveModal({
      id: request._id,
      itemTitle: request.item?.title || 'Item',
      borrowerName: request.borrower?.fullName || 'Borrower',
    });
  };

  const handleConfirmApprove = async (e) => {
    e.preventDefault();
    const cleaned = ownerPhoneInput.trim();
    const digits = cleaned.replace(/\D/g, '');
    if (!cleaned || !/^[+\d\s()-]{7,20}$/.test(cleaned) || digits.length < 10 || digits.length > 15) {
      setApproveError('Please enter a valid mobile number (10–15 digits).');
      return;
    }
    setApproving(true);
    setApproveError('');
    try {
      await borrowApi.approve(approveModal.id, cleaned);
      setApproveModal(null);
      setOwnerPhoneInput('');
      notify('Request approved! Your mobile number was shared securely with the borrower.');
      loadBorrowing();
      loadItems();
    } catch (err) {
      setApproveError(extractErrorMessage(err));
    } finally {
      setApproving(false);
    }
  };

  const handleRequestAction = async (id, action) => {
    const verb = { approve: 'approved', reject: 'rejected', cancel: 'cancelled' };
    try {
      await borrowApi[action](id);
      notify(`Request ${verb[action] || 'updated'}.`);
      loadBorrowing();
      loadItems();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const handleTxnAction = async (id, action) => {
    try {
      await transactionsApi[action](id);
      notify(`Transaction updated: ${action}.`);
      loadBorrowing();
      loadItems();
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  const handleExportCsv = async (isAdminExport) => {
    try {
      const res = isAdminExport
        ? await adminApi.exportTransactionsCsv()
        : await transactionsApi.exportCsv();
      downloadBlob(res.data, isAdminExport ? 'all-transactions.csv' : 'my-transactions.csv');
      notify('CSV streamed successfully.');
    } catch (err) {
      notify(extractErrorMessage(err), true);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <span className="text-lg font-bold text-teal-700">ShareCycle</span>
            <span className="ml-2 text-xs text-slate-500">Lean Backend Engineering Demo</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span
              className={`rounded-full px-2.5 py-1 font-semibold ${
                health?.success ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }`}
            >
              {health?.databases
                ? `Mongo: ${health.databases.mongodb.status} | SQLite: ${health.databases.sqlite.status}`
                : 'API Offline'}
            </span>
            {user && (
              <>
                <span className="text-slate-600">
                  {user.fullName} ({user.role}{user.isInstitutionVerified ? ' • Verified' : ''})
                </span>
                <button onClick={handleLogout} className="btn-secondary !py-1.5 !text-xs">
                  Logout
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        {notice && (
          <div
            className={`rounded-lg border px-4 py-2.5 text-sm font-medium ${
              notice.isError
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {notice.text}
          </div>
        )}

        {!user ? (
          <div className="grid gap-5 md:grid-cols-2">
            <form onSubmit={handleLogin} className="card space-y-3 p-5">
              <h2 className="text-lg font-bold">Login</h2>
              <input
                className="input-field"
                type="email"
                placeholder="Email (e.g. ananya.aiml@campus.edu)"
                value={loginForm.email}
                onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                required
              />
              <input
                className="input-field"
                type="password"
                placeholder="Password"
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                required
              />
              <button type="submit" className="btn-primary w-full">Sign In</button>
              <p className="text-xs text-slate-500">
                Seeded student: <code>ananya.aiml@campus.edu</code> / <code>ChangeMe@Student123</code><br />
                Seeded admin: <code>admin@campus.edu</code> / <code>ChangeMe@Admin123</code>
              </p>
            </form>

            <form onSubmit={handleRegister} className="card space-y-3 p-5">
              <h2 className="text-lg font-bold">Register (SQLite Verified)</h2>
              <input
                className="input-field"
                placeholder="Full Name"
                value={regForm.fullName}
                onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                required
              />
              <input
                className="input-field"
                type="email"
                placeholder="ENTER VALID MAIL HERE"
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                required
              />
              <input
                className="input-field"
                type="password"
                placeholder="Password (e.g. StrongPass@123)"
                value={regForm.password}
                onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                required
              />
              <select
                className="input-field"
                value={regForm.institutionCode}
                onChange={(e) => setRegForm({ ...regForm, institutionCode: e.target.value })}
              >
                <option value="">Select institution</option>
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.code}>
                    {inst.name} ({inst.code})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  className="input-field"
                  placeholder="Dept (AIML)"
                  value={regForm.departmentCode}
                  onChange={(e) => setRegForm({ ...regForm, departmentCode: e.target.value })}
                />
                <input
                  className="input-field"
                  placeholder="Roll Number"
                  value={regForm.studentRollNumber}
                  onChange={(e) => setRegForm({ ...regForm, studentRollNumber: e.target.value })}
                />
              </div>
              <button type="submit" className="btn-primary w-full">Create Student Account</button>
            </form>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setTab('items')}
                className={tab === 'items' ? 'btn-primary' : 'btn-secondary'}
              >
                1. Browse &amp; Add Items
              </button>
              <button
                onClick={() => { setTab('borrowing'); loadBorrowing(); }}
                className={tab === 'borrowing' ? 'btn-primary' : 'btn-secondary'}
              >
                2. Requests &amp; Transactions
              </button>
              {user.role === 'ADMIN' && (
                <button
                  onClick={() => { setTab('admin'); loadAdmin(); }}
                  className={tab === 'admin' ? 'btn-primary' : 'btn-secondary'}
                >
                  3. Admin &amp; CSV Export
                </button>
              )}
            </div>

            {tab === 'items' && (
              <div className="space-y-5">
                <form onSubmit={handleCreateItem} className="card grid gap-3 p-5 md:grid-cols-3">
                  <h3 className="font-bold md:col-span-3">Add Item (with Magic-Byte Image Check)</h3>
                  <input
                    className="input-field"
                    placeholder="Title"
                    value={newItem.title}
                    onChange={(e) => setNewItem({ ...newItem, title: e.target.value })}
                    required
                    minLength={3}
                  />
                  <select
                    className="input-field"
                    value={newItem.category}
                    onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                  <select
                    className="input-field"
                    value={newItem.condition}
                    onChange={(e) => setNewItem({ ...newItem, condition: e.target.value })}
                  >
                    {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                  </select>
                  <input
                    className="input-field md:col-span-2"
                    placeholder="Description (min 10 chars)"
                    value={newItem.description}
                    onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
                    required
                    minLength={10}
                  />
                  <input
                    className="input-field"
                    type="number"
                    min={1}
                    max={60}
                    value={newItem.maxBorrowDays}
                    onChange={(e) => setNewItem({ ...newItem, maxBorrowDays: Number(e.target.value) })}
                  />
                  <input
                    className="input-field md:col-span-2"
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                  />
                  <button type="submit" className="btn-primary">List Item</button>
                </form>

                <div className="card space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold">Catalog ({items.length})</h3>
                    <div className="flex flex-wrap gap-2">
                      <input
                        className="input-field !w-44"
                        placeholder="Search..."
                        value={filters.search}
                        onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                      />
                      <select
                        className="input-field !w-44"
                        value={filters.category}
                        onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                      >
                        <option value="">All Categories</option>
                        {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                      </select>
                      <select
                        className="input-field !w-32"
                        value={filters.sort}
                        onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
                      >
                        <option value="newest">Newest</option>
                        <option value="oldest">Oldest</option>
                        <option value="popular">Popular</option>
                        <option value="title_asc">Title A–Z</option>
                      </select>
                      <button onClick={() => loadItems(filters)} className="btn-secondary">Apply</button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((item) => {
                      const isOwner = item.owner && String(item.owner._id) === String(user._id);
                      return (
                        <div key={item._id} className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3">
                          {item.images?.[0]?.url && (
                            <img src={item.images[0].url} alt={item.title} className="h-32 w-full rounded object-cover" />
                          )}
                          <div className="flex items-center justify-between text-xs">
                            <span className={`rounded-full px-2 py-0.5 font-semibold ${item.isAvailable ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                              {item.status}
                            </span>
                            <span className="text-slate-500">{item.category}</span>
                          </div>
                          <div className="font-semibold">{item.title}</div>
                          <div className="text-xs text-slate-600">{item.description}</div>
                          <div className="text-xs text-slate-500">
                            Owner: {item.owner?.fullName} • {item.condition}
                          </div>
                          <div className="mt-auto flex gap-2 pt-2">
                            {!isOwner && item.status === 'AVAILABLE' && (
                              <button onClick={() => handleRequestBorrow(item._id)} className="btn-primary !py-1.5 !text-xs">
                                Request Borrow
                              </button>
                            )}
                            {(isOwner || user.role === 'ADMIN') && (
                              <button onClick={() => handleDeleteItem(item._id)} className="btn-danger !py-1.5 !text-xs">
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'borrowing' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold">Borrow Requests &amp; Transactions</h3>
                  <div className="flex gap-2">
                    <button onClick={() => handleExportCsv(false)} className="btn-secondary">Stream My CSV</button>
                    <button onClick={loadBorrowing} className="btn-secondary">Refresh</button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="card space-y-2 p-4">
                    <h4 className="font-semibold">Received Requests (As Owner)</h4>
                    {received.length === 0 && <p className="text-xs text-slate-500">No received requests.</p>}
                    {received.map((r) => (
                      <div key={r._id} className="space-y-1 rounded border border-slate-200 p-2.5 text-sm">
                        <div className="flex justify-between font-medium">
                          <span>{r.item?.title}</span>
                          <span className="text-xs text-slate-500">{r.status}</span>
                        </div>
                        <div className="text-xs text-slate-500">
                          From: {r.borrower?.fullName} ({r.startDate?.slice(0, 10)} → {r.endDate?.slice(0, 10)})
                        </div>
                        {r.status === 'PENDING' && (
                          <div className="flex gap-2 pt-1">
                            <button onClick={() => openApproveModal(r)} className="btn-primary !py-1 !text-xs">Approve</button>
                            <button onClick={() => handleRequestAction(r._id, 'reject')} className="btn-danger !py-1 !text-xs">Reject</button>
                          </div>
                        )}
                        {r.status === 'APPROVED' && r.ownerContactPhone && (
                          <div className="mt-1 rounded bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">
                            Shared with borrower: <strong>{r.ownerContactPhone}</strong>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="card space-y-2 p-4">
                    <h4 className="font-semibold">Sent Requests (As Borrower)</h4>
                    {sent.length === 0 && <p className="text-xs text-slate-500">No sent requests.</p>}
                    {sent.map((r) => (
                      <div key={r._id} className="space-y-1 rounded border border-slate-200 p-2.5 text-sm">
                        <div className="flex justify-between font-medium">
                          <span>{r.item?.title}</span>
                          <span className="text-xs text-slate-500">{r.status}</span>
                        </div>
                        <div className="text-xs text-slate-500">
                          Owner: {r.owner?.fullName} ({r.startDate?.slice(0, 10)} → {r.endDate?.slice(0, 10)})
                        </div>
                        {r.status === 'PENDING' && (
                          <div className="space-y-1.5 pt-1">
                            <p className="text-xs text-slate-500">
                              Owner&apos;s mobile number will appear here once approved.
                            </p>
                            <button onClick={() => handleRequestAction(r._id, 'cancel')} className="btn-secondary !py-1 !text-xs">
                              Cancel
                            </button>
                          </div>
                        )}
                        {r.status === 'APPROVED' && r.ownerContactPhone && (
                          <div className="mt-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">
                            Owner Mobile:{' '}
                            <a href={`tel:${r.ownerContactPhone.replace(/\s+/g, '')}`} className="font-bold underline">
                              {r.ownerContactPhone}
                            </a>{' '}
                            <span className="text-emerald-700">(tap to call &amp; coordinate pickup)</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card space-y-2 p-4">
                  <h4 className="font-semibold">Transactions (APPROVED → BORROWED → RETURN_REQUESTED → RETURNED)</h4>
                  {transactions.length === 0 && <p className="text-xs text-slate-500">No transactions yet.</p>}
                  {transactions.map((t) => {
                    const isOwner = String(t.owner?._id || t.owner) === String(user._id);
                    const isBorrower = String(t.borrower?._id || t.borrower) === String(user._id);
                    return (
                      <div key={t._id} className="space-y-1 rounded border border-slate-200 p-3 text-sm">
                        <div className="flex justify-between font-medium">
                          <span>{t.item?.title}</span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{t.status}</span>
                        </div>
                        <div className="text-xs text-slate-500">
                          Owner: {t.owner?.fullName} • Borrower: {t.borrower?.fullName} • Due: {t.expectedReturnDate?.slice(0, 10)}
                        </div>
                        {t.ownerContactPhone && (
                          <div className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">
                            {isOwner ? 'Your mobile shared for this borrow: ' : 'Owner Mobile: '}
                            <a href={`tel:${t.ownerContactPhone.replace(/\s+/g, '')}`} className="font-bold underline">
                              {t.ownerContactPhone}
                            </a>
                            {isBorrower && <span className="text-emerald-700"> (call to coordinate pickup/return)</span>}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          {t.status === 'APPROVED' && isOwner && (
                            <button onClick={() => handleTxnAction(t._id, 'handOver')} className="btn-primary !py-1 !text-xs">Hand Over</button>
                          )}
                          {t.status === 'BORROWED' && isBorrower && (
                            <button onClick={() => handleTxnAction(t._id, 'requestReturn')} className="btn-primary !py-1 !text-xs">Request Return</button>
                          )}
                          {['BORROWED', 'RETURN_REQUESTED'].includes(t.status) && (isOwner || user.role === 'ADMIN') && (
                            <button onClick={() => handleTxnAction(t._id, 'confirmReturn')} className="btn-primary !py-1 !text-xs">Confirm Return</button>
                          )}
                          {t.status === 'APPROVED' && (
                            <button onClick={() => handleTxnAction(t._id, 'cancel')} className="btn-danger !py-1 !text-xs">Cancel</button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'admin' && user.role === 'ADMIN' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold">Admin Panel (RBAC Protected)</h3>
                  <div className="flex gap-2">
                    <button onClick={() => handleExportCsv(true)} className="btn-primary">Stream All Transactions CSV</button>
                    <button onClick={loadAdmin} className="btn-secondary">Refresh</button>
                  </div>
                </div>
                {adminStats && (
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div className="card p-4"><div className="text-xs text-slate-500">Users</div><div className="text-2xl font-bold text-teal-700">{adminStats.users.total}</div></div>
                    <div className="card p-4"><div className="text-xs text-slate-500">Items Available</div><div className="text-2xl font-bold text-teal-700">{adminStats.items.available}/{adminStats.items.total}</div></div>
                    <div className="card p-4"><div className="text-xs text-slate-500">Pending Requests</div><div className="text-2xl font-bold text-teal-700">{adminStats.requests.pending}</div></div>
                    <div className="card p-4"><div className="text-xs text-slate-500">SQLite Verified</div><div className="text-2xl font-bold text-teal-700">{adminStats.registry.verifiedRecords}</div></div>
                  </div>
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="card space-y-2 p-4">
                    <h4 className="font-semibold">SQLite Institutions &amp; Departments</h4>
                    {adminInstitutions.map((i) => (
                      <div key={i.id} className="rounded border border-slate-200 p-2.5 text-sm">
                        <div className="font-medium">{i.name} ({i.code})</div>
                        <div className="text-xs text-slate-500">
                          {i.email_domain} • Depts: {(i.departments || []).map((d) => d.code).join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="card space-y-2 p-4">
                    <h4 className="font-semibold">Recent Audit Logs (MongoDB + logs/audit.log)</h4>
                    {auditLogs.map((l) => (
                      <div key={l._id} className="rounded border border-slate-200 p-2.5 text-sm">
                        <div className="font-medium">{l.action}</div>
                        <div className="text-xs text-slate-500">
                          {l.actorRole} • {l.resourceType} • {l.createdAt?.slice(0, 19).replace('T', ' ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {approveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleConfirmApprove} className="card w-full max-w-md space-y-4 bg-white p-6 shadow-xl">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Approve Request &amp; Share Mobile</h3>
              <p className="mt-1 text-xs text-slate-600">
                Enter your mobile number to approve <strong>{approveModal.borrowerName}</strong>&apos;s request for{' '}
                <strong>{approveModal.itemTitle}</strong>.
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700" htmlFor="ownerPhoneInput">
                Your Mobile Number *
              </label>
              <input
                id="ownerPhoneInput"
                type="tel"
                className="input-field"
                placeholder="e.g. 9876543210 or +91 9876543210"
                value={ownerPhoneInput}
                onChange={(e) => setOwnerPhoneInput(e.target.value)}
                required
                autoFocus
              />
              <p className="text-[11px] text-slate-500">
                Private: only this approved borrower can view your number while the borrow is active. It is hidden automatically after return or cancellation.
              </p>
            </div>
            {approveError && (
              <div className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {approveError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setApproveModal(null)}
                disabled={approving}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={approving}>
                {approving ? 'Approving...' : 'Approve & Share Number'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
