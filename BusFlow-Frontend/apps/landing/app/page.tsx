interface FeaturedRoute {
  maTuyen: string;
  maTuyenCode: string;
  benDi?: string;
  benDen?: string;
  khoangCachKm?: number;
  thoiGianDuKienPhut?: number;
  tuyenTrams?: Array<{ thuTuDung?: number; tram?: { maTram?: string; tenTram: string } }>;
}

async function getFeaturedRoutes(): Promise<FeaturedRoute[]> {
  try {
    const apiBase = process.env.INTERNAL_API_URL || 'http://api:4000';
    const res = await fetch(`${apiBase}/api/v1/routes`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data.slice(0, 6) : [];
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const routes = await getFeaturedRoutes();

  return (
    <div>
      {/* HERO */}
      <section className="bf-hero">
        <div className="bf-hero-grid" />
        <div className="bf-container">
          <header className="bf-nav">
            <a href="/" className="bf-brand">
              <span className="bf-brand-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 6v6" />
                  <path d="M15 6v6" />
                  <path d="M2 12h19.6" />
                  <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                  <circle cx="7" cy="18" r="2" />
                  <path d="M9 18h5" />
                  <circle cx="16" cy="18" r="2" />
                </svg>
              </span>
              BusFlow
            </a>
            <nav className="bf-nav-links">
              <a href="#tuyen-pho-bien" className="bf-nav-link">Tuyến phổ biến</a>
              <a href="#tinh-nang" className="bf-nav-link">Tiện ích</a>
              <a href="/admin/" className="bf-nav-link">Cổng điều hành</a>
              <a href="/app/" className="bf-btn-accent">Đặt vé ngay →</a>
            </nav>
          </header>

          <div className="bf-hero-content">
            <div>
              <div className="bf-pill">
                <span style={{ width: 8, height: 8, borderRadius: 999, background: '#34d399', display: 'inline-block' }} />
                Vận tải liên tỉnh thông minh • Real-time Seat Lock
              </div>
              <h1 className="bf-hero-title">
                Đặt vé xe khách liên tỉnh <span>nhanh, chuẩn ghế</span> chỉ trong 30 giây
              </h1>
              <p className="bf-hero-sub">
                Chọn chính xác vị trí giường nằm / ghế Limousine theo từng chặng đường, giữ chỗ tự động 10 phút không lo trùng ghế, thanh toán an toàn và lên xe bằng vé điện tử QR tức thì.
              </p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <a href="/app/" className="bf-btn-accent" style={{ padding: '14px 26px', fontSize: 15 }}>
                  Tìm chuyến & Đặt vé ngay →
                </a>
                <a href="/app/my-tickets" className="bf-btn-glass" style={{ padding: '14px 22px', fontSize: 15 }}>
                  Tra cứu vé của tôi
                </a>
              </div>
            </div>

            <div className="bf-hero-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0' }}>Khởi hành nhanh hôm nay</span>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(16,185,129,0.2)', color: '#6ee7b7' }}>
                  Mở bán 24/7
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {(routes.length > 0 ? routes.slice(0, 3) : [
                  { maTuyen: 'd1', maTuyenCode: 'HN-HP', benDi: 'Hà Nội', benDen: 'Hải Phòng' },
                  { maTuyen: 'd2', maTuyenCode: 'HN-QN', benDi: 'Hà Nội', benDen: 'Quảng Ninh' },
                  { maTuyen: 'd3', maTuyenCode: 'HCM-DL', benDi: 'TP.HCM', benDen: 'Đà Lạt' },
                ]).map((r) => {
                  const stops = r.tuyenTrams ?? [];
                  const first = stops[0]?.tram?.tenTram || r.benDi || 'Điểm đi';
                  const last = stops[stops.length - 1]?.tram?.tenTram || r.benDen || 'Điểm đến';
                  const fromId = stops[0]?.tram?.maTram;
                  const toId = stops[stops.length - 1]?.tram?.maTram;
                  const href = fromId && toId
                    ? `/app/?fromStopId=${encodeURIComponent(fromId)}&toStopId=${encodeURIComponent(toId)}`
                    : '/app/';
                  return (
                    <a
                      key={r.maTuyen}
                      href={href}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '14px 16px',
                        borderRadius: 14,
                        background: 'rgba(15, 23, 42, 0.55)',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        textDecoration: 'none',
                        color: '#fff',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#93c5fd', marginBottom: 4 }}>{r.maTuyenCode}</div>
                        <div style={{ fontSize: 14, fontWeight: 700 }}>{first} → {last}</div>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#fdba74', whiteSpace: 'nowrap' }}>Chọn chỗ →</span>
                    </a>
                  );
                })}
              </div>

              <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.12)', display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#cbd5e1' }}>
                <span>✓ Cam kết không trùng ghế</span>
                <span>✓ Hoàn/Đổi vé linh hoạt</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FLOATING STATS STRIP */}
      <div className="bf-container">
        <div className="bf-stats-strip">
          <div>
            <div className="bf-stat-val">100%</div>
            <div className="bf-stat-lbl">Chống trùng ghế chuẩn PostgreSQL GiST</div>
          </div>
          <div>
            <div className="bf-stat-val">10 phút</div>
            <div className="bf-stat-lbl">Giữ chỗ tự động real-time khi thanh toán</div>
          </div>
          <div>
            <div className="bf-stat-val">QR Tức thì</div>
            <div className="bf-stat-lbl">Xuất vé điện tử & hóa đơn ngay lập tức</div>
          </div>
          <div>
            <div className="bf-stat-val">24/7 AI</div>
            <div className="bf-stat-lbl">Trợ lý ảo & CSKH hỗ trợ xuyên suốt</div>
          </div>
        </div>
      </div>

      {/* FEATURED ROUTES */}
      <section id="tuyen-pho-bien" className="bf-section">
        <div className="bf-container">
          <div className="bf-section-head">
            <div>
              <div className="bf-section-eyebrow">Mạng lưới tuyến liên tỉnh</div>
              <h2 className="bf-section-title">Tuyến đường nổi bật đang mở bán</h2>
            </div>
            <a href="/app/" style={{ color: '#1d4ed8', fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
              Xem tất cả chuyến xe →
            </a>
          </div>

          {routes.length === 0 ? (
            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 20, padding: 32, textAlign: 'center', color: '#64748b' }}>
              Khám phá các tuyến đường liên tỉnh đang mở bán trên cổng đặt vé BusFlow.
            </div>
          ) : (
            <div className="bf-routes-grid">
              {routes.map((r) => {
                const stops = r.tuyenTrams ?? [];
                const first = stops[0]?.tram?.tenTram || r.benDi || 'Bến đi';
                const last = stops[stops.length - 1]?.tram?.tenTram || r.benDen || 'Bến đến';
                const fromId = stops[0]?.tram?.maTram;
                const toId = stops[stops.length - 1]?.tram?.maTram;
                const href = fromId && toId
                  ? `/app/?fromStopId=${encodeURIComponent(fromId)}&toStopId=${encodeURIComponent(toId)}`
                  : '/app/';
                return (
                  <div key={r.maTuyen} className="bf-route-card">
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                        <span className="bf-route-code">{r.maTuyenCode}</span>
                        <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                          {stops.length > 0 ? `${stops.length} điểm đón/trả` : 'Xe chất lượng cao'}
                        </span>
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>
                        {first} → {last}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12, color: '#64748b' }}>
                        <span style={{ background: '#f1f5f9', padding: '4px 10px', borderRadius: 8 }}>Wi-Fi miễn phí</span>
                        <span style={{ background: '#f1f5f9', padding: '4px 10px', borderRadius: 8 }}>Sạc USB</span>
                        <span style={{ background: '#f1f5f9', padding: '4px 10px', borderRadius: 8 }}>Điều hòa</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, borderTop: '1px solid #f1f5f9' }}>
                      <span style={{ fontSize: 13, color: '#059669', fontWeight: 700 }}>● Đang mở bán</span>
                      <a href={href} style={{ color: '#2563eb', fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
                        Đặt vé ngay →
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* FEATURES */}
      <section id="tinh-nang" className="bf-section" style={{ paddingTop: 12 }}>
        <div className="bf-container">
          <div className="bf-section-head">
            <div>
              <div className="bf-section-eyebrow">Trải nghiệm chuẩn 5 sao</div>
              <h2 className="bf-section-title">Tại sao hành khách chọn BusFlow?</h2>
            </div>
          </div>
          <div className="bf-features-grid">
            <div className="bf-feature-card">
              <div className="bf-feature-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>🪑</div>
              <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>Chọn ghế 2 tầng trực quan</div>
              <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6, margin: 0 }}>
                Xem sơ đồ ghế/giường chính xác theo từng chặng đón-trả, cập nhật trạng thái trống real-time qua WebSocket.
              </p>
            </div>
            <div className="bf-feature-card">
              <div className="bf-feature-icon" style={{ background: '#fff7ed', color: '#ea580c' }}>⚡</div>
              <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>Vé điện tử QR siêu tốc</div>
              <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6, margin: 0 }}>
                Nhận vé QR xác thực chữ ký HMAC và xuất PDF ngay sau thanh toán. Tài xế quét lên xe trong 1 giây.
              </p>
            </div>
            <div className="bf-feature-card">
              <div className="bf-feature-icon" style={{ background: '#ecfdf5', color: '#059669' }}>🔄</div>
              <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>Đổi chuyến & Hoàn tiền minh bạch</div>
              <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6, margin: 0 }}>
                Chính sách phí minh bạch theo giờ khởi hành, hỗ trợ đổi ghế/đổi chuyến và tự động tích điểm thành viên.
              </p>
            </div>
            <div className="bf-feature-card">
              <div className="bf-feature-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>🛡️</div>
              <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>Điều hành an toàn chuẩn hóa</div>
              <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6, margin: 0 }}>
                Kiểm soát nghiêm ngặt hạn đăng kiểm xe, hạng bằng lái và thời gian nghỉ tối thiểu của tài xế trên mọi chuyến.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bf-footer">
        <div className="bf-container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
          <div>
            <div style={{ color: '#fff', fontSize: 20, fontWeight: 800, marginBottom: 6 }}>BusFlow</div>
            <div style={{ fontSize: 13 }}>Hệ thống quản trị vận tải & đặt vé xe khách liên tỉnh hiện đại.</div>
          </div>
          <div style={{ display: 'flex', gap: 20, fontSize: 13, fontWeight: 600 }}>
            <a href="/app/" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Cổng hành khách</a>
            <a href="/admin/" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Cổng quản trị</a>
            <span style={{ color: '#fdba74' }}>Hotline: 1900-6067</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
