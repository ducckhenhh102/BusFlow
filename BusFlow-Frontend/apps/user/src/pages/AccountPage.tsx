import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiClient, useAuth } from '@busflow/ui';
import { useQueryClient } from '@tanstack/react-query';

export default function AccountPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const cache = useQueryClient();
  const [register, toggle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const soDienThoai = String(fields.get('phone')).trim();
    const matKhau = String(fields.get('password'));
    setBusy(true);
    setError('');
    try {
      if (register) {
        await apiClient.post('/api/v1/auth/register', {
          hoTen: String(fields.get('name')).trim(),
          soDienThoai,
          matKhau,
        });
        toggle(false);
      }
      cache.clear();
      await login(soDienThoai, matKhau);
      navigate(state?.from || '/my-tickets', { replace: true });
    } catch {
      setError('Không thể tiếp tục. Kiểm tra thông tin tài khoản và kết nối.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="mx-auto my-12 max-w-sm rounded-xl bg-white border p-6 space-y-4" onSubmit={submit}>
      <h1 className="text-xl font-semibold">{register ? 'Tạo tài khoản hành khách' : 'Đăng nhập BusFlow'}</h1>
      {register && (
        <label className="block">
          Họ tên
          <input className="w-full border rounded p-2" name="name" required minLength={2} autoComplete="name" />
        </label>
      )}
      <label className="block">
        Số điện thoại
        <input
          className="w-full border rounded p-2"
          name="phone"
          required
          pattern="[0-9]{9,15}"
          autoComplete="username"
          inputMode="tel"
        />
      </label>
      <label className="block">
        Mật khẩu
        <input
          className="w-full border rounded p-2"
          name="password"
          type="password"
          required
          minLength={register ? 8 : 1}
          autoComplete={register ? 'new-password' : 'current-password'}
        />
      </label>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <button disabled={busy} className="w-full rounded bg-blue-700 text-white p-2">
        {register ? 'Đăng ký' : 'Đăng nhập'}
      </button>
      <button
        type="button"
        disabled={busy}
        className="text-blue-700"
        onClick={() => {
          toggle(!register);
          setError('');
        }}
      >
        {register ? 'Đã có tài khoản? Đăng nhập' : 'Tạo tài khoản mới'}
      </button>
    </form>
  );
}
