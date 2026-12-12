import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient, clearStoredTokens, getStoredAccessToken, setStoredTokens } from './api';

export interface AuthUser {
  maNguoiDung: string;
  tenDangNhap: string;
  vaiTro: string;
  chucVu?: string | null;
  maNhanVien?: string | null;
  maKhachHang?: string | null;
  hoTen: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (tenDangNhap: string, matKhau: string) => Promise<AuthUser>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  login: async () => {
    throw new Error('AuthProvider missing');
  },
  logout: () => undefined,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(getStoredAccessToken()));

  useEffect(() => {
    const token = getStoredAccessToken();
    if (!token) {
      setLoading(false);
      return;
    }
    apiClient
      .get('/api/v1/auth/me')
      .then((res) => setUser(res.data))
      .catch(() => {
        clearStoredTokens();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (tenDangNhap: string, matKhau: string): Promise<AuthUser> => {
    const res = await apiClient.post('/api/v1/auth/login', { tenDangNhap, matKhau });
    setStoredTokens(res.data.accessToken, res.data.refreshToken);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    clearStoredTokens();
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
