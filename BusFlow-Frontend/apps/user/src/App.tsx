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
      setLoginErr('Sai số điện thoại hoặc mật khẩu. Vui lòng kiểm tra lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const navCls = ({ isActive }: { isActive: boolean }) =>
    `px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
      isActive
        ? 'bg-sky-50 text-sky-700 font-semibold'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
    }`;

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col text-slate-800">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm shadow-sky-600/20">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 6v6" />
                  <path d="M15 6v6" />
                  <path d="M2 12h19.6" />
                  <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                  <circle cx="7" cy="18" r="2" />
                  <path d="M9 18h5" />
                  <circle cx="16" cy="18" r="2" />
                </svg>
              </span>
              <span className="font-bold text-xl tracking-tight text-slate-900">
                Bus<span className="text-sky-600">Flow</span>
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <NavLink to="/" end className={navCls}>Tìm chuyến</NavLink>
              <NavLink to="/my-tickets" className={navCls}>Vé của tôi</NavLink>
              <NavLink to="/cancel-reschedule" className={navCls}>Hủy / Đổi vé</NavLink>
              <NavLink to="/reviews" className={navCls}>Đánh giá</NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/admin/"
              className="hidden sm:inline-block text-xs font-medium text-slate-500 hover:text-sky-700 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Quản trị
            </a>
            {user ? (
              <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
                <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-700 text-xs font-bold flex items-center justify-center">
                  {(user.hoTen || 'K').slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="text-xs font-semibold text-slate-800">{user.hoTen}</div>
                  <div className="text-[11px] text-slate-500">{user.tenDangNhap}</div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="text-xs font-medium text-slate-500 hover:text-rose-600 px-2 py-1 rounded-lg hover:bg-rose-50 transition-colors"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <Button variant="primary" onClick={() => setLoginOpen(true)} className="px-4 py-2 text-sm">
                Đăng nhập
              </Button>
            )}
          </div>
        </div>
        <nav className="flex md:hidden items-center gap-1 px-4 pb-2 overflow-x-auto border-t border-slate-100 pt-1.5">
          <NavLink to="/" end className={navCls}>Tìm chuyến</NavLink>
          <NavLink to="/my-tickets" className={navCls}>Vé của tôi</NavLink>
          <NavLink to="/cancel-reschedule" className={navCls}>Hủy / Đổi vé</NavLink>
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

      <footer className="border-t border-slate-200/80 bg-white mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 sm:pr-44 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <span className="font-bold text-sm text-slate-800">BusFlow</span>
            <span className="text-slate-300">·</span>
            <span>Đặt vé xe khách liên tỉnh trực tuyến</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Tổng đài: <strong className="text-sky-700">1900 6067</strong></span>
            <a href="/" className="hover:text-sky-700">Trang chủ</a>
            <a href="/admin/" className="hover:text-sky-700">Quản trị</a>
          </div>
        </div>
      </footer>

      <Modal open={loginOpen} title="Đăng nhập tài khoản hành khách" onClose={() => setLoginOpen(false)}>
        <form onSubmit={handleLogin} className="space-y-4">
          {loginErr && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {loginErr}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Số điện thoại</label>
            <input
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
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
        </form>
      </Modal>

      <ChatbotWidget />
    </div>
  );
}

export default App;
