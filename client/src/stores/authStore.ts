import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '@/lib/api';
import { disconnectSocket } from '@/lib/socket';
import type { UserRole } from '@/types';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  orgId?: string;
  avatarUrl?: string;
  timezone?: string;
  bio?: string;
  skills?: string[];
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: User) => void;
  login: (email: string, password: string) => Promise<User>;
  register: (email: string, password: string, name: string, role: 'candidate' | 'interviewer') => Promise<User>;
  logout: () => void;
  bootstrap: () => Promise<void>;
  fetchUser: () => Promise<void>;
}

const setHeader = (token: string | null) => {
  if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete api.defaults.headers.common.Authorization;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isLoading: true,

      setTokens: (accessToken, refreshToken) => {
        setHeader(accessToken);
        set({ accessToken, refreshToken, isAuthenticated: true });
      },

      setUser: (user) => set({ user }),

      login: async (email, password) => {
        const { data } = await api.post('/api/v1/auth/login', { email, password });
        setHeader(data.accessToken);
        set({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken, isAuthenticated: true, isLoading: false });
        return data.user;
      },

      register: async (email, password, name, role) => {
        const { data } = await api.post('/api/v1/auth/register', { email, password, name, role });
        setHeader(data.accessToken);
        set({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken, isAuthenticated: true, isLoading: false });
        return data.user;
      },

      logout: () => {
        disconnectSocket();
        setHeader(null);
        set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false, isLoading: false });
      },

      // On page load: if we have a token, check it (the API interceptor refreshes it if expired).
      bootstrap: async () => {
        const { accessToken } = get();
        if (!accessToken) {
          set({ isLoading: false, isAuthenticated: false });
          return;
        }
        setHeader(accessToken);
        await get().fetchUser();
      },

      fetchUser: async () => {
        try {
          const { data } = await api.get('/api/v1/auth/me');
          set({ user: data.user, isAuthenticated: true, isLoading: false });
        } catch {
          get().logout();
        }
      },
    }),
    {
      name: 'hiresync-auth',
      partialize: (state) => ({ accessToken: state.accessToken, refreshToken: state.refreshToken }),
    }
  )
);

// Keep the store in sync with token refreshes and forced logouts from the API layer.
window.addEventListener('hiresync:token', (e) => {
  const { accessToken, refreshToken } = (e as CustomEvent).detail;
  useAuthStore.setState({ accessToken, refreshToken });
});
window.addEventListener('hiresync:logout', () => useAuthStore.getState().logout());

export const canHost = (role?: UserRole) => !!role && role !== 'candidate';
