import api from './axios';

export const healthApi = () => api.get('/health');

export const authApi = {
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
};

export const institutionsApi = {
  listPublic: () => api.get('/institutions'),
  listAll: () => api.get('/institutions/all'),
};

export const itemsApi = {
  list: (params) => api.get('/items', { params }),
  create: (formData) => api.post('/items', formData),
  remove: (id) => api.delete(`/items/${id}`),
};

export const borrowApi = {
  create: (payload) => api.post('/borrow-requests', payload),
  sent: () => api.get('/borrow-requests/sent'),
  received: () => api.get('/borrow-requests/received'),
  approve: (id, ownerPhone) =>
    api.patch(`/borrow-requests/${id}/approve`, { decisionNote: 'Approved', ownerPhone }),
  reject: (id) => api.patch(`/borrow-requests/${id}/reject`, { decisionNote: 'Rejected' }),
  cancel: (id) => api.patch(`/borrow-requests/${id}/cancel`, { decisionNote: 'Cancelled' }),
};

export const transactionsApi = {
  list: () => api.get('/transactions'),
  handOver: (id) => api.patch(`/transactions/${id}/hand-over`, { conditionAtHandover: 'GOOD' }),
  requestReturn: (id) => api.patch(`/transactions/${id}/request-return`, { returnNotes: 'Ready to return' }),
  confirmReturn: (id) => api.patch(`/transactions/${id}/confirm-return`, { conditionAtReturn: 'GOOD' }),
  cancel: (id) => api.patch(`/transactions/${id}/cancel`, { note: 'Cancelled before handover' }),
  exportCsv: () => api.get('/transactions/export/csv', { responseType: 'blob' }),
};

export const adminApi = {
  dashboard: () => api.get('/admin/dashboard'),
  auditLogs: () => api.get('/admin/audit-logs', { params: { limit: 15 } }),
  exportTransactionsCsv: () => api.get('/admin/reports/transactions.csv', { responseType: 'blob' }),
};
