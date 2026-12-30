import axios from 'axios';
import { getCompanyId } from './company';

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem('token');
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  // Vault pages work on one company at a time (not the company list itself)
  if (cfg.url?.startsWith('/vault') && !cfg.url.startsWith('/vault/companies') && getCompanyId()) cfg.params = { company_id: getCompanyId(), ...cfg.params };
  return cfg;
});

api.interceptors.response.use((r) => r, (err) => {
  if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
    localStorage.removeItem('token');
    window.location.href = '/login';
  }
  return Promise.reject(err);
});

export const errMsg = (e) => {
  const d = e.response?.data;
  if (d?.details?.length) return d.details.map((x) => `${x.path}: ${x.message}`).join('; ');
  return d?.error || e.message;
};
