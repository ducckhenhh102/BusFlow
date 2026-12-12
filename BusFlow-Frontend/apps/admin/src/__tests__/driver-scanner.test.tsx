import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '@busflow/ui';
import { DriverPwaScannerPage } from '../pages/DriverPwaScannerPage';

describe('DriverPwaScannerPage', () => {
  it('shows green valid banner with seat number on HOP_LE, red duplicate banner on DA_SU_DUNG, and offline alert on network error', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/api/v1/boarding/my-trips') {
        return {
          data: [
            {
              maChuyen: 'trip-1',
              trangThai: 'SAN_SANG',
              gioKhoiHanh: '2026-12-12T08:00:00Z',
              tuyen: { maTuyenCode: 'HN-HP' },
            },
          ],
        };
      }
      return { data: { maChuyen: 'trip-1', tongHanhKhach: 1, daLenXe: 0, passengers: [] } };
    });

    vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        data: { ketQua: 'HOP_LE', ve: { soGhe: 'A1', hoTen: 'Nguyen A' } },
      })
      .mockResolvedValueOnce({
        data: { ketQua: 'DA_SU_DUNG', ve: { soGhe: 'A1', daQuetLuc: '2026-12-12T08:05:00Z' } },
      })
      .mockRejectedValueOnce(new Error('Network Error'));

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <DriverPwaScannerPage />
      </QueryClientProvider>,
    );

    await screen.findByText(/HN-HP/);

    const input = screen.getByLabelText(/Mã QR vé/i);
    const submitBtn = screen.getByRole('button', { name: /Soát vé/i });

    fireEvent.change(input, { target: { value: 'BF.v1.aa.bb' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByText(/Vé hợp lệ/i)).toBeInTheDocument();
    expect(screen.getByText(/A1/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'BF.v1.aa.bb' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByText(/Vé đã được sử dụng/i)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'BF.v2.cc.dd' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByText(/Mất kết nối mạng — không thể soát vé offline/i)).toBeInTheDocument();
  });
});
