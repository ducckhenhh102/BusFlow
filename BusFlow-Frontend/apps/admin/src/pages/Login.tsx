import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bus, Eye, EyeOff, Lock, User } from 'lucide-react';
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
  const { login } = useAuth();
  const navigate = useNavigate();
  const [tenDangNhap, setTenDangNhap] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F7F6F2]">
      {/* LEFT EXECUTIVE PANEL */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 bg-[#111318] text-white p-12 flex-col justify-between border-r border-[#B58A4A]/30">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-3">
            <span className="w-9 h-9 rounded-md bg-[#1B1F29] border border-[#D4AF6A]/45 text-[#D4AF6A] flex items-center justify-center">
              <Bus className="w-4 h-4" />
            </span>
            <span className="font-serif font-bold text-xl tracking-tight">BusFlow</span>
          </div>
          <a
            href="/"
            className="text-xs font-medium text-stone-400 hover:text-[#D4AF6A] transition-colors"
          >
            ← Trang chủ
          </a>
        </div>

        <div className="max-w-lg space-y-6">
          <div className="flex items-center gap-3">
            <span className="w-8 h-px bg-[#B58A4A]" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF6A]">
              Trung tâm điều hành
            </span>
          </div>
          <h2 className="font-serif text-4xl font-semibold leading-tight text-white">
            Quản trị vận tải chuẩn xác và minh bạch
          </h2>
          <p className="text-sm text-stone-400 leading-relaxed">
            Hệ thống điều hành tập trung dành cho ban lãnh đạo, phòng điều vận, bán vé tại quầy, đội ngũ tài xế và kế toán đối soát.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/10">
            <div>
              <div className="font-serif text-xl font-semibold text-[#D4AF6A]">Điều độ</div>
              <div className="text-xs text-stone-400 mt-1">Tuyến, xe &amp; kíp lái</div>
            </div>
            <div>
              <div className="font-serif text-xl font-semibold text-[#D4AF6A]">Khai thác</div>
              <div className="text-xs text-stone-400 mt-1">Bán vé, QR &amp; ký gửi</div>
            </div>
            <div>
              <div className="font-serif text-xl font-semibold text-[#D4AF6A]">Tài chính</div>
              <div className="text-xs text-stone-400 mt-1">Doanh thu &amp; đối soát</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-stone-500 border-t border-white/10 pt-5">
          <span>BusFlow Operations Portal</span>
          <a href="/app/" className="text-[#D4AF6A] hover:underline font-medium">
            Cổng đặt vé hành khách →
          </a>
        </div>
      </div>

      {/* RIGHT LOGIN FORM */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-[#14171F] text-[#D4AF6A] flex items-center justify-center">
              <Bus className="w-4 h-4" />
            </span>
            <span className="font-serif font-bold text-xl text-[#14171F]">BusFlow Admin</span>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white p-8 rounded-xl border border-[#E6E2D8] shadow-sm space-y-5"
          >
            <div className="border-b border-[#E6E2D8] pb-4">
              <h1 className="font-serif text-2xl font-semibold text-[#14171F]">
                BusFlow Quản Trị Điều Hành
              </h1>
              <p className="text-xs text-stone-500 mt-1">
                Đăng nhập tài khoản nhân sự nội bộ để tiếp tục.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-widest text-stone-500 mb-1.5">
                  Tên đăng nhập
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    className="w-full border border-[#E6E2D8] rounded-lg pl-10 pr-3.5 py-2.5 text-sm bg-[#FAF9F6] focus:bg-white"
                    placeholder="Nhập tên đăng nhập"
                    value={tenDangNhap}
                    onChange={(e) => setTenDangNhap(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-widest text-stone-500 mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="w-full border border-[#E6E2D8] rounded-lg pl-10 pr-10 py-2.5 text-sm bg-[#FAF9F6] focus:bg-white"
                    placeholder="Nhập mật khẩu"
                    value={matKhau}
                    onChange={(e) => setMatKhau(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Hiện/ẩn mật khẩu"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-800"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <Button type="submit" variant="primary" className="w-full py-2.5 text-sm" disabled={submitting}>
              {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
            </Button>

            <div className="pt-4 border-t border-stone-100 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-stone-400">
                Chọn nhanh vai trò thử nghiệm
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => quickFill(acc.username)}
                    className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#FAF9F6] hover:bg-[#14171F] text-stone-700 hover:text-white border border-[#E6E2D8] hover:border-[#14171F] transition-colors"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </form>

          <div className="text-center text-xs text-stone-500">
            Cổng đặt vé hành khách:{' '}
            <a href="/app/" className="font-semibold text-[#9A7136] hover:underline">
              BusFlow Passenger
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
