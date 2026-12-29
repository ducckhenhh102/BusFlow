'use client';

import React, { useEffect, useState } from 'react';

interface LandingUser {
  hoTen: string;
  tenDangNhap: string;
}

const TOKEN_KEY = 'busflow_access_token';
const REFRESH_KEY = 'busflow_refresh_token';

function useLandingAuth() {
  const [user, setUser] = useState<LandingUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const token = typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_KEY) : null;
    if (!token) {
      setReady(true);
      return;
    }
    fetch('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data && data.tenDangNhap) {
          setUser({ hoTen: data.hoTen || data.tenDangNhap, tenDangNhap: data.tenDangNhap });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const logout = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(REFRESH_KEY);
    }
    setUser(null);
    window.dispatchEvent(new Event('busflow-auth-changed'));
  };

  useEffect(() => {
    const onSync = () => {
      const token = window.localStorage.getItem(TOKEN_KEY);
      if (!token) setUser(null);
    };
    window.addEventListener('busflow-auth-changed', onSync);
    window.addEventListener('storage', onSync);
    return () => {
      window.removeEventListener('busflow-auth-changed', onSync);
      window.removeEventListener('storage', onSync);
    };
  }, []);

  return { user, ready, logout };
}

export function LandingHeaderAuth() {
  const { user, ready, logout } = useLandingAuth();

  if (!ready) {
    return (
      <a href="/app/" className="bf-btn-cta">
        Đặt vé ngay
      </a>
    );
  }

  if (user) {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
        <a
          href="/app/my-tickets"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            textDecoration: 'none',
            padding: '5px 12px 5px 6px',
            borderRadius: 999,
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
          }}
        >
          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: '#0064d2',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {user.hoTen.slice(0, 1).toUpperCase()}
          </span>
          <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user.hoTen}
          </span>
        </a>
        <button
          type="button"
          onClick={logout}
          style={{
            border: 'none',
            background: 'transparent',
            color: '#64748b',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            padding: '6px 8px',
          }}
        >
          Đăng xuất
        </button>
        <a href="/app/" className="bf-btn-cta">
          Đặt vé ngay
        </a>
      </div>
    );
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <a href="/app/register" className="bf-btn-outline">
        Đăng ký
      </a>
      <a href="/app/" className="bf-btn-cta">
        Đặt vé ngay
      </a>
    </div>
  );
}

export function LandingMemberLink({
  guestLabel,
  memberLabel,
  style,
}: {
  guestLabel: string;
  memberLabel: string;
  style?: React.CSSProperties;
}) {
  const { user } = useLandingAuth();
  if (user) {
    return (
      <a href="/app/my-tickets" style={style}>
        {memberLabel}
      </a>
    );
  }
  return (
    <a href="/app/register" style={style}>
      {guestLabel}
    </a>
  );
}
