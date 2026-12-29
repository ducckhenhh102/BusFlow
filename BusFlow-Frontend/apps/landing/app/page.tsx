interface FeaturedRoute {
  maTuyen: string;
  maTuyenCode: string;
  benDi?: string;
  benDen?: string;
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
      <div className="bf-header-wrap">
        <div className="bf-container">
          <header className="bf-nav">
            <a href="/" className="bf-brand">
              <span className="bf-brand-mark" aria-hidden="true">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
              <a href="#tuyen-duong" className="bf-nav-link">Tuyến phổ biến</a>
              <a href="#dich-vu" className="bf-nav-link">Tiện ích</a>
              <a href="/app/my-tickets" className="bf-nav-link">Tra cứu vé</a>
              <a href="/app/" className="bf-btn-primary">Đặt vé ngay</a>
            </nav>
          </header>
        </div>
      </div>

      <section className="bf-hero">
        <div className="bf-container">
          <div className="bf-hero-grid">
            <div>
              <h1 className="bf-hero-title">
                Đặt vé xe khách liên tỉnh <span>dễ dàng, đúng ghế, đúng giờ</span>
              </h1>
              <p className="bf-hero-sub">
                Chủ động chọn vị trí giường nằm và ghế Limousine ngay trên sơ đồ trực quan, thanh toán nhanh gọn và nhận vé điện tử QR trong tích tắc.
              </p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <a href="/app/" className="bf-btn-primary" style={{ padding: '13px 26px', fontSize: 15 }}>
                  Tìm chuyến xe ngay
                </a>
                <a href="/app/my-tickets" className="bf-btn-secondary" style={{ padding: '13px 22px', fontSize: 15 }}>
                  Tra cứu vé của tôi
                </a>
              </div>
            </div>

            <div className="bf-schedule-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Chuyến khởi hành hằng ngày</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#0d9488', background: '#f0fdfa', padding: '4px 10px', borderRadius: 999 }}>
                  Đang mở bán
                </span>
              </div>

              <div>
                {(routes.length > 0 ? routes.slice(0, 4) : [
                  { maTuyen: 'd1', maTuyenCode: 'HN-HP', benDi: 'Hà Nội', benDen: 'Hải Phòng' },
                  { maTuyen: 'd2', maTuyenCode: 'HN-SAPA', benDi: 'Hà Nội', benDen: 'Sa Pa' },
                  { maTuyen: 'd3', maTuyenCode: 'HN-VINH', benDi: 'Hà Nội', benDen: 'Vinh' },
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
                    <a key={r.maTuyen} href={href} className="bf-route-row">
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#0284c7', marginBottom: 3 }}>
                          {r.maTuyenCode}
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: '#1e293b' }}>
                          {first} → {last}
                        </div>
                      </div>
                      <span style={{ fontSize: 13, color: '#0284c7', fontWeight: 600, whiteSpace: 'nowrap' }}>
                        Chọn ghế →
                      </span>
                    </a>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bf-trust-row">
            <div className="bf-trust-item">
              <div style={{ fontSize: 18, fontWeight: 700, color: '#0284c7' }}>Chuẩn số ghế</div>
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>Giữ chỗ an toàn trong 10 phút</div>
            </div>
            <div className="bf-trust-item">
              <div style={{ fontSize: 18, fontWeight: 700, color: '#0d9488' }}>Xe đời mới</div>
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>Limousine và giường nằm êm ái</div>
            </div>
            <div className="bf-trust-item">
              <div style={{ fontSize: 18, fontWeight: 700, color: '#0284c7' }}>Vé điện tử QR</div>
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>Xuất vé ngay, lên xe nhanh gọn</div>
            </div>
            <div className="bf-trust-item">
              <div style={{ fontSize: 18, fontWeight: 700, color: '#0d9488' }}>1900 6067</div>
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>Hỗ trợ hành khách mỗi ngày</div>
            </div>
          </div>
        </div>
      </section>

      <section id="tuyen-duong" className="bf-section">
        <div className="bf-container">
          <div className="bf-section-head">
            <div>
              <h2 className="bf-section-title">Tuyến đường phổ biến</h2>
              <p style={{ fontSize: 14, color: '#64748b', margin: '6px 0 0' }}>
                Chọn nhanh tuyến hành trình quen thuộc với nhiều khung giờ khởi hành linh hoạt.
              </p>
            </div>
            <a href="/app/" style={{ color: '#0284c7', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>
              Xem tất cả chuyến →
            </a>
          </div>

          {routes.length === 0 ? (
            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 36, textAlign: 'center', color: '#64748b' }}>
              Vui lòng vào trang tìm chuyến để xem lịch trình mở bán mới nhất.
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
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#0369a1', background: '#e0f2fe', padding: '4px 10px', borderRadius: 999 }}>
                          {r.maTuyenCode}
                        </span>
                        <span style={{ fontSize: 12, color: '#64748b' }}>
                          {stops.length > 0 ? `${stops.length} điểm đón trả` : 'Chạy hằng ngày'}
                        </span>
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', marginBottom: 10 }}>
                        {first} → {last}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12, color: '#64748b' }}>
                        <span style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '3px 10px', borderRadius: 8 }}>Wi-Fi</span>
                        <span style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '3px 10px', borderRadius: 8 }}>Sạc USB</span>
                        <span style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '3px 10px', borderRadius: 8 }}>Điều hòa</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, borderTop: '1px solid #f1f5f9' }}>
                      <span style={{ fontSize: 13, color: '#059669', fontWeight: 600 }}>Đang mở bán</span>
                      <a href={href} style={{ color: '#0284c7', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>
                        Đặt vé →
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section id="dich-vu" className="bf-section" style={{ paddingTop: 0 }}>
        <div className="bf-container">
          <div className="bf-section-head">
            <div>
              <h2 className="bf-section-title">Trải nghiệm thoải mái trên mọi hành trình</h2>
            </div>
          </div>

          <div className="bf-pillars-grid">
            <div className="bf-pillar-card">
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, marginBottom: 16 }}>
                01
              </div>
              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 8px', color: '#0f172a' }}>Chọn ghế 2 tầng trực quan</h3>
              <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.65, margin: 0 }}>
                Xem rõ sơ đồ tầng trên, tầng dưới và chọn chính xác vị trí ngồi hoặc giường nằm theo từng chặng.
              </p>
            </div>
            <div className="bf-pillar-card">
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#f0fdfa', color: '#0d9488', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, marginBottom: 16 }}>
                02
              </div>
              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 8px', color: '#0f172a' }}>Đổi chuyến &amp; hoàn vé dễ dàng</h3>
              <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.65, margin: 0 }}>
                Thao tác đổi giờ chạy, đổi ghế hoặc hủy vé trực tuyến minh bạch mà không cần ra quầy chờ đợi.
              </p>
            </div>
            <div className="bf-pillar-card">
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, marginBottom: 16 }}>
                03
              </div>
              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 8px', color: '#0f172a' }}>Chuyến đi an toàn, đúng giờ</h3>
              <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.65, margin: 0 }}>
                Phương tiện được kiểm định kỹ lưỡng và đội ngũ tài xế chuyên nghiệp phục vụ tận tâm suốt chặng đường.
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="bf-footer">
        <div className="bf-container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20, alignItems: 'center' }}>
          <div>
            <div style={{ color: '#0f172a', fontSize: 18, fontWeight: 700, marginBottom: 4 }}>BusFlow</div>
            <div style={{ fontSize: 13 }}>Hệ thống đặt vé và vận hành xe khách liên tỉnh.</div>
          </div>
          <div style={{ display: 'flex', gap: 22, fontSize: 13, fontWeight: 500 }}>
            <a href="/app/" style={{ color: '#475569', textDecoration: 'none' }}>Đặt vé trực tuyến</a>
            <a href="/app/my-tickets" style={{ color: '#475569', textDecoration: 'none' }}>Tra cứu vé</a>
            <span style={{ color: '#0284c7', fontWeight: 600 }}>Tổng đài: 1900 6067</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
