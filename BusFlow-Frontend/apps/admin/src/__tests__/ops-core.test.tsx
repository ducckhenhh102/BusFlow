import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import FleetPage from '../pages/FleetPage';
import { AuthContext, AuthUser, apiClient, canAccess } from '@busflow/ui';

function renderWithAuth(ui: React.ReactElement, user: AuthUser | null, initialPath = '/schedules') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider
        value={{
          user,
          loading: false,
          login: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Admin Ops Core UI', () => {
  it('hides Ops navigation and blocks /schedules for HANH_KHACH and KE_TOAN (vaiTro=ADMIN, chucVu=KE_TOAN)', () => {
    renderWithAuth(
      <App />,
      { maNguoiDung: 'u1', tenDangNhap: '0912345678', vaiTro: 'HANH_KHACH', chucVu: null, hoTen: 'Khach' },
      '/schedules',
    );
    expect(screen.getByText(/không có quyền truy cập/i)).toBeInTheDocument();

    const keToan: AuthUser = {
      maNguoiDung: 'u-kt',
      tenDangNhap: 'ketoan',
      vaiTro: 'ADMIN',
      chucVu: 'KE_TOAN',
      hoTen: 'Ke Toan',
    };
    expect(canAccess(keToan, ['ADMIN', 'DIEU_HANH'], ['ADMIN', 'DIEU_HANH', 'DOI_XE', 'LANH_DAO'])).toBe(false);
  });

  it('renders 2-floor 3-column sleeper seat matrix when selecting a GIUONG_NAM_36 vehicle', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/api/v1/vehicles') {
        return {
          data: [
            {
              maXe: 'v1',
              bienSo: '29B-200.02',
              loaiXe: 'GIUONG_NAM_36',
              soTang: 2,
              soCho: 36,
              hanDangKiem: '2028-12-31',
              taiTrongKhoangHang: 1200,
              trangThai: 'SAN_SANG',
              trangThaiBaoTri: 'BINH_THUONG',
            },
          ],
        };
      }
      if (url === '/api/v1/vehicles/v1/seats') {
        return {
          data: [
            { maGhe: 'g1', soGhe: 'A1', loaiGhe: 'GIUONG_NAM', tang: 1, hang: 1, cot: 1 },
            { maGhe: 'g2', soGhe: 'B1', loaiGhe: 'GIUONG_NAM', tang: 2, hang: 1, cot: 1 },
          ],
        };
      }
      return { data: [] };
    });

    renderWithAuth(
      <FleetPage />,
      { maNguoiDung: 'u2', tenDangNhap: 'doixe', vaiTro: 'DIEU_HANH', chucVu: 'DOI_XE', hoTen: 'Doi Xe' },
      '/fleet',
    );
    expect(await screen.findByText('Tầng 1')).toBeInTheDocument();
    expect(await screen.findByText('Tầng 2')).toBeInTheDocument();
    expect(screen.getByTestId('seat-grid-floor-1').className).toContain('grid-cols-3');
  });
});
