import React, { useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bus,
  CalendarClock,
  CreditCard,
  ExternalLink,
  FileWarning,
  Headphones,
  LogOut,
  MapPin,
  Menu,
  Package,
  QrCode,
  Scale,
  ShieldCheck,
  Tag,
  Ticket,
  Users,
  X,
} from 'lucide-react';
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

interface NavEntry {
  to: string;
  label: string;
  icon: React.ReactNode;
  group: 'Vận hành lõi' | 'Khai thác & Dịch vụ' | 'Tài chính & Quản trị';
  visible: boolean;
}

function AdminShell() {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB] text-sm text-slate-500">
        Đang tải phiên làm việc...
      </div>
    );
  }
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
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB] p-6">
        <div className="bg-white border border-slate-200/90 shadow-sm rounded-2xl p-8 text-center space-y-3 max-w-md w-full">
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-bold text-rose-700">Không có quyền truy cập</h1>
          <p className="text-sm text-slate-600">
            Tài khoản của bạn không thuộc bộ phận vận hành hoặc quản trị.
          </p>
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 hover:text-sky-700 pt-1"
          >
            <LogOut className="w-4 h-4" /> Đăng xuất
          </button>
        </div>
      </div>
    );
  }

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

  const navItems: NavEntry[] = [
    { to: '/routes', label: 'Tuyến đường', icon: <MapPin className="w-4 h-4" />, group: 'Vận hành lõi', visible: isOps },
    { to: '/fleet', label: 'Đội xe', icon: <Bus className="w-4 h-4" />, group: 'Vận hành lõi', visible: isOps },
    { to: '/schedules', label: 'Lịch chạy', icon: <CalendarClock className="w-4 h-4" />, group: 'Vận hành lõi', visible: isOps },
    { to: '/counter', label: 'Bán vé tại quầy', icon: <Ticket className="w-4 h-4" />, group: 'Khai thác & Dịch vụ', visible: isCounter },
    { to: '/driver/scan', label: 'Soát vé QR', icon: <QrCode className="w-4 h-4" />, group: 'Khai thác & Dịch vụ', visible: isDriver },
    { to: '/cargo', label: 'Hàng ký gửi', icon: <Package className="w-4 h-4" />, group: 'Khai thác & Dịch vụ', visible: isCargo },
    { to: '/surcharges', label: 'Phụ thu/Phạt', icon: <FileWarning className="w-4 h-4" />, group: 'Khai thác & Dịch vụ', visible: isCounter || isDriver },
    { to: '/after-sales', label: 'CSKH Đổi/Hủy', icon: <Headphones className="w-4 h-4" />, group: 'Khai thác & Dịch vụ', visible: isCskh },
    { to: '/analytics', label: 'Báo cáo', icon: <BarChart3 className="w-4 h-4" />, group: 'Tài chính & Quản trị', visible: isLeadership || isAccounting },
    { to: '/pricing', label: 'Giá linh hoạt', icon: <Tag className="w-4 h-4" />, group: 'Tài chính & Quản trị', visible: isPricingViewer },
    { to: '/reconciliation', label: 'Đối soát', icon: <CreditCard className="w-4 h-4" />, group: 'Tài chính & Quản trị', visible: isAccounting },
    { to: '/hr', label: 'Nhân sự', icon: <Users className="w-4 h-4" />, group: 'Tài chính & Quản trị', visible: isHr },
    { to: '/policies-audit', label: 'Chính sách & Audit', icon: <Scale className="w-4 h-4" />, group: 'Tài chính & Quản trị', visible: isLeadership },
  ];

  const visibleNav = navItems.filter((item) => item.visible);
  const groups = ['Vận hành lõi', 'Khai thác & Dịch vụ', 'Tài chính & Quản trị'] as const;
  const activeNav = visibleNav.find((n) => location.pathname.startsWith(n.to));

  const renderNavLinks = (onSelect?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {groups.map((grp) => {
        const items = visibleNav.filter((i) => i.group === grp);
        if (items.length === 0) return null;
        return (
          <div key={grp}>
            <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {grp}
            </div>
            <div className="space-y-0.5">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onSelect}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-colors ${
                      isActive
                        ? 'bg-sky-50 text-sky-700 font-semibold'
                        : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-slate-50'
                    }`
                  }
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex overflow-x-hidden">
      {/* DESKTOP LIGHT SIDEBAR */}
      <aside className="hidden md:flex md:w-64 bg-white text-slate-700 flex-col shrink-0 border-r border-slate-200/80 sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-100">
          <span className="w-9 h-9 rounded-xl bg-sky-600 text-white shadow-sm flex items-center justify-center">
            <Bus className="w-4 h-4" />
          </span>
          <div className="leading-tight">
            <div className="font-bold text-base text-slate-900 tracking-tight">BusFlow</div>
            <div className="text-[11px] text-sky-600 font-medium">Admin Console</div>
          </div>
        </div>

        {renderNavLinks()}

        <div className="p-3 border-t border-slate-100">
          <div className="p-2.5 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-700 text-xs font-bold flex items-center justify-center shrink-0">
                {(user.hoTen || 'A').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-xs font-semibold text-slate-900 truncate">{user.hoTen}</div>
                <div className="text-[11px] text-slate-500 truncate">
                  {user.chucVu || user.vaiTro}
                </div>
              </div>
            </div>
            <button
              onClick={logout}
              title="Đăng xuất"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE DRAWER */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-64 bg-white text-slate-700 flex flex-col h-full shadow-xl border-r border-slate-200">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center">
                  <Bus className="w-4 h-4" />
                </span>
                <span className="font-bold text-slate-900">BusFlow Admin</span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* MAIN CONTENT */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-600">
                {activeNav?.group || 'BusFlow Operations'}
              </div>
              <h1 className="text-lg font-bold text-slate-900 truncate tracking-tight">
                {activeNav?.label || 'Bảng điều khiển'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 text-sm shrink-0">
            <a
              href="/app/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-200 text-xs font-medium text-slate-700 hover:text-sky-700 transition-colors"
            >
              Cổng đặt vé <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <span className="hidden sm:inline text-xs font-medium text-slate-600">{user.hoTen}</span>
            <button
              onClick={logout}
              className="text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition-colors"
            >
              Đăng xuất
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Routes>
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
