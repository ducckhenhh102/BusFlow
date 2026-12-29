import React, { useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { Modal, useAuth } from '@busflow/ui';
import { CheckoutPage } from './pages/CheckoutPage';
import { MyTicketsPage } from './pages/MyTicketsPage';
import { SandboxPayPage } from './pages/SandboxPayPage';
import { SearchPage } from './pages/SearchPage';
import { TripSeatMapPage } from './pages/TripSeatMapPage';
import { CancelReschedulePage } from './pages/CancelReschedulePage';
import { ReviewTripPage } from './pages/ReviewTripPage';
import { AuthPage, PassengerAuthForm } from './pages/AuthPage';
import { ChatbotWidget } from './components/ChatbotWidget';

export function App() {
  const { user, logout } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  const openAuth = (mode: 'login' | 'register') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const navCls = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
      isActive
        ? 'bg-white/20 text-white font-semibold shadow-xs'
        : 'text-sky-100 hover:text-white hover:bg-white/10'
    }`;

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col text-slate-800">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#0057B8] via-[#0064D2] to-[#0277BD] text-white shadow-md shadow-sky-900/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white text-[#0057B8] flex items-center justify-center shadow-sm">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 6v6" />
                  <path d="M15 6v6" />
                  <path d="M2 12h19.6" />
                  <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                  <circle cx="7" cy="18" r="2" />
                  <path d="M9 18h5" />
                  <circle cx="16" cy="18" r="2" />
                </svg>
              </span>
              <span className="font-extrabold text-xl tracking-tight text-white">
                Bus<span className="text-sky-200">Flow</span>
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
            {user ? (
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/15 border border-white/25">
                  <div className="w-7 h-7 rounded-full bg-white text-[#0057B8] text-xs font-extrabold flex items-center justify-center shrink-0">
                    {(user.hoTen || 'K').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="hidden sm:block leading-tight pr-1">
                    <div className="text-xs font-bold text-white max-w-[130px] truncate">{user.hoTen}</div>
                    <div className="text-[10px] text-sky-100/90">{user.tenDangNhap}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="text-xs font-semibold text-sky-100 hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 whitespace-nowrap transition-colors"
                >
                  Đăng ký
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold text-[#0057B8] bg-white hover:bg-sky-50 shadow-sm whitespace-nowrap transition-colors"
                >
                  Đăng nhập
                </button>
              </div>
            )}
          </div>
        </div>
        <nav className="flex md:hidden items-center gap-1 px-4 pb-2 overflow-x-auto border-t border-white/15 pt-1.5">
          <NavLink to="/" end className={navCls}>Tìm chuyến</NavLink>
          <NavLink to="/my-tickets" className={navCls}>Vé của tôi</NavLink>
          <NavLink to="/cancel-reschedule" className={navCls}>Hủy / Đổi vé</NavLink>
          <NavLink to="/reviews" className={navCls}>Đánh giá</NavLink>
        </nav>
      </header>

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/login" element={<AuthPage initialMode="login" />} />
          <Route path="/register" element={<AuthPage initialMode="register" />} />
          <Route path="/trips/:maChuyen/seats" element={<TripSeatMapPage />} />
          <Route path="/checkout/:maDatVe" element={<CheckoutPage />} />
          <Route path="/sandbox-pay" element={<SandboxPayPage />} />
          <Route path="/my-tickets" element={<MyTicketsPage />} />
          <Route path="/cancel-reschedule" element={<CancelReschedulePage />} />
          <Route path="/reviews" element={<ReviewTripPage />} />
        </Routes>
      </main>

      <footer className="mt-20 bg-gradient-to-b from-[#0B3A6E] to-[#072A52] text-sky-100 border-t-4 border-[#0284C7]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-white/15">
            {/* Col 1: Brand & Hotline */}
            <div className="lg:col-span-4 space-y-4">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-white text-[#0057B8] flex items-center justify-center shadow-sm">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 6v6" />
                    <path d="M15 6v6" />
                    <path d="M2 12h19.6" />
                    <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                    <circle cx="7" cy="18" r="2" />
                    <path d="M9 18h5" />
                    <circle cx="16" cy="18" r="2" />
                  </svg>
                </span>
                <span className="font-extrabold text-xl tracking-tight text-white">
                  Bus<span className="text-sky-300">Flow</span>
                </span>
              </Link>
              <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed">
                Nền tảng đặt vé xe khách liên tỉnh trực tuyến — chọn ghế 2 tầng trực quan, xuất vé điện tử QR tức thì và đổi trả minh bạch.
              </p>
              <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/15 inline-flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                  Tổng đài hỗ trợ hành khách
                </span>
                <a href="tel:19006067" className="text-2xl font-extrabold text-white tracking-tight hover:text-orange-300 transition-colors">
                  1900 6067
                </a>
                <span className="text-[11px] text-sky-200/80">Hoạt động mỗi ngày · 05:00 – 23:00</span>
              </div>
            </div>

            {/* Col 2: Popular Routes */}
            <div className="lg:col-span-3 space-y-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Tuyến phổ biến</h3>
              <ul className="space-y-2.5 text-sm text-sky-100/85">
                <li>
                  <Link to="/" className="hover:text-white transition-colors flex items-center justify-between gap-2">
                    <span>Hà Nội → Hải Phòng</span>
                    <span className="text-xs font-bold text-orange-300">150.000đ</span>
                  </Link>
                </li>
                <li>
                  <Link to="/" className="hover:text-white transition-colors flex items-center justify-between gap-2">
                    <span>Hà Nội → Sa Pa</span>
                    <span className="text-xs font-bold text-orange-300">350.000đ</span>
                  </Link>
                </li>
                <li>
                  <Link to="/" className="hover:text-white transition-colors flex items-center justify-between gap-2">
                    <span>Hà Nội → Vinh</span>
                    <span className="text-xs font-bold text-orange-300">300.000đ</span>
                  </Link>
                </li>
                <li className="pt-1">
                  <a href="/" className="text-xs font-semibold text-sky-300 hover:text-white hover:underline">
                    Về trang giới thiệu BusFlow →
                  </a>
                </li>
              </ul>
            </div>

            {/* Col 3: Passenger Services */}
            <div className="lg:col-span-2 space-y-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Dịch vụ</h3>
              <ul className="space-y-2.5 text-sm text-sky-100/85">
                <li><Link to="/" className="hover:text-white transition-colors">Tìm chuyến xe</Link></li>
                <li><Link to="/my-tickets" className="hover:text-white transition-colors">Vé điện tử của tôi</Link></li>
                <li><Link to="/cancel-reschedule" className="hover:text-white transition-colors">Hủy / Đổi vé</Link></li>
                <li><Link to="/reviews" className="hover:text-white transition-colors">Đánh giá chuyến đi</Link></li>
              </ul>
            </div>

            {/* Col 4: Policy & Payment */}
            <div className="lg:col-span-3 space-y-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Hỗ trợ &amp; Thanh toán</h3>
              <ul className="space-y-2 text-xs text-sky-100/80 leading-relaxed">
                <li>• Giữ chỗ an toàn 10 phút trong lúc thanh toán.</li>
                <li>• Hủy vé trước ≥ 24h phí 10%, trước ≥ 4h phí 30%.</li>
                <li>• Tích 1 điểm / 100.000đ, đổi giảm tới 50% đơn vé.</li>
              </ul>
              <div className="pt-2">
                <div className="text-[11px] font-semibold text-sky-200/80 mb-2">Phương thức hỗ trợ</div>
                <div className="flex flex-wrap gap-1.5">
                  {['VietQR', 'MoMo', 'VNPay', 'ZaloPay'].map((m) => (
                    <span
                      key={m}
                      className="px-2.5 py-1 rounded-lg bg-white/95 text-[11px] font-bold text-[#0B3A6E] shadow-xs"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom bar with safe space for floating support button */}
          <div className="pt-6 pb-16 sm:pb-0 sm:pr-44 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-sky-200/75">
            <div>© 2026 BusFlow. Hệ thống đặt vé &amp; vận hành xe khách liên tỉnh.</div>
            <div className="flex items-center gap-3">
              <a href="/" className="hover:text-white transition-colors">Trang chủ</a>
              <span>·</span>
              <span>hotro@busflow.vn</span>
            </div>
          </div>
        </div>
      </footer>

      <Modal
        open={authModalOpen}
        title={authMode === 'login' ? 'Đăng nhập tài khoản hành khách' : 'Đăng ký tài khoản hành khách'}
        onClose={() => setAuthModalOpen(false)}
      >
        <PassengerAuthForm
          mode={authMode}
          onModeChange={setAuthMode}
          onSuccess={() => setAuthModalOpen(false)}
        />
      </Modal>

      <ChatbotWidget />
    </div>
  );
}

export default App;
