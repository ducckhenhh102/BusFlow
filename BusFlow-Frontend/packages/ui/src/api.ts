import axios from 'axios';

const API_BASE =
  (typeof import.meta !== 'undefined' && (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL) ||
  '';

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

const TOKEN_KEY = 'busflow_access_token';
const REFRESH_KEY = 'busflow_refresh_token';

export function getStoredAccessToken(): string | null {
  return typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_KEY) : null;
}

export function setStoredTokens(accessToken: string, refreshToken?: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_KEY, accessToken);
  if (refreshToken) {
    window.localStorage.setItem(REFRESH_KEY, refreshToken);
  }
}

export function clearStoredTokens(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
}

apiClient.interceptors.request.use((config) => {
  const token = getStoredAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config as { _retry?: boolean; headers?: Record<string, string> } | undefined;
    if (error.response?.status === 401 && original && !original._retry && typeof window !== 'undefined') {
      const refreshToken = window.localStorage.getItem(REFRESH_KEY);
      if (refreshToken) {
        original._retry = true;
        try {
          const r = await axios.post(`${API_BASE}/api/v1/auth/refresh`, { refreshToken });
          setStoredTokens(r.data.accessToken, r.data.refreshToken);
          original.headers = original.headers || {};
          original.headers.Authorization = `Bearer ${r.data.accessToken}`;
          return apiClient(original);
        } catch {
          clearStoredTokens();
        }
      }
    }
    return Promise.reject(error);
  },
);
