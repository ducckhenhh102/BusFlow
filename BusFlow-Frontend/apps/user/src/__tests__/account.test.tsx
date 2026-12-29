import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, apiClient } from '@busflow/ui';
import AccountPage from '../pages/AccountPage';

describe('Passenger account', () => {
  it('registers by phone and resumes the selected trip after sign-in', async () => {
    const login = vi.fn().mockResolvedValue({});
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: {} });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthContext.Provider value={{ user: null, loading: false, login, logout: vi.fn() }}>
          <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/trip/42' } }]}>
            <Routes>
              <Route path="/login" element={<AccountPage />} />
              <Route path="/trip/42" element={<p>Chuyến đã chọn</p>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByText('Tạo tài khoản mới'));
    for (const [label, value] of [['Họ tên','An Nguyễn'],['Số điện thoại','0909000011'],['Mật khẩu','test-pass-123']]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByText('Đăng ký'));
    expect(await screen.findByText('Chuyến đã chọn')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/api/v1/auth/register', {
      hoTen: 'An Nguyễn', soDienThoai: '0909000011', matKhau: 'test-pass-123',
    });
    expect(login).toHaveBeenCalledWith('0909000011', 'test-pass-123');
    post.mockRestore();
  });
});
