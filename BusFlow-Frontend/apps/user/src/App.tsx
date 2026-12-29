import { useAuth, Operations } from '@busflow/ui';
import { useQueryClient } from '@tanstack/react-query';
import AccountPage from './pages/AccountPage';
import { Navigate, useLocation } from 'react-router-dom';
import React from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { CheckoutPage } from './pages/CheckoutPage';
import { MyTicketsPage } from './pages/MyTicketsPage';
import { SandboxPayPage } from './pages/SandboxPayPage';
import { SearchPage } from './pages/SearchPage';
import { TripSeatMapPage } from './pages/TripSeatMapPage';
import { CancelReschedulePage } from './pages/CancelReschedulePage';
import { ReviewTripPage } from './pages/ReviewTripPage';
import { ChatbotWidget } from './components/ChatbotWidget';

export function App() {
  const { user, logout, loading } = useAuth();
  const cache = useQueryClient();
  const location = useLocation();
  if (loading) return <p>Đang tải tài khoản…</p>;
  const restricted = !['/', '/login', '/sandbox-pay'].includes(location.pathname);
  if (restricted && !user)
    return <Navigate replace to="/login" state={{ from: location.pathname + location.search }} />;
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b px-6 py-3 flex items-center justify-between">
        <Link to="/" className="font-bold text-blue-700 text-lg">
          BusFlow
        </Link>
        <nav className="flex flex-wrap gap-4 text-sm font-medium text-slate-700">
          <Link to="/">Tìm chuyến</Link>
          <Link to="/my-tickets">Vé của tôi</Link>
          <Link to="/cancel-reschedule">Hủy/Đổi vé</Link>
          <Link to="/reviews">Đánh giá</Link>
          {user ? (
            <>
              <Link to="/support">Hỗ trợ</Link>
              <button
                onClick={() => {
                  cache.clear();
                  logout();
                }}
              >
                Đăng xuất · {user.hoTen}
              </button>
            </>
          ) : (
            <Link to="/login">Đăng nhập / Đăng ký</Link>
          )}
        </nav>
      </header>
      <Routes>
        <Route path="/login" element={<AccountPage />} />
        <Route path="/support" element={<Operations />} />
        <Route path="/" element={<SearchPage />} />
        <Route path="/trips/:maChuyen/seats" element={<TripSeatMapPage />} />
        <Route path="/checkout/:maDatVe" element={<CheckoutPage />} />
        <Route path="/sandbox-pay" element={<SandboxPayPage />} />
        <Route path="/my-tickets" element={<MyTicketsPage />} />
        <Route path="/cancel-reschedule" element={<CancelReschedulePage />} />
        <Route path="/reviews" element={<ReviewTripPage />} />
      </Routes>
      <ChatbotWidget />
    </div>
  );
}

export default App;
