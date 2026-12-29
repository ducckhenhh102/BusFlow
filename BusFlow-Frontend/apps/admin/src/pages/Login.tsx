import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { BarChart3, Bus, CalendarClock, Eye, EyeOff, Lock, Ticket, User } from 'lucide-react';
import { Button, useAuth } from '@busflow/ui';

const DEMO_ACCOUNTS = [
  { label: 'Admin', username: 'admin' },
  { label: 'Điều hành', username: 'dieuhanh' },
  { label: 'Kế toán', username: 'ketoan' },
  { label: 'Bán vé', username: 'banve' },
  { label: 'CSKH', username: 'cskh' },
  { label: 'Tài xế', username: 'taixe1' },
];

export default function Login() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [tenDangNhap, setTenDangNhap] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user && user.vaiTro !== 'HANH_KHACH') {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(tenDangNhap, matKhau);
      navigate('/routes');
    } catch {
      setError('Đăng nhập thất bại. Vui lòng kiểm tra tài khoản và mật khẩu.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (username: string) => {
    setTenDangNhap(username);
    setMatKhau('BusFlow@2026!');
    setError('');
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F6F8FB]">
      {/* LEFT BRIGHT SHOWCASE PANEL */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 bg-gradient-to-br from-sky-50 via-white to-teal-50/70 text-slate-900 p-12 flex-col justify-between border-r border-slate-200/80">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-sky-600 text-white shadow-sm flex items-center justify-center">
              <Bus className="w-5 h-5" />
            </span>
            <div>
              <span className="font-bold text-xl tracking-tight text-slate-900 block leading-none">
                BusFlow
              </span>
              <span className="text-[11px] font-medium text-sky-600">Quản trị vận tải</span>
            </div>
          </div>
          <a
            href="/"
            className="text-xs font-medium text-slate-500 hover:text-sky-700 transition-colors px-3 py-1.5 rounded-lg hover:bg-white/80"
          >
            ← Trang chủ
          </a>
        </div>

        <div className="max-w-xl space-y-7">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-100/80 text-sky-700 text-xs font-semibold">
            Trung tâm điều hành BusFlow
          </div>
          <h2 className="text-4xl font-bold leading-tight tracking-tight text-slate-900">
            Quản trị vận tải rõ ràng, nhẹ nhàng và đồng bộ
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Không gian làm việc tập trung dành cho ban lãnh đạo, phòng điều độ, nhân viên bán vé tại quầy, đội ngũ tài xế và kế toán đối soát.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-2">
            <div className="bg-white/90 rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center mb-3">
                <CalendarClock className="w-4 h-4" />
              </div>
              <div className="font-semibold text-sm text-slate-900">Điều độ</div>
              <div className="text-xs text-slate-500 mt-1">Tuyến, xe &amp; kíp lái</div>
            </div>
            <div className="bg-white/90 rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-3">
                <Ticket className="w-4 h-4" />
              </div>
              <div className="font-semibold text-sm text-slate-900">Khai thác</div>
              <div className="text-xs text-slate-500 mt-1">Bán vé, QR &amp; ký gửi</div>
            </div>
            <div className="bg-white/90 rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div className="font-semibold text-sm text-slate-900">Tài chính</div>
              <div className="text-xs text-slate-500 mt-1">Doanh thu &amp; đối soát</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-200/70 pt-5">
          <span>BusFlow Operations Portal</span>
          <a href="/app/" className="text-sky-600 hover:text-sky-700 hover:underline font-semibold">
            Cổng đặt vé hành khách →
          </a>
        </div>
      </div>

      {/* RIGHT LOGIN FORM */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-sky-600 text-white shadow-sm flex items-center justify-center">
              <Bus className="w-4 h-4" />
            </span>
            <span className="font-bold text-xl text-slate-900">BusFlow Admin</span>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white p-8 rounded-2xl border border-slate-200/90 shadow-sm space-y-5"
          >
            <div className="border-b border-slate-100 pb-4">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                BusFlow Quản Trị Điều Hành
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Đăng nhập tài khoản nhân sự nội bộ để tiếp tục.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Tên đăng nhập
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    className="w-full border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-colors"
                    placeholder="Nhập tên đăng nhập"
                    value={tenDangNhap}
                    onChange={(e) => setTenDangNhap(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="w-full border border-slate-200 rounded-xl pl-10 pr-10 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-colors"
                    placeholder="Nhập mật khẩu"
                    value={matKhau}
                    onChange={(e) => setMatKhau(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Hiện/ẩn mật khẩu"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <Button type="submit" variant="primary" className="w-full py-2.5 text-sm" disabled={submitting}>
              {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
            </Button>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Chọn nhanh vai trò thử nghiệm
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => quickFill(acc.username)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 hover:bg-sky-50 text-slate-600 hover:text-sky-700 border border-slate-200 hover:border-sky-300 transition-colors"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </form>

          <div className="text-center text-xs text-slate-500">
            Cổng đặt vé hành khách:{' '}
            <a href="/app/" className="font-semibold text-sky-600 hover:text-sky-700 hover:underline">
              BusFlow Passenger
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
