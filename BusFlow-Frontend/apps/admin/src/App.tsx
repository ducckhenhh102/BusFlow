import { Operations } from '@busflow/ui';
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
import { ExecutiveDashboardPage } from './pages/ExecutiveDashboardPage';
import { DynamicPricingPage } from './pages/DynamicPricingPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { HrStaffPage } from './pages/HrStaffPage';
import { PoliciesAuditPage } from './pages/PoliciesAuditPage';

function AdminShell() {
  const { user, loading, logout } = useAuth();
  if (loading) return <div className="p-6 text-sm text-slate-500">Đang tải...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const isOps = canAccess(user, ['ADMIN', 'DIEU_HANH'], ['ADMIN', 'DIEU_HANH', 'DOI_XE', 'LANH_DAO']);
  const isDriver = canAccess(user, ['ADMIN', 'TAI_XE_PHU_XE'], ['ADMIN', 'TAI_XE', 'PHU_XE']);
  const isCounter = canAccess(user, ['ADMIN', 'BAN_VE'], ['ADMIN', 'BAN_VE']);
  const isCargo = canAccess(user, ['ADMIN', 'BAN_VE', 'DIEU_HANH'], ['ADMIN', 'KHO_HANG', 'BAN_VE']);
  const isCskh = canAccess(user, ['ADMIN', 'BAN_VE'], ['ADMIN', 'CSKH']);
  const isLeadership = canAccess(user, ['ADMIN'], ['ADMIN', 'LANH_DAO']);
  const isAccounting = canAccess(user, ['ADMIN'], ['ADMIN', 'KE_TOAN', 'LANH_DAO']);
  const isHr = canAccess(user, ['ADMIN'], ['ADMIN', 'NHAN_SU']);
  const isPricingViewer = isOps || isLeadership;
  const canEnterPortal = isOps || isDriver || isCounter || isCargo || isCskh || isLeadership || isAccounting || isHr;

  if (!canEnterPortal) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white border rounded-lg p-6 text-center space-y-2">
          <h1 className="text-lg font-bold text-red-600">Không có quyền truy cập</h1>
          <p className="text-sm text-slate-600">Tài khoản của bạn không thuộc bộ phận vận hành hoặc quản trị.</p>
          <button onClick={logout} className="text-sm text-blue-700 underline">
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  const hasRecords = ['ADMIN','CSKH','DIEU_HANH','LANH_DAO','DOI_XE','KE_TOAN'].includes(user.chucVu ?? '');
  const defaultRoute = isOps
    ? '/routes'
    : isLeadership
      ? '/analytics'
      : isAccounting
        ? '/reconciliation'
        : isHr
          ? '/hr'
          : isDriver
            ? '/driver/scan'
            : isCounter
              ? '/counter'
              : isCargo
                ? '/cargo'
                : '/after-sales';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6 flex-wrap">
          <span className="font-bold text-blue-700">BusFlow Admin</span>
          <nav className="flex items-center gap-4 text-sm text-slate-700 flex-wrap">
            {hasRecords && <Link to="/operations" className="hover:text-blue-700">Hồ sơ vận hành</Link>}
            {isOps && (
              <>
                <Link to="/routes" className="hover:text-blue-700">Tuyến đường</Link>
                <Link to="/fleet" className="hover:text-blue-700">Đội xe</Link>
                <Link to="/schedules" className="hover:text-blue-700">Lịch chạy</Link>
              </>
            )}
            {isCounter && <Link to="/counter" className="hover:text-blue-700">Bán vé tại quầy</Link>}
            {isDriver && <Link to="/driver/scan" className="hover:text-blue-700">Soát vé QR</Link>}
            {isCargo && <Link to="/cargo" className="hover:text-blue-700">Hàng ký gửi</Link>}
            {(isCounter || isDriver) && <Link to="/surcharges" className="hover:text-blue-700">Phụ thu/Phạt</Link>}
            {isCskh && <Link to="/after-sales" className="hover:text-blue-700">CSKH Đổi/Hủy</Link>}
            {(isLeadership || isAccounting) && <Link to="/analytics" className="hover:text-blue-700">Báo cáo</Link>}
            {isPricingViewer && <Link to="/pricing" className="hover:text-blue-700">Giá linh hoạt</Link>}
            {isAccounting && <Link to="/reconciliation" className="hover:text-blue-700">Đối soát</Link>}
            {isHr && <Link to="/hr" className="hover:text-blue-700">Nhân sự</Link>}
            {isLeadership && <Link to="/policies-audit" className="hover:text-blue-700">Chính sách & Audit</Link>}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm shrink-0">
          <span className="text-slate-600">{user.hoTen}</span>
          <button onClick={logout} className="text-red-600 hover:underline">Đăng xuất</button>
        </div>
      </header>
      <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
        <Routes>
          {hasRecords && <Route path="/operations" element={<Operations />} />}
          {isOps && <Route path="/routes" element={<RoutesPage />} />}
          {isOps && <Route path="/fleet" element={<FleetPage />} />}
          {isOps && <Route path="/schedules" element={<SchedulesPage />} />}
          {isCounter && <Route path="/counter" element={<CounterBookingPage />} />}
          {isDriver && <Route path="/driver/scan" element={<DriverPwaScannerPage />} />}
          {isCargo && <Route path="/cargo" element={<CargoPage />} />}
          {(isCounter || isDriver) && <Route path="/surcharges" element={<SurchargesPage />} />}
          {isCskh && <Route path="/after-sales" element={<AfterSalesQueuePage />} />}
          {(isLeadership || isAccounting) && <Route path="/analytics" element={<ExecutiveDashboardPage />} />}
          {isPricingViewer && <Route path="/pricing" element={<DynamicPricingPage />} />}
          {isAccounting && <Route path="/reconciliation" element={<ReconciliationPage />} />}
          {isHr && <Route path="/hr" element={<HrStaffPage />} />}
          {isLeadership && <Route path="/policies-audit" element={<PoliciesAuditPage />} />}
          <Route path="*" element={<Navigate to={defaultRoute} replace />} />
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
