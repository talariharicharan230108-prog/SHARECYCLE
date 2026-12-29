/* ShareCycle zero-build fallback client (served directly by Express at /app) */
const API = '/api';
let token = localStorage.getItem('sc_token') || '';
let currentUser = null;

const $ = (id) => document.getElementById(id);
const REQ_VERB = { approve: 'approved', reject: 'rejected', cancel: 'cancelled' };

function showAlert(msg, isError = false) {
  const box = $('alertBox');
  box.textContent = msg;
  box.className = `alert ${isError ? 'alert-err' : 'alert-ok'}`;
  setTimeout(() => box.classList.add('hidden'), 4500);
}

async function apiFetch(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(opts.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API}${path}`, { ...opts, headers });
  if (opts.responseType === 'blob') {
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return res.blob();
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const details = Array.isArray(json.details)
      ? ` (${json.details.map((d) => `${d.field}: ${d.message}`).join(', ')})`
      : '';
    throw new Error((json.message || `Request failed (${res.status})`) + details);
  }
  return json;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function futureISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

async function downloadCsv(path, filename) {
  try {
    const blob = await apiFetch(path, { responseType: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showAlert(`Downloaded ${filename} via Node.js Stream.`);
  } catch (err) {
    showAlert(err.message, true);
  }
}

async function checkHealth() {
  try {
    const data = await apiFetch('/health');
    const b = $('healthBadge');
    b.textContent = `Mongo: ${data.databases.mongodb.status} | SQLite: ${data.databases.sqlite.status}`;
    b.className = 'badge badge-ok';
  } catch {
    const b = $('healthBadge');
    b.textContent = 'API Offline';
    b.className = 'badge badge-err';
  }
}

async function loadPublicInstitutions() {
  try {
    const { data } = await apiFetch('/institutions');
    const sel = $('instSelect');
    sel.innerHTML = '<option value="">Select institution</option>';
    (data.institutions || []).forEach((inst) => {
      const opt = document.createElement('option');
      opt.value = inst.code;
      opt.textContent = `${inst.name} (${inst.code})`;
      sel.appendChild(opt);
    });
  } catch {
    /* ignore */
  }
}

function renderSession() {
  const loggedIn = Boolean(currentUser && token);
  $('authSection').classList.toggle('hidden', loggedIn);
  $('appSection').classList.toggle('hidden', !loggedIn);
  $('logoutBtn').classList.toggle('hidden', !loggedIn);
  $('adminTabBtn').classList.toggle('hidden', !(loggedIn && currentUser.role === 'ADMIN'));
  $('userBadge').textContent = loggedIn
    ? `${currentUser.fullName} (${currentUser.role}${currentUser.isInstitutionVerified ? ' • Verified' : ''})`
    : '';
}

async function restoreSession() {
  if (!token) return renderSession();
  try {
    const { data } = await apiFetch('/auth/me');
    currentUser = data.user;
    renderSession();
    await loadItems();
    await loadBorrowing();
    if (currentUser.role === 'ADMIN') await loadAdmin();
  } catch {
    token = '';
    currentUser = null;
    localStorage.removeItem('sc_token');
    renderSession();
  }
}

function setBtnBusy(btn, isBusy, busyText = 'Working...') {
  if (!btn) return;
  if (isBusy) {
    if (!btn.dataset.origText) btn.dataset.origText = btn.textContent;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner" style="width:12px;height:12px;border-width:2px;vertical-align:middle;margin-right:6px;"></span>${escapeHtml(busyText)}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.origText) {
      btn.textContent = btn.dataset.origText;
      delete btn.dataset.origText;
    }
  }
}

async function loadItems(params = '') {
  const list = $('itemsList');
  list.innerHTML = '<div class="loader-row span-3"><span class="spinner"></span><span>Loading catalog...</span></div>';
  try {
    const { data } = await apiFetch(`/items${params ? `?${params}` : ''}`);
    if (!data.items.length) {
      list.innerHTML = '<p class="muted span-3">No items found.</p>';
      return;
    }
    list.innerHTML = data.items
      .map((item) => {
        const isOwner = currentUser && item.owner && String(item.owner._id) === String(currentUser._id);
        const imgs = Array.isArray(item.images) ? item.images.filter((i) => i && i.url) : [];
        const imgHtml = imgs.length
          ? `<img src="${escapeHtml(imgs[0].url)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.outerHTML='<div class=&quot;img-fallback&quot;>Image unavailable</div>'" />` +
            (imgs.length > 1
              ? `<div class="img-thumbs">${imgs
                  .slice(1)
                  .map(
                    (i) =>
                      `<img src="${escapeHtml(i.url)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.style.display='none'" />`
                  )
                  .join('')}</div>`
              : '')
          : '';
        return `
          <div class="item-card">
            ${imgHtml}
            <div class="row-between">
              <span class="badge ${item.isAvailable ? 'badge-ok' : 'badge-warn'}">${escapeHtml(item.status)}</span>
              <span class="muted">${escapeHtml(item.category)}</span>
            </div>
            <strong>${escapeHtml(item.title)}</strong>
            <span class="muted">${escapeHtml(item.description.slice(0, 90))}</span>
            <span class="muted">Owner: ${escapeHtml(item.owner?.fullName || 'Unknown')} • ${escapeHtml(item.condition)} • Max ${escapeHtml(item.maxBorrowDays || 14)} days</span>
            <div class="row mt">
              ${
                !isOwner && item.status === 'AVAILABLE'
                  ? `<button class="btn btn-primary btn-sm" data-request-item="${item._id}">Request Borrow</button>`
                  : ''
              }
              ${
                isOwner || currentUser?.role === 'ADMIN'
                  ? `<button class="btn btn-danger btn-sm" data-delete-item="${item._id}">Delete</button>`
                  : ''
              }
            </div>
          </div>`;
      })
      .join('');
  } catch (err) {
    list.innerHTML = '<p class="muted span-3">Failed to load items.</p>';
    showAlert(err.message, true);
  }
}

async function loadBorrowing() {
  $('receivedList').innerHTML = '<div class="loader-row"><span class="spinner"></span><span>Loading...</span></div>';
  $('sentList').innerHTML = '<div class="loader-row"><span class="spinner"></span><span>Loading...</span></div>';
  $('txnList').innerHTML = '<div class="loader-row"><span class="spinner"></span><span>Loading transactions...</span></div>';
  try {
    const [recv, sent, txns] = await Promise.all([
      apiFetch('/borrow-requests/received'),
      apiFetch('/borrow-requests/sent'),
      apiFetch('/transactions'),
    ]);

    $('receivedList').innerHTML = recv.data.requests.length
      ? recv.data.requests
          .map(
            (r) => `
          <div class="list-row">
            <div class="row-between"><strong>${escapeHtml(r.item?.title || 'Item')}</strong><span class="badge">${escapeHtml(r.status)}</span></div>
            <span class="muted">From: ${escapeHtml(r.borrower?.fullName)} (${escapeHtml(r.startDate?.slice(0, 10))} → ${escapeHtml(r.endDate?.slice(0, 10))})</span>
            ${
              r.status === 'PENDING'
                ? `<div class="row">
                     <button class="btn btn-primary btn-sm" data-req-action="approve" data-id="${r._id}">Approve</button>
                     <button class="btn btn-danger btn-sm" data-req-action="reject" data-id="${r._id}">Reject</button>
                   </div>`
                : r.status === 'APPROVED' && r.ownerContactPhone
                ? `<span class="muted">Shared with borrower: <strong>${escapeHtml(r.ownerContactPhone)}</strong></span>`
                : ''
            }
          </div>`
          )
          .join('')
      : '<p class="muted">No received requests.</p>';

    $('sentList').innerHTML = sent.data.requests.length
      ? sent.data.requests
          .map(
            (r) => `
          <div class="list-row">
            <div class="row-between"><strong>${escapeHtml(r.item?.title || 'Item')}</strong><span class="badge">${escapeHtml(r.status)}</span></div>
            <span class="muted">Owner: ${escapeHtml(r.owner?.fullName)} (${escapeHtml(r.startDate?.slice(0, 10))} → ${escapeHtml(r.endDate?.slice(0, 10))})</span>
            ${
              r.status === 'PENDING'
                ? `<span class="muted">Owner's mobile number will appear once approved.</span>
                   <button class="btn btn-secondary btn-sm" data-req-action="cancel" data-id="${r._id}">Cancel</button>`
                : r.status === 'APPROVED' && r.ownerContactPhone
                ? `<span>Owner Mobile: <a href="tel:${escapeHtml(r.ownerContactPhone.replace(/\s+/g, ''))}"><strong>${escapeHtml(r.ownerContactPhone)}</strong></a></span>`
                : ''
            }
          </div>`
          )
          .join('')
      : '<p class="muted">No sent requests.</p>';

    $('txnList').innerHTML = txns.data.transactions.length
      ? txns.data.transactions
          .map((t) => {
            const isOwner = String(t.owner?._id || t.owner) === String(currentUser._id);
            const isBorrower = String(t.borrower?._id || t.borrower) === String(currentUser._id);
            const actions = [];
            if (t.status === 'APPROVED' && isOwner) {
              actions.push(`<button class="btn btn-primary btn-sm" data-txn-action="hand-over" data-id="${t._id}">Hand Over</button>`);
            }
            if (t.status === 'BORROWED' && isBorrower) {
              actions.push(`<button class="btn btn-primary btn-sm" data-txn-action="request-return" data-id="${t._id}">Request Return</button>`);
            }
            if (['BORROWED', 'RETURN_REQUESTED'].includes(t.status) && (isOwner || currentUser.role === 'ADMIN')) {
              actions.push(`<button class="btn btn-primary btn-sm" data-txn-action="confirm-return" data-id="${t._id}">Confirm Return</button>`);
            }
            if (t.status === 'APPROVED') {
              actions.push(`<button class="btn btn-danger btn-sm" data-txn-action="cancel" data-id="${t._id}">Cancel</button>`);
            }
            return `
              <div class="list-row">
                <div class="row-between">
                  <strong>${escapeHtml(t.item?.title || 'Item')}</strong>
                  <span class="badge ${t.status === 'RETURNED' ? 'badge-ok' : 'badge-warn'}">${escapeHtml(t.status)}</span>
                </div>
                <span class="muted">Owner: ${escapeHtml(t.owner?.fullName)} • Borrower: ${escapeHtml(t.borrower?.fullName)} • Due: ${escapeHtml(t.expectedReturnDate?.slice(0, 10))}</span>
                ${
                  t.ownerContactPhone
                    ? `<span>Owner Mobile: <a href="tel:${escapeHtml(t.ownerContactPhone.replace(/\s+/g, ''))}"><strong>${escapeHtml(t.ownerContactPhone)}</strong></a></span>`
                    : ''
                }
                <div class="row">${actions.join('')}</div>
              </div>`;
          })
          .join('')
      : '<p class="muted">No transactions yet.</p>';
  } catch (err) {
    showAlert(err.message, true);
  }
}

async function loadAdmin() {
  if (currentUser?.role !== 'ADMIN') return;
  $('adminStats').innerHTML = '<div class="loader-row span-3"><span class="spinner"></span><span>Loading admin dashboard...</span></div>';
  $('adminInstList').innerHTML = '<div class="loader-row"><span class="spinner"></span><span>Loading...</span></div>';
  $('adminAuditList').innerHTML = '<div class="loader-row"><span class="spinner"></span><span>Loading...</span></div>';
  try {
    const [dash, insts, logs] = await Promise.all([
      apiFetch('/admin/dashboard'),
      apiFetch('/institutions/all'),
      apiFetch('/admin/audit-logs?limit=12'),
    ]);
    const s = dash.data;
    $('adminStats').innerHTML = `
      <div class="stat-box"><div class="muted">Users</div><div class="num">${s.users.total}</div></div>
      <div class="stat-box"><div class="muted">Items Available</div><div class="num">${s.items.available}/${s.items.total}</div></div>
      <div class="stat-box"><div class="muted">Pending Requests</div><div class="num">${s.requests.pending}</div></div>
      <div class="stat-box"><div class="muted">SQLite Verified</div><div class="num">${s.registry.verifiedRecords}</div></div>`;

    $('adminInstList').innerHTML = insts.data.institutions
      .map(
        (i) => `<div class="list-row"><strong>${escapeHtml(i.name)} (${escapeHtml(i.code)})</strong><span class="muted">${escapeHtml(i.email_domain)} • Depts: ${(i.departments || []).map((d) => escapeHtml(d.code)).join(', ')}</span></div>`
      )
      .join('');

    $('adminAuditList').innerHTML = logs.data.logs
      .map(
        (l) => `<div class="list-row"><strong>${escapeHtml(l.action)}</strong><span class="muted">${escapeHtml(l.actorRole)} • ${escapeHtml(l.resourceType)} • ${escapeHtml(l.createdAt?.slice(0, 19).replace('T', ' '))}</span></div>`
      )
      .join('');
  } catch (err) {
    showAlert(err.message, true);
  }
}

// ---- Event Listeners ----

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
    btn.classList.add('active');
    $(`tab-${btn.dataset.tab}`).classList.remove('hidden');
  });
});

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  setBtnBusy(btn, true, 'Signing in...');
  try {
    const fd = new FormData(e.target);
    const { data } = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: fd.get('email'), password: fd.get('password') }),
    });
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('sc_token', token);
    renderSession();
    showAlert(`Welcome back, ${currentUser.fullName}!`);
    await loadItems();
    await loadBorrowing();
    if (currentUser.role === 'ADMIN') await loadAdmin();
  } catch (err) {
    showAlert(err.message, true);
  } finally {
    setBtnBusy(btn, false);
  }
});

$('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  setBtnBusy(btn, true, 'Creating...');
  try {
    const body = Object.fromEntries(new FormData(e.target).entries());
    const { data } = await apiFetch('/auth/register', { method: 'POST', body: JSON.stringify(body) });
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('sc_token', token);
    renderSession();
    showAlert(`Registered! SQLite verification: ${data.verificationSource}`);
    await loadItems();
    await loadBorrowing();
  } catch (err) {
    showAlert(err.message, true);
  } finally {
    setBtnBusy(btn, false);
  }
});

$('logoutBtn').addEventListener('click', async () => {
  try {
    await apiFetch('/auth/logout', { method: 'POST' });
  } catch {
    /* clear client anyway */
  }
  token = '';
  currentUser = null;
  localStorage.removeItem('sc_token');
  renderSession();
  showAlert('Logged out and JWT revoked server-side.');
});

const previewStrip = $('imagePreviewStrip');
const itemImagesInput = $('itemImagesInput');
if (itemImagesInput && previewStrip) {
  itemImagesInput.addEventListener('change', () => {
    const files = Array.from(itemImagesInput.files || []).slice(0, 5);
    previewStrip.innerHTML = '';
    if (!files.length) {
      previewStrip.classList.add('hidden');
      return;
    }
    previewStrip.classList.remove('hidden');
    files.forEach((f) => {
      const img = document.createElement('img');
      img.src = URL.createObjectURL(f);
      img.alt = f.name;
      img.onload = () => URL.revokeObjectURL(img.src);
      previewStrip.appendChild(img);
    });
  });
}

$('addItemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = $('addItemBtn');
  setBtnBusy(submitBtn, true, 'Uploading...');
  try {
    const fd = new FormData(e.target);
    const allFiles = fd.getAll('images').filter((f) => f instanceof File && f.size > 0);
    fd.delete('images');
    allFiles.slice(0, 5).forEach((f) => fd.append('images', f));
    await apiFetch('/items', { method: 'POST', body: fd });
    e.target.reset();
    if (previewStrip) {
      previewStrip.innerHTML = '';
      previewStrip.classList.add('hidden');
    }
    showAlert('Item created successfully.');
    await loadItems();
  } catch (err) {
    showAlert(err.message, true);
  } finally {
    setBtnBusy(submitBtn, false);
  }
});

$('filterForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const params = new URLSearchParams(new FormData(e.target)).toString();
  await loadItems(params);
});

$('itemsList').addEventListener('click', async (e) => {
  const reqId = e.target.dataset.requestItem;
  const delId = e.target.dataset.deleteItem;
  try {
    if (reqId) {
      await apiFetch('/borrow-requests', {
        method: 'POST',
        body: JSON.stringify({
          itemId: reqId,
          startDate: futureISO(1),
          endDate: futureISO(4),
          message: 'Requested from ShareCycle demo console',
        }),
      });
      showAlert('Borrow request submitted (next 3 days).');
      await loadBorrowing();
    } else if (delId) {
      await apiFetch(`/items/${delId}`, { method: 'DELETE' });
      showAlert('Item deleted.');
      await loadItems();
    }
  } catch (err) {
    showAlert(err.message, true);
  }
});

document.addEventListener('click', async (e) => {
  const reqAction = e.target.dataset.reqAction;
  const txnAction = e.target.dataset.txnAction;
  const id = e.target.dataset.id;
  if (!id) return;
  try {
    if (reqAction) {
      const payload = { decisionNote: `Action: ${reqAction}` };
      if (reqAction === 'approve') {
        const entered = window.prompt(
          'Enter your mobile number (10–15 digits) to share securely with the approved borrower:',
          currentUser?.phone || ''
        );
        if (entered === null) return;
        const cleaned = entered.trim();
        const digits = cleaned.replace(/\D/g, '');
        if (!cleaned || digits.length < 10 || digits.length > 15) {
          showAlert('Please enter a valid mobile number (10–15 digits) to approve.', true);
          return;
        }
        payload.ownerPhone = cleaned;
      }
      await apiFetch(`/borrow-requests/${id}/${reqAction}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showAlert(
        reqAction === 'approve'
          ? 'Request approved and mobile number shared with the borrower.'
          : `Request ${REQ_VERB[reqAction] || 'updated'}.`
      );
      await loadBorrowing();
      await loadItems();
    } else if (txnAction) {
      const payload =
        txnAction === 'hand-over'
          ? { conditionAtHandover: 'GOOD' }
          : txnAction === 'confirm-return'
          ? { conditionAtReturn: 'GOOD' }
          : { returnNotes: `Action: ${txnAction}` };
      await apiFetch(`/transactions/${id}/${txnAction}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showAlert(`Transaction updated: ${txnAction}.`);
      await loadBorrowing();
      await loadItems();
    }
  } catch (err) {
    showAlert(err.message, true);
  }
});

$('refreshBorrowBtn').addEventListener('click', loadBorrowing);
$('refreshAdminBtn').addEventListener('click', loadAdmin);
$('myCsvBtn').addEventListener('click', () => downloadCsv('/transactions/export/csv', 'my-transactions.csv'));
$('adminCsvBtn').addEventListener('click', () => downloadCsv('/admin/reports/transactions.csv', 'all-transactions.csv'));

checkHealth();
loadPublicInstitutions();
restoreSession();
