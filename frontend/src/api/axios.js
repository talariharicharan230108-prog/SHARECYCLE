import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export function resolveAssetUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (/^https?:\/\//i.test(API_BASE_URL)) {
    try {
      const origin = new URL(API_BASE_URL).origin;
      return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
    } catch {
      return url;
    }
  }
  return url;
}

export function extractErrorMessage(err, fallback = 'Request failed. Please try again.') {
  const data = err?.response?.data;
  if (Array.isArray(data?.details) && data.details.length > 0) {
    return data.details.map((d) => `${d.field}: ${d.message}`).join(' • ');
  }
  return data?.message || err?.message || fallback;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sharecycle_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && err.response?.data?.code === 'TOKEN_REVOKED') {
      localStorage.removeItem('sharecycle_token');
    }
    return Promise.reject(err);
  }
);

export default api;
