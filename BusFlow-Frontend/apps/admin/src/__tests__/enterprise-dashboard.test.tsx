import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, AuthUser, apiClient } from '@busflow/ui';
import { DynamicPricingPage } from '../pages/DynamicPricingPage';
import { ExecutiveDashboardPage } from '../pages/ExecutiveDashboardPage';

function renderWithAuth(ui: React.ReactElement, user: AuthUser) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), logout: vi.fn() }}>
        {ui}
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Enterprise Dashboard & Dynamic Pricing UI', () => {
  it('renders net ticket revenue, cargo/surcharge totals, and CHUA_DU_LIEU badge for incomplete trips', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/api/v1/analytics/revenue') {
        return {
          data: {
            doanhThuVeThuan: 1200000,
            doanhThuHangKyGui: 150000,
            doanhThuPhuThuPhat: 50000,
            tongDoanhThuThuan: 1400000,
          },
        };
      }
      return {
        data: {
          tyLeLapDayTrungBinh: 75,
          tyLeDungGio: null,
          chuyenChuaDuDuLieuCount: 1,
          trips: [
            {
              maChuyen: 't-missing',
              maTuyenCode: 'HN-HP',
              bienSo: '29B-400.04',
              tyLeLapDay: 75,
              chiSoDungGio: 'CHUA_DU_LIEU',
            },
          ],
        },
      };
    });

    renderWithAuth(<ExecutiveDashboardPage />, {
      maNguoiDung: 'u-ld',
      tenDangNhap: 'lanhdao',
      vaiTro: 'ADMIN',
      chucVu: 'LANH_DAO',
      hoTen: 'Lanh Dao',
    });

    expect(await screen.findByText(/doanh thu vé thuần/i)).toBeInTheDocument();
    expect(await screen.findAllByText(/chưa đủ dữ liệu/i)).toHaveLength(2);
  });

  it('hides Approve button on DynamicPricingPage for non-LANH_DAO/ADMIN roles', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: [
        {
          maDeXuat: 'p1',
          maChuyen: 't1',
          giaHienTai: 150000,
          giaDeXuat: 170000,
          tyLeLapDay: 85,
          lyDoDeXuat: 'High occupancy',
          trangThai: 'CHO_DUYET',
          chuyen: { tuyen: { maTuyenCode: 'HN-HP' } },
        },
      ],
    }).mockResolvedValueOnce({
      data: [{maChuyen:'t1',trangThai:'MO_BAN',gioKhoiHanh:'2027-01-15T07:00:00Z',tuyen:{maTuyenCode:'A-B'}}],
    });

    renderWithAuth(<DynamicPricingPage />, {
      maNguoiDung: 'u-dh',
      tenDangNhap: 'dieuhanh',
      vaiTro: 'DIEU_HANH',
      chucVu: 'DIEU_HANH',
      hoTen: 'Dieu Hanh',
    });

    expect(await screen.findByText(/HN-HP/)).toBeInTheDocument();
    expect(await screen.findByRole('option',{name:/A-B/})).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /phê duyệt giá/i })).not.toBeInTheDocument();
  });
});
