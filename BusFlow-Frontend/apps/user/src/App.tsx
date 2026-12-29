import React, { useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { Button, Modal, useAuth } from '@busflow/ui';
import { CheckoutPage } from './pages/CheckoutPage';
import { MyTicketsPage } from './pages/MyTicketsPage';
import { SandboxPayPage } from './pages/SandboxPayPage';
import { SearchPage } from './pages/SearchPage';
import { TripSeatMapPage } from './pages/TripSeatMapPage';
import { CancelReschedulePage } from './pages/CancelReschedulePage';
import { ReviewTripPage } from './pages/ReviewTripPage';
import { ChatbotWidget } from './components/ChatbotWidget';

export function App() {
  const { user, login, logout } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [tenDangNhap, setTenDangNhap] = useState('0912345678');
  const [matKhau, setMatKhau] = useState('BusFlow@2026!');
  const [loginErr, setLoginErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr('');
    setSubmitting(true);
    try {
      await login(tenDangNhap, matKhau);
      setLoginOpen(false);
    } catch {
      setLoginErr('Sai số điện thoại hoặc mật khẩu. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const navCls = ({ isActive }: { isActive: boolean }) =>
    `px-3.5 py-2 rounded-xl text-sm font-semibold transition-all ${
      isActive
        ? 'bg-blue-50 text-blue-700'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
    }`;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-md shadow-orange-500/25 group-hover:scale-105 transition-transform">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 6v6" />
                  <path d="M15 6v6" />
                  <path d="M2 12h19.6" />
                  <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                  <circle cx="7" cy="18" r="2" />
                  <path d="M9 18h5" />
                  <circle cx="16" cy="18" r="2" />
                </svg>
              </span>
              <span className="font-extrabold text-xl tracking-tight text-slate-900">
                Bus<span className="text-blue-600">Flow</span>
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <NavLink to="/" end className={navCls}>Tìm chuyến</NavLink>
              <NavLink to="/my-tickets" className={navCls}>Vé của tôi</NavLink>
              <NavLink to="/cancel-reschedule" className={navCls}>Hủy/Đổi vé</NavLink>
              <NavLink to="/reviews" className={navCls}>Đánh giá</NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/admin/"
              className="hidden sm:inline-flex text-xs font-semibold text-slate-500 hover:text-blue-700 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Điều hành
            </a>
            {user ? (
              <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                  {(user.hoTen || 'U').slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="text-xs font-bold text-slate-900">{user.hoTen}</div>
                  <div className="text-[11px] text-slate-500">{user.tenDangNhap}</div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition-colors"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <Button variant="primary" onClick={() => setLoginOpen(true)}>
                Đăng nhập
              </Button>
            )}
          </div>
        </div>
        <nav className="flex md:hidden items-center gap-1 px-4 pb-2 overflow-x-auto">
          <NavLink to="/" end className={navCls}>Tìm chuyến</NavLink>
          <NavLink to="/my-tickets" className={navCls}>Vé của tôi</NavLink>
          <NavLink to="/cancel-reschedule" className={navCls}>Hủy/Đổi vé</NavLink>
          <NavLink to="/reviews" className={navCls}>Đánh giá</NavLink>
        </nav>
      </header>

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/trips/:maChuyen/seats" element={<TripSeatMapPage />} />
          <Route path="/checkout/:maDatVe" element={<CheckoutPage />} />
          <Route path="/sandbox-pay" element={<SandboxPayPage />} />
          <Route path="/my-tickets" element={<MyTicketsPage />} />
          <Route path="/cancel-reschedule" element={<CancelReschedulePage />} />
          <Route path="/reviews" element={<ReviewTripPage />} />
        </Routes>
      </main>

      <footer className="border-t border-slate-200/80 bg-white mt-16 pb-14 sm:pb-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 sm:pr-44 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="font-semibold text-slate-700">BusFlow Passenger Portal — Đặt vé xe khách liên tỉnh trực tuyến</div>
          <div className="flex items-center gap-4">
            <span>Hotline 24/7: <strong className="text-orange-600">1900-6067</strong></span>
            <a href="/" className="hover:text-blue-600">Trang chủ</a>
            <a href="/admin/" className="hover:text-blue-600">Cổng điều hành</a>
          </div>
        </div>
      </footer>

      <Modal open={loginOpen} title="Đăng nhập hành khách BusFlow" onClose={() => setLoginOpen(false)}>
        <form onSubmit={handleLogin} className="space-y-4">
          {loginErr && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {loginErr}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Số điện thoại / Tên đăng nhập</label>
            <input
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              value={tenDangNhap}
              onChange={(e) => setTenDangNhap(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mật khẩu</label>
            <input
              type="password"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              value={matKhau}
              onChange={(e) => setMatKhau(e.target.value)}
              required
            />
          </div>
          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-blue-800">
            Tài khoản mẫu: <code className="font-bold">0912345678</code> / <code className="font-bold">BusFlow@2026!</code>
          </div>
          <Button type="submit" variant="primary" className="w-full py-2.5" disabled={submitting}>
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập ngay'}
          </Button>
        </form>
      </Modal>

      <ChatbotWidget />
    </div>
  );
}

export default App;
