import axios, { AxiosError } from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');
const AUTH_KEY = 'hiresync-auth';

export const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

/** MongoDB documents arrive with `_id`; the UI uses `id`. Add it everywhere. */
function withIds(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withIds);
  if (value && typeof value === 'object' && !(value instanceof Blob)) {
    const obj = value as Record<string, unknown>;
    for (const key of Object.keys(obj)) obj[key] = withIds(obj[key]);
    if (obj._id && !obj.id) obj.id = String(obj._id);
    return obj;
  }
  return value;
}

/** A readable message from any API error, for toasts and inline errors. */
export function apiError(error: unknown, fallback = 'Something went wrong'): string {
  const err = error as AxiosError<{ error?: { message?: string; details?: Array<{ message: string }> }; message?: string }>;
  if (err?.code === 'ERR_NETWORK' || err?.code === 'ECONNABORTED') {
    return 'Cannot reach the server. It may be waking up; try again in a few seconds.';
  }
  const data = err?.response?.data;
  return data?.error?.details?.[0]?.message || data?.error?.message || data?.message || fallback;
}

function readStoredAuth(): { state?: { accessToken?: string; refreshToken?: string } } | null {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
  } catch {
    return null;
  }
}

let refreshing: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const stored = readStoredAuth();
  const refreshToken = stored?.state?.refreshToken;
  if (!refreshToken) return null;
  try {
    const { data } = await axios.post(`${API_URL}/api/v1/auth/refresh`, { refreshToken });
    stored!.state = { ...stored!.state, accessToken: data.accessToken, refreshToken: data.refreshToken };
    localStorage.setItem(AUTH_KEY, JSON.stringify(stored));
    api.defaults.headers.common.Authorization = `Bearer ${data.accessToken}`;
    window.dispatchEvent(new CustomEvent('hiresync:token', { detail: data }));
    return data.accessToken as string;
  } catch {
    return null;
  }
}

api.interceptors.response.use(
  (response) => {
    response.data = withIds(response.data);
    return response;
  },
  async (error) => {
    const original = error.config;
    const isAuthCall = original?.url?.includes('/auth/');
    if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      refreshing ??= refreshAccessToken().finally(() => (refreshing = null));
      const token = await refreshing;
      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
      window.dispatchEvent(new Event('hiresync:logout'));
    }
    return Promise.reject(error);
  }
);

export type SessionListParams = { state?: string; limit?: number; offset?: number };

export const sessionsApi = {
  list: (params?: SessionListParams) => api.get('/api/v1/sessions', { params }),
  get: (id: string) => api.get(`/api/v1/sessions/${id}`),
  create: (data: { language: string; title?: string; durationMin?: number; questionId?: string; scheduledAt?: string }) =>
    api.post('/api/v1/sessions', data),
  setState: (id: string, state: string) => api.patch(`/api/v1/sessions/${id}/state`, { state }),
  join: (token: string) => api.post(`/api/v1/sessions/join/${token}`),
};

export const questionsApi = {
  list: (params?: { difficulty?: string; category?: string; limit?: number }) => api.get('/api/v1/questions', { params }),
  get: (id: string) => api.get(`/api/v1/questions/${id}`),
};

export const usersApi = {
  update: (data: { name?: string; bio?: string; timezone?: string; skills?: string[] }) => api.patch('/api/v1/users/me', data),
};
