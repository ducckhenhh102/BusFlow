import React from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { canAccess, useAuth } from '@busflow/ui';
import Login from './pages/Login';
import RoutesPage from './pages/RoutesPage';
import FleetPage from './pages/FleetPage';
import SchedulesPage from './pages/SchedulesPage';
import { CounterBookingPage } from './pages/CounterBookingPage';
import { DriverPwaScannerPage } from './pages/DriverPwaScannerPage';
import { CargoPage } from './pages/CargoPage';
import { SurchargesPage } from './pages/SurchargesPage';
import { AfterSalesQueuePage } from './pages/AfterSalesQueuePage';

function AdminShell() {
  const { user, loading, logout } = useAuth();
  if (loading) return <div className="p-6 text-sm text-slate-500">Đang tải...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const isOps = canAccess(user, ['ADMIN', 'DIEU_HANH'], ['ADMIN', 'DIEU_HANH', 'DOI_XE', 'LANH_DAO']);
  if (!isOps) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white border rounded-lg p-6 text-center space-y-2">
          <h1 className="text-lg font-bold text-red-600">Không có quyền truy cập</h1>
          <p className="text-sm text-slate-600">Tài khoản của bạn không thuộc bộ phận điều hành hoặc quản trị.</p>
          <button onClick={logout} className="text-sm text-blue-700 underline">
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <span className="font-bold text-blue-700">BusFlow Admin</span>
          <nav className="flex items-center gap-4 text-sm text-slate-700">
            <Link to="/routes" className="hover:text-blue-700">Tuyến đường</Link>
            <Link to="/fleet" className="hover:text-blue-700">Đội xe</Link>
            <Link to="/schedules" className="hover:text-blue-700">Lịch chạy</Link>
            <Link to="/counter" className="hover:text-blue-700">Bán vé tại quầy</Link>
            <Link to="/driver/scan" className="hover:text-blue-700">Soát vé QR</Link>
            <Link to="/cargo" className="hover:text-blue-700">Hàng ký gửi</Link>
            <Link to="/surcharges" className="hover:text-blue-700">Phụ thu/Phạt</Link>
            <Link to="/after-sales" className="hover:text-blue-700">CSKH Đổi/Hủy</Link>
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-slate-600">{user.hoTen}</span>
          <button onClick={logout} className="text-red-600 hover:underline">Đăng xuất</button>
        </div>
      </header>
      <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
        <Routes>
          <Route path="/routes" element={<RoutesPage />} />
          <Route path="/fleet" element={<FleetPage />} />
          <Route path="/schedules" element={<SchedulesPage />} />
          <Route path="/counter" element={<CounterBookingPage />} />
          <Route path="/driver/scan" element={<DriverPwaScannerPage />} />
          <Route path="/cargo" element={<CargoPage />} />
          <Route path="/surcharges" element={<SurchargesPage />} />
          <Route path="/after-sales" element={<AfterSalesQueuePage />} />
          <Route path="*" element={<Navigate to="/routes" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/*" element={<AdminShell />} />
    </Routes>
  );
}
