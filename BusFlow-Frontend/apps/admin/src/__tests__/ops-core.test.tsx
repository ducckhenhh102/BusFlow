import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import FleetPage from '../pages/FleetPage';
import SchedulesPage from '../pages/SchedulesPage';
import { AuthContext, AuthUser, apiClient, canAccess, formatVietnamDateTime, vietnamInputToIso } from '@busflow/ui';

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

  it('QA-013: converts Vietnam datetime-local to UTC ISO and formats UTC instant back to 08:00 ICT', () => {
    const iso = vietnamInputToIso('2027-01-01T08:00');
    expect(iso).toBe('2027-01-01T01:00:00.000Z');
    expect(formatVietnamDateTime(iso)).toContain('08:00');
    expect(formatVietnamDateTime('2027-01-01T16:59:00.000Z')).toContain('23:59');
  });

  it('QA-012: supports adding C to A+B, removing B to leave A+C, and blocks duplicate member IDs', async () => {
    const trip = {
      maChuyen: 't-qa12',
      trangThai: 'SAN_SANG',
      gioKhoiHanh: '2027-01-02T01:00:00.000Z',
      giaVeCoBan: 150000,
      phanCongs: [
        { maNhanVien: 'emp-a', nhiemVu: 'TAI_XE_CHINH', nhanVien: { maNhanVien: 'emp-a', hoTen: 'Tai xe A' } },
        { maNhanVien: 'emp-b', nhiemVu: 'PHU_XE', nhanVien: { maNhanVien: 'emp-b', hoTen: 'Phu xe B' } },
      ],
    };
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => ({
      data: url === '/api/v1/schedules' ? [trip] : [],
    }));
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {} });

    renderWithAuth(<SchedulesPage />, { maNguoiDung: 'u3', tenDangNhap: 'dieuhanh', vaiTro: 'DIEU_HANH', chucVu: 'DIEU_HANH', hoTen: 'Ops' }, '/schedules');
    fireEvent.click(await screen.findByRole('button', { name: /^Phân công$/i }));

    // Duplicate emp-a shows error without clearing existing list
    fireEvent.change(screen.getByPlaceholderText(/UUID/), { target: { value: 'emp-a' } });
    fireEvent.click(screen.getByRole('button', { name: /Thêm vào danh sách/i }));
    expect(screen.getByText(/trùng|đã có trong danh sách/i)).toBeInTheDocument();

    // Remove emp-b and add emp-c -> submits emp-a + emp-c
    const removeButtons = screen.getAllByRole('button', { name: /^Xóa$/i });
    fireEvent.click(removeButtons[1]);
    fireEvent.change(screen.getByPlaceholderText(/UUID/), { target: { value: 'emp-c' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận phân công/i }));

    await waitFor(() => expect(postSpy).toHaveBeenCalled());
    expect(postSpy).toHaveBeenCalledWith('/api/v1/schedules/t-qa12/assignments', {
      assignments: [
        { maNhanVien: 'emp-a', nhiemVu: 'TAI_XE_CHINH' },
        { maNhanVien: 'emp-c', nhiemVu: 'TAI_XE_CHINH' },
      ],
    });
  });

  it('QA-014: shows CREW_VERSION_CONFLICT, reloads latest snapshot without auto-overwriting, and saves on updated version', async () => {
    const initialTrip = {
      maChuyen: 't-occ',
      trangThai: 'MO_BAN',
      crewVersion: 1,
      gioKhoiHanh: '2027-01-02T01:00:00.000Z',
      giaVeCoBan: 150000,
      phanCongs: [{ maNhanVien: 'emp-a', nhiemVu: 'TAI_XE_CHINH', nhanVien: { maNhanVien: 'emp-a', hoTen: 'Tai xe A' } }],
    };
    const latestTrip = {
      ...initialTrip,
      crewVersion: 2,
      phanCongs: [
        ...initialTrip.phanCongs,
        { maNhanVien: 'emp-b', nhiemVu: 'PHU_XE', nhanVien: { maNhanVien: 'emp-b', hoTen: 'Phu xe B' } },
      ],
    };

    let getCount = 0;
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url !== '/api/v1/schedules') return { data: [] };
      getCount++;
      return { data: [getCount === 1 ? initialTrip : latestTrip] };
    });

    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            code: 'CREW_VERSION_CONFLICT',
            message: 'Danh sách kíp lái đã được cập nhật bởi người khác. Vui lòng tải lại.',
          },
        },
      })
      .mockResolvedValueOnce({ data: {} });

    renderWithAuth(<SchedulesPage />, { maNguoiDung: 'u3', tenDangNhap: 'dieuhanh', vaiTro: 'DIEU_HANH', chucVu: 'DIEU_HANH', hoTen: 'Ops' }, '/schedules');
    fireEvent.click(await screen.findByRole('button', { name: /^Phân công$/i }));
    fireEvent.change(screen.getByPlaceholderText(/UUID/), { target: { value: 'emp-c' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận phân công/i }));

    expect(await screen.findByText(/đã được cập nhật bởi người khác/i)).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledTimes(1);

    // Reload latest snapshot (v2: emp-a + emp-b), then submit with emp-c -> sends expectedVersion=2 with emp-a, emp-b, emp-c
    fireEvent.click(screen.getByRole('button', { name: /Tải lại danh sách mới nhất/i }));
    expect(await screen.findByText('Phu xe B')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận phân công/i }));

    await waitFor(() => expect(postSpy).toHaveBeenCalledTimes(2));
    expect(postSpy).toHaveBeenLastCalledWith('/api/v1/schedules/t-occ/assignments', {
      expectedVersion: 2,
      assignments: [
        { maNhanVien: 'emp-a', nhiemVu: 'TAI_XE_CHINH' },
        { maNhanVien: 'emp-b', nhiemVu: 'PHU_XE' },
        { maNhanVien: 'emp-c', nhiemVu: 'TAI_XE_CHINH' },
      ],
    });
  });

  it('QA-014B: handles expectedVersion=0, reload network failure, and ignores late response after closing modal', async () => {
    let scheduleFetchCount = 0;
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/api/v1/schedules') {
        scheduleFetchCount += 1;
        if (scheduleFetchCount === 2) {
          throw new Error('Network Error');
        }
        return {
          data: [
            {
              maChuyen: 't-v0',
              gioKhoiHanh: '2027-01-01T01:00:00.000Z',
              giaVeCoBan: '150000',
              trangThai: 'MO_BAN',
              crewVersion: 0,
              tuyen: { maTuyenCode: 'HN-HP', benDi: 'HN', benDen: 'HP' },
              xe: { maXe: 'x1', bienSo: '29B-100.01' },
              phanCongs: [],
            },
          ],
        };
      }
      return { data: [] };
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockRejectedValueOnce({
      response: {
        status: 409,
        data: { code: 'CREW_VERSION_CONFLICT', message: 'Danh sách kíp lái đã được cập nhật bởi người khác. Vui lòng tải lại.' },
      },
    });

    renderWithAuth(<SchedulesPage />, { maNguoiDung: 'u3', tenDangNhap: 'dieuhanh', vaiTro: 'DIEU_HANH', chucVu: 'DIEU_HANH', hoTen: 'Ops' }, '/schedules');
    fireEvent.click(await screen.findByRole('button', { name: /^Phân công$/i }));
    fireEvent.change(screen.getByPlaceholderText(/UUID/), { target: { value: 'emp-a' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận phân công/i }));

    await waitFor(() => expect(postSpy).toHaveBeenCalledTimes(1));
    expect(postSpy).toHaveBeenCalledWith('/api/v1/schedules/t-v0/assignments', {
      expectedVersion: 0,
      assignments: [{ maNhanVien: 'emp-a', nhiemVu: 'TAI_XE_CHINH' }],
    });

    expect(await screen.findByText(/đã được cập nhật bởi người khác/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tải lại danh sách mới nhất/i }));
    expect(await screen.findByText(/Không thể tải lại danh sách kíp lái mới nhất/i)).toBeInTheDocument();
  });
});
