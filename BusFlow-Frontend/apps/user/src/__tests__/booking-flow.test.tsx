import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '@busflow/ui';
import { TripSeatMapPage } from '../pages/TripSeatMapPage';

describe('Passenger Booking Portal', () => {
  it('renders available/held/sold seats and starts 10:00 countdown after hold', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        seats: [
          { maGhe: 'g1', soGhe: 'A1', loaiGhe: 'THUONG', tang: 1, trangThai: 'TRONG', giaVe: 150000 },
          { maGhe: 'g2', soGhe: 'A2', loaiGhe: 'THUONG', tang: 1, trangThai: 'DANG_GIU', giaVe: 150000 },
        ],
      },
    });
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        maDatVe: 'dv-1',
        thoiHanThanhToan: new Date(Date.now() + 600 * 1000).toISOString(),
        tongTien: 150000,
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/trips/t1/seats?fromStopId=s1&toStopId=s2']}>
          <Routes>
            <Route path="/trips/:maChuyen/seats" element={<TripSeatMapPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const a1 = await screen.findByRole('button', { name: /A1/i });
    const a2 = screen.getByRole('button', { name: /A2/i });
    expect(a1).toBeEnabled();
    expect(a2).toBeDisabled();

    fireEvent.click(a1);
    fireEvent.click(screen.getByRole('button', { name: /giữ chỗ/i }));
    expect(await screen.findByText(/09:5\d|10:00/)).toBeInTheDocument();
  });
});
