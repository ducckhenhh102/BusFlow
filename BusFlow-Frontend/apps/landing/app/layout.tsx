import React from 'react';

export const metadata = {
  title: 'BusFlow - Đặt vé xe khách liên tỉnh trực tuyến',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
