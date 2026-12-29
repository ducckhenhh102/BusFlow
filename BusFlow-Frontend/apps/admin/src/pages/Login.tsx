import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bus, Eye, EyeOff, Lock, ShieldCheck, User, ArrowRight, Activity, Layers, CreditCard } from 'lucide-react';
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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* LEFT BRAND SHOWCASE */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-slate-950 text-white p-12 flex-col justify-between">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(800px 420px at 85% 10%, rgba(59,130,246,0.32), transparent 60%), radial-gradient(600px 380px at 10% 95%, rgba(249,115,22,0.22), transparent 60%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shadow-lg shadow-orange-500/30">
              <Bus className="w-5 h-5 text-white" />
            </span>
            <div>
              <div className="font-extrabold text-xl tracking-tight leading-none">BusFlow</div>
              <div className="text-[11px] font-semibold text-sky-300 uppercase tracking-widest mt-1">
                Operations Control Center
              </div>
            </div>
          </div>
          <a
            href="/"
            className="text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 transition-colors"
          >
            ← Về trang chủ
          </a>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/25 text-xs font-semibold text-sky-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Phân quyền chuẩn RBAC đa phòng ban
          </span>
          <h2 className="text-4xl font-extrabold tracking-tight leading-tight">
            Điều hành vận tải liên tỉnh <span className="text-orange-400">chính xác theo thời gian thực</span>
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Tập trung toàn bộ tuyến đường, đội xe 2 tầng, phân công kíp lái có kiểm soát xung đột, soát vé QR, hàng ký gửi và đối soát hoàn tiền trên một nền tảng duy nhất.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <Activity className="w-4 h-4 text-emerald-400 mb-2" />
              <div className="text-lg font-extrabold">Real-time</div>
              <div className="text-xs text-slate-400 mt-0.5">Khóa ghế & Audit log</div>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <Layers className="w-4 h-4 text-sky-400 mb-2" />
              <div className="text-lg font-extrabold">26 Bảng</div>
              <div className="text-xs text-slate-400 mt-0.5">Chuẩn PostgreSQL GiST</div>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <CreditCard className="w-4 h-4 text-orange-400 mb-2" />
              <div className="text-lg font-extrabold">Atomic</div>
              <div className="text-xs text-slate-400 mt-0.5">Đối soát & Hoàn tiền</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-5">
          <span>BusFlow Enterprise Operations v2.0</span>
          <a href="/app/" className="text-sky-300 hover:text-sky-200 font-semibold">
            Mở Cổng đặt vé hành khách →
          </a>
        </div>
      </div>

      {/* RIGHT LOGIN FORM */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 mb-2">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white">
              <Bus className="w-5 h-5" />
            </span>
            <span className="font-extrabold text-xl text-slate-900">BusFlow Admin</span>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white p-7 sm:p-8 rounded-2xl shadow-xl shadow-slate-200/70 border border-slate-200/80 space-y-5"
          >
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                BusFlow Quản Trị Điều Hành
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Đăng nhập bằng tài khoản nội bộ để truy cập phân hệ của bạn.
              </p>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Tên đăng nhập
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    className="w-full border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white"
                    placeholder="Ví dụ: admin, dieuhanh, ketoan..."
                    value={tenDangNhap}
                    onChange={(e) => setTenDangNhap(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="w-full border border-slate-200 rounded-xl pl-10 pr-10 py-2.5 text-sm bg-slate-50/70 focus:bg-white"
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
              <ArrowRight className="w-4 h-4" />
            </Button>

            {/* QUICK DEMO ROLE CHIPS */}
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Điền nhanh tài khoản thử nghiệm
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => quickFill(acc.username)}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-transparent hover:border-blue-200 transition-colors"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </form>

          <div className="text-center text-xs text-slate-500">
            Bạn là hành khách muốn đặt vé?{' '}
            <a href="/app/" className="font-bold text-blue-600 hover:underline">
              Chuyển sang BusFlow Passenger →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
