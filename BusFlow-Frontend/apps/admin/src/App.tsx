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
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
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
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-lg p-8 text-center space-y-3 max-w-md w-full">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold text-rose-600">Không có quyền truy cập</h1>
          <p className="text-sm text-slate-600">
            Tài khoản của bạn không thuộc bộ phận vận hành hoặc quản trị.
          </p>
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline pt-1"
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
            <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {grp}
            </div>
            <div className="space-y-1">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onSelect}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                      isActive
                        ? 'bg-blue-600/20 text-white border border-blue-500/30 shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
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
    <div className="min-h-screen bg-slate-50 flex">
      {/* DESKTOP DARK SIDEBAR */}
      <aside className="hidden md:flex md:w-64 bg-slate-950 text-slate-200 flex-col shrink-0 border-r border-slate-800/80 sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800/80">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-md shadow-orange-500/25">
            <Bus className="w-4 h-4" />
          </span>
          <div className="leading-tight">
            <div className="font-extrabold text-sm text-white tracking-tight">BusFlow Admin</div>
            <div className="text-[10px] text-sky-400 font-semibold uppercase tracking-wider">Ops Console</div>
          </div>
        </div>

        {renderNavLinks()}

        <div className="p-3 border-t border-slate-800/80">
          <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {(user.hoTen || 'A').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-xs font-bold text-white truncate">{user.hoTen}</div>
                <div className="text-[10px] text-slate-400 truncate">
                  {user.chucVu || user.vaiTro}
                </div>
              </div>
            </div>
            <button
              onClick={logout}
              title="Đăng xuất"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE DRAWER */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-64 bg-slate-950 text-slate-200 flex flex-col h-full">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="font-extrabold text-white">BusFlow Admin</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* MAIN CONTENT COLUMN */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {activeNav?.group || 'BusFlow Operations'}
              </div>
              <h1 className="text-base font-extrabold text-slate-900 truncate">
                {activeNav?.label || 'Bảng điều khiển'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 text-sm shrink-0">
            <a
              href="/app/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-xs font-semibold text-slate-700 hover:text-blue-700 transition-colors"
            >
              Cổng đặt vé <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <span className="hidden sm:inline text-xs font-semibold text-slate-600">{user.hoTen}</span>
            <button
              onClick={logout}
              className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-3 py-1.5 rounded-xl transition-colors"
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
