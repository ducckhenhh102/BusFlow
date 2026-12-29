import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button, useAuth } from '@busflow/ui';

interface PassengerAuthFormProps {
  mode: 'login' | 'register';
  onModeChange: (mode: 'login' | 'register') => void;
  onSuccess: () => void;
}

export function PassengerAuthForm({ mode, onModeChange, onSuccess }: PassengerAuthFormProps) {
  const { login, register } = useAuth();
  const [tenDangNhap, setTenDangNhap] = useState('0912345678');
  const [matKhau, setMatKhau] = useState('BusFlow@2026!');

  const [hoTen, setHoTen] = useState('');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [email, setEmail] = useState('');
  const [regMatKhau, setRegMatKhau] = useState('');
  const [confirmMatKhau, setConfirmMatKhau] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (next: 'login' | 'register') => {
    setError('');
    onModeChange(next);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(tenDangNhap.trim(), matKhau);
      onSuccess();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Sai số điện thoại hoặc mật khẩu. Vui lòng kiểm tra lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = hoTen.trim();
    const cleanPhone = soDienThoai.trim();
    if (cleanName.length < 2) {
      setError('Vui lòng nhập họ và tên tối thiểu 2 ký tự.');
      return;
    }
    if (!/^[0-9]{9,15}$/.test(cleanPhone)) {
      setError('Số điện thoại phải gồm từ 9 đến 15 chữ số.');
      return;
    }
    if (regMatKhau.length < 8) {
      setError('Mật khẩu cần tối thiểu 8 ký tự.');
      return;
    }
    if (regMatKhau !== confirmMatKhau) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!register) {
      setError('Chức năng đăng ký hiện chưa khả dụng.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        hoTen: cleanName,
        soDienThoai: cleanPhone,
        email: email.trim() || undefined,
        matKhau: regMatKhau,
      });
      onSuccess();
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setError(Array.isArray(msg) ? msg.join(', ') : msg || 'Không thể đăng ký tài khoản. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200/70">
        <button
          type="button"
          onClick={() => switchMode('login')}
          className={`py-2 text-sm font-semibold rounded-lg transition-all ${
            mode === 'login'
              ? 'bg-white text-sky-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Đăng nhập
        </button>
        <button
          type="button"
          onClick={() => switchMode('register')}
          className={`py-2 text-sm font-semibold rounded-lg transition-all ${
            mode === 'register'
              ? 'bg-white text-sky-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Đăng ký tài khoản
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {mode === 'login' ? (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Số điện thoại</label>
            <input
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
              placeholder="Nhập số điện thoại"
              value={tenDangNhap}
              onChange={(e) => setTenDangNhap(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mật khẩu</label>
            <input
              type="password"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
              placeholder="Nhập mật khẩu"
              value={matKhau}
              onChange={(e) => setMatKhau(e.target.value)}
              required
            />
          </div>
          <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-100 text-xs text-slate-600">
            Tài khoản thử nghiệm: <strong className="text-slate-900">0912345678</strong> · Mật khẩu:{' '}
            <strong className="text-slate-900">BusFlow@2026!</strong>
          </div>
          <Button type="submit" variant="primary" className="w-full py-2.5" disabled={submitting}>
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </Button>
          <p className="text-center text-xs text-slate-500">
            Chưa có tài khoản?{' '}
            <button
              type="button"
              onClick={() => switchMode('register')}
              className="font-semibold text-sky-600 hover:text-sky-700 hover:underline"
            >
              Đăng ký ngay
            </button>
          </p>
        </form>
      ) : (
        <form onSubmit={handleRegister} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Họ và tên *</label>
            <input
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
              placeholder="Nguyễn Văn An"
              value={hoTen}
              onChange={(e) => setHoTen(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Số điện thoại *</label>
            <input
              type="tel"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
              placeholder="09xxxxxxxx"
              value={soDienThoai}
              onChange={(e) => setSoDienThoai(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email (không bắt buộc)</label>
            <input
              type="email"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
              placeholder="ban@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mật khẩu *</label>
              <input
                type="password"
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                placeholder="Tối thiểu 8 ký tự"
                value={regMatKhau}
                onChange={(e) => setRegMatKhau(e.target.value)}
                required
                minLength={8}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nhập lại mật khẩu *</label>
              <input
                type="password"
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                placeholder="Nhập lại mật khẩu"
                value={confirmMatKhau}
                onChange={(e) => setConfirmMatKhau(e.target.value)}
                required
                minLength={8}
              />
            </div>
          </div>
          <Button type="submit" variant="primary" className="w-full py-2.5" disabled={submitting}>
            {submitting ? 'Đang tạo tài khoản...' : 'Tạo tài khoản hành khách'}
          </Button>
          <p className="text-center text-xs text-slate-500">
            Đã có tài khoản?{' '}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="font-semibold text-sky-600 hover:text-sky-700 hover:underline"
            >
              Đăng nhập ngay
            </button>
          </p>
        </form>
      )}
    </div>
  );
}

export function AuthPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-7 space-y-5">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {mode === 'login' ? 'Đăng nhập BusFlow' : 'Đăng ký tài khoản hành khách'}
          </h1>
          <p className="text-xs text-slate-500">
            {mode === 'login'
              ? 'Quản lý vé điện tử, tích điểm và đổi hủy chuyến dễ dàng.'
              : 'Tạo tài khoản miễn phí để đặt vé nhanh và tích lũy điểm thưởng.'}
          </p>
        </div>

        <PassengerAuthForm
          mode={mode}
          onModeChange={(next) => {
            setMode(next);
            navigate(next === 'register' ? '/register' : '/login', { replace: true });
          }}
          onSuccess={() => navigate('/')}
        />
      </div>
    </div>
  );
}
