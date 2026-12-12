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
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b px-6 py-3 flex items-center justify-between">
        <Link to="/" className="font-bold text-blue-700 text-lg">BusFlow</Link>
        <nav className="flex gap-4 text-sm font-medium text-slate-700">
          <Link to="/">Tìm chuyến</Link>
          <Link to="/my-tickets">Vé của tôi</Link>
          <Link to="/cancel-reschedule">Hủy/Đổi vé</Link>
          <Link to="/reviews">Đánh giá</Link>
        </nav>
      </header>
      <Routes>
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
