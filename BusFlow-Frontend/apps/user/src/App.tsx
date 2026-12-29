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
    `px-3 py-1.5 text-sm font-medium transition-colors border-b-2 ${
      isActive
        ? 'text-[#14171F] border-[#B58A4A]'
        : 'text-stone-500 border-transparent hover:text-[#14171F]'
    }`;

  return (
    <div className="min-h-screen bg-[#F7F6F2] flex flex-col text-[#14171F]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E6E2D8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-18 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-10">
            <Link to="/" className="inline-flex items-center gap-3 group">
              <span className="w-8 h-8 rounded-md bg-[#14171F] text-[#D4AF6A] flex items-center justify-center border border-[#B58A4A]/40">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 6v6" />
                  <path d="M15 6v6" />
                  <path d="M2 12h19.6" />
                  <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                  <circle cx="7" cy="18" r="2" />
                  <path d="M9 18h5" />
                  <circle cx="16" cy="18" r="2" />
                </svg>
              </span>
              <span className="font-serif font-bold text-xl tracking-tight text-[#14171F]">
                BusFlow
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-4">
              <NavLink to="/" end className={navCls}>Tìm chuyến</NavLink>
              <NavLink to="/my-tickets" className={navCls}>Vé của tôi</NavLink>
              <NavLink to="/cancel-reschedule" className={navCls}>Hủy / Đổi vé</NavLink>
              <NavLink to="/reviews" className={navCls}>Đánh giá</NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="/admin/"
              className="hidden sm:inline-block text-xs font-medium text-stone-500 hover:text-[#14171F] transition-colors"
            >
              Quản trị
            </a>
            {user ? (
              <div className="flex items-center gap-3 pl-4 border-l border-[#E6E2D8]">
                <div className="w-8 h-8 rounded-full bg-[#14171F] text-[#D4AF6A] text-xs font-semibold flex items-center justify-center">
                  {(user.hoTen || 'K').slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="text-xs font-semibold text-[#14171F]">{user.hoTen}</div>
                  <div className="text-[11px] text-stone-500">{user.tenDangNhap}</div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="text-xs font-medium text-stone-500 hover:text-rose-800 transition-colors"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <Button variant="primary" onClick={() => setLoginOpen(true)} className="px-5 py-2 text-xs uppercase tracking-wider">
                Đăng nhập
              </Button>
            )}
          </div>
        </div>
        <nav className="flex md:hidden items-center gap-4 px-4 pb-2.5 overflow-x-auto border-t border-stone-100 pt-2">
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

      <footer className="border-t border-[#E6E2D8] bg-white mt-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 sm:pr-44 py-7 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500">
          <div className="flex items-center gap-3">
            <span className="font-serif font-bold text-sm text-[#14171F]">BusFlow</span>
            <span className="text-stone-300">|</span>
            <span>Dịch vụ vận tải hành khách hạng thương gia</span>
          </div>
          <div className="flex items-center gap-5">
            <span>Tổng đài: <strong className="text-[#14171F]">1900 6067</strong></span>
            <a href="/" className="hover:text-[#14171F]">Trang chủ</a>
            <a href="/admin/" className="hover:text-[#14171F]">Điều hành</a>
          </div>
        </div>
      </footer>

      <Modal open={loginOpen} title="Đăng nhập thành viên BusFlow" onClose={() => setLoginOpen(false)}>
        <form onSubmit={handleLogin} className="space-y-4">
          {loginErr && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
              {loginErr}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">Số điện thoại</label>
            <input
              className="w-full border border-[#E6E2D8] rounded-lg px-3.5 py-2.5 text-sm bg-[#FAF9F6] focus:bg-white focus:outline-none focus:border-[#B58A4A]"
              value={tenDangNhap}
              onChange={(e) => setTenDangNhap(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">Mật khẩu</label>
            <input
              type="password"
              className="w-full border border-[#E6E2D8] rounded-lg px-3.5 py-2.5 text-sm bg-[#FAF9F6] focus:bg-white focus:outline-none focus:border-[#B58A4A]"
              value={matKhau}
              onChange={(e) => setMatKhau(e.target.value)}
              required
            />
          </div>
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] text-xs text-stone-600">
            Tài khoản thử nghiệm: <strong className="text-stone-900">0912345678</strong> · Mật khẩu:{' '}
            <strong className="text-stone-900">BusFlow@2026!</strong>
          </div>
          <Button type="submit" variant="primary" className="w-full py-2.5" disabled={submitting}>
            {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
          </Button>
        </form>
      </Modal>

      <ChatbotWidget />
    </div>
  );
}

export default App;
