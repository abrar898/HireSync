import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Handle 401 and refresh token
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('hiresync-auth')
          ? JSON.parse(localStorage.getItem('hiresync-auth')!).state?.refreshToken
          : null;

        if (refreshToken) {
          const response = await axios.post(`${API_URL}/api/v1/auth/refresh`, {
            refreshToken,
          });

          const { accessToken, refreshToken: newRefreshToken } = response.data;

          // Update stored tokens
          const stored = JSON.parse(localStorage.getItem('hiresync-auth')!);
          stored.state.accessToken = accessToken;
          stored.state.refreshToken = newRefreshToken;
          localStorage.setItem('hiresync-auth', JSON.stringify(stored));

          // Update header and retry
          api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
          originalRequest.headers['Authorization'] = `Bearer ${accessToken}`;

          return api(originalRequest);
        }
      } catch {
        // Clear auth state and redirect to login
        localStorage.removeItem('hiresync-auth');
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

// API endpoints
export const authApi = {
  login: (email: string, password: string) =>
    api.post('/api/v1/auth/login', { email, password }),
  register: (email: string, password: string, name: string, role?: string) =>
    api.post('/api/v1/auth/register', { email, password, name, role }),
  refresh: (refreshToken: string) =>
    api.post('/api/v1/auth/refresh', { refreshToken }),
  me: () => api.get('/api/v1/auth/me'),
  logout: () => api.post('/api/v1/auth/logout'),
};

export const sessionsApi = {
  list: (params?: { status?: string; state?: string; page?: number; limit?: number }) =>
    api.get('/api/v1/sessions', { params }),
  get: (id: string) => api.get(`/api/v1/sessions/${id}`),
  create: (data: {
    language: string;
    title?: string;
    durationMin?: number;
    templateId?: string;
    questionId?: string;
    scheduledAt?: string;
    difficulty?: string;
  }) => api.post('/api/v1/sessions', data),
  update: (id: string, data: { state?: string }) =>
    api.patch(`/api/v1/sessions/${id}/state`, data),
  join: (token: string) => api.post(`/api/v1/sessions/join/${token}`),
  run: (
    id: string,
    data: {
      fileSnapshot: Array<{ path: string; content: string }>;
      stdin?: string;
      timeoutSec?: number;
    }
  ) => api.post(`/api/v1/sessions/${id}/run`, data),
  getRunResult: (sessionId: string, jobId: string) =>
    api.get(`/api/v1/sessions/${sessionId}/runs/${jobId}`),
  startRecording: (id: string) => api.post(`/api/v1/sessions/${id}/record/start`),
  stopRecording: (id: string) => api.post(`/api/v1/sessions/${id}/record/stop`),
  getReplay: (id: string) => api.get(`/api/v1/sessions/${id}/replay`),
};

export const questionsApi = {
  list: (params?: { tags?: string[]; difficulty?: string; page?: number }) =>
    api.get('/api/v1/questions', { params }),
  get: (id: string) => api.get(`/api/v1/questions/${id}`),
  create: (data: {
    title: string;
    description: string;
    canonicalSolution?: string;
    tests?: Array<{ stdin: string; expected: string }>;
    difficulty?: string;
    tags?: string[];
  }) => api.post('/api/v1/questions', data),
  update: (id: string, data: Partial<Parameters<typeof questionsApi.create>[0]>) =>
    api.patch(`/api/v1/questions/${id}`, data),
  delete: (id: string) => api.delete(`/api/v1/questions/${id}`),
};

export const usersApi = {
  me: () => api.get('/api/v1/users/me'),
  update: (data: { name?: string; timezone?: string; avatarUrl?: string }) =>
    api.patch('/api/v1/users/me', data),
  getById: (id: string) => api.get(`/api/v1/users/${id}`),
};

export const organizationsApi = {
  get: (id: string) => api.get(`/api/v1/organizations/${id}`),
  update: (id: string, data: { name?: string }) =>
    api.patch(`/api/v1/organizations/${id}`, data),
  getMembers: (id: string) => api.get(`/api/v1/organizations/${id}/members`),
  inviteMember: (id: string, data: { email: string; role: string }) =>
    api.post(`/api/v1/organizations/${id}/invite`, data),
};

export const webhooksApi = {
  list: () => api.get('/api/v1/webhooks'),
  create: (data: { url: string; events: string[] }) =>
    api.post('/api/v1/webhooks/register', data),
  delete: (id: string) => api.delete(`/api/v1/webhooks/${id}`),
  test: (id: string) => api.post(`/api/v1/webhooks/${id}/test`),
};

export const adminApi = {
  getStats: () => api.get('/api/v1/admin/stats'),
  getSessions: (params?: { status?: string; page?: number }) =>
    api.get('/api/v1/admin/sessions', { params }),
  getWorkers: () => api.get('/api/v1/admin/workers'),
  getAuditLogs: (params?: { action?: string; page?: number }) =>
    api.get('/api/v1/admin/audit-logs', { params }),
};
