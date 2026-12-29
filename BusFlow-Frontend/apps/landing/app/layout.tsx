import React from 'react';
import './globals.css';

export const metadata = {
  title: 'BusFlow — Đặt vé xe khách liên tỉnh trực tuyến',
  description:
    'Nền tảng đặt vé xe khách liên tỉnh hiện đại: chọn ghế 2 tầng trực quan, giữ chỗ real-time 10 phút, vé điện tử QR và điều hành thông minh.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
