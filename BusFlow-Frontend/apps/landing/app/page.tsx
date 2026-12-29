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
      <section className="bf-hero">
        <div className="bf-container">
          <header className="bf-nav">
            <a href="/" className="bf-brand">
              <span className="bf-brand-mark" aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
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
              <a href="#tuyen-duong" className="bf-nav-link">Mạng lưới tuyến</a>
              <a href="#dich-vu" className="bf-nav-link">Tiêu chuẩn dịch vụ</a>
              <a href="/admin/" className="bf-nav-link">Điều hành</a>
              <a href="/app/" className="bf-btn-gold">Đặt vé ngay</a>
            </nav>
          </header>

          <div className="bf-hero-grid-layout">
            <div>
              <div className="bf-kicker">BusFlow Signature Class</div>
              <h1 className="bf-hero-title">
                Chuẩn mực di chuyển hạng thương gia liên tỉnh
              </h1>
              <p className="bf-hero-sub">
                Không gian cabin Limousine và giường nằm cao cấp, lịch trình khởi hành đúng giờ, chọn chính xác vị trí ghế mong muốn và xuất vé điện tử ngay lập tức.
              </p>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                <a href="/app/" className="bf-btn-gold">Tìm chuyến &amp; đặt vé</a>
                <a href="/app/my-tickets" className="bf-btn-outline">Tra cứu vé của tôi</a>
              </div>
            </div>

            <div className="bf-concierge-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.18em', color: '#d4af6a' }}>
                  Tuyến khởi hành hằng ngày
                </span>
                <span style={{ fontSize: 12, color: '#9e9b93' }}>Mở bán trực tuyến</span>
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
                        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', color: '#d4af6a', marginBottom: 4 }}>
                          {r.maTuyenCode}
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 500 }}>
                          {first} — {last}
                        </div>
                      </div>
                      <span style={{ fontSize: 12, color: '#d4af6a', fontWeight: 500, whiteSpace: 'nowrap' }}>
                        Đặt chỗ →
                      </span>
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="bf-metrics-bar">
        <div className="bf-container">
          <div className="bf-metrics-grid">
            <div>
              <div className="bf-serif" style={{ fontSize: 26, fontWeight: 700, color: '#14171f' }}>Đúng vị trí</div>
              <div style={{ fontSize: 13, color: '#66635b', marginTop: 4 }}>Cam kết chuẩn số ghế đã chọn</div>
            </div>
            <div>
              <div className="bf-serif" style={{ fontSize: 26, fontWeight: 700, color: '#14171f' }}>Limousine VIP</div>
              <div style={{ fontSize: 13, color: '#66635b', marginTop: 4 }}>Cabin riêng tư, ghế da ngả sâu</div>
            </div>
            <div>
              <div className="bf-serif" style={{ fontSize: 26, fontWeight: 700, color: '#14171f' }}>Vé điện tử QR</div>
              <div style={{ fontSize: 13, color: '#66635b', marginTop: 4 }}>Lên xe nhanh, không cần in giấy</div>
            </div>
            <div>
              <div className="bf-serif" style={{ fontSize: 26, fontWeight: 700, color: '#14171f' }}>1900 6067</div>
              <div style={{ fontSize: 13, color: '#66635b', marginTop: 4 }}>Tổng đài hỗ trợ hành khách 24/7</div>
            </div>
          </div>
        </div>
      </div>

      <section id="tuyen-duong" className="bf-section">
        <div className="bf-container">
          <div className="bf-section-head">
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.2em', color: '#9a7136', marginBottom: 6 }}>
                Mạng lưới khai thác
              </div>
              <h2 className="bf-section-title">Các tuyến đường trọng điểm</h2>
            </div>
            <a href="/app/" style={{ color: '#14171f', fontWeight: 600, fontSize: 13, textDecoration: 'none', borderBottom: '1px solid #b58a4a', paddingBottom: 2 }}>
              Xem toàn bộ lịch trình
            </a>
          </div>

          {routes.length === 0 ? (
            <div style={{ background: '#fff', border: '1px solid #e6e2d8', borderRadius: 12, padding: 36, textAlign: 'center', color: '#66635b' }}>
              Vui lòng truy cập cổng đặt vé để tra cứu lịch trình khởi hành mới nhất.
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
                        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#9a7136', textTransform: 'uppercase' }}>
                          {r.maTuyenCode}
                        </span>
                        <span style={{ fontSize: 12, color: '#66635b' }}>
                          {stops.length > 0 ? `${stops.length} điểm đón trả` : 'Khởi hành hằng ngày'}
                        </span>
                      </div>
                      <div className="bf-serif" style={{ fontSize: 19, fontWeight: 600, color: '#14171f', marginBottom: 12 }}>
                        {first} — {last}
                      </div>
                      <div style={{ fontSize: 12, color: '#66635b' }}>
                        Wi-Fi • Cổng sạc USB • Khăn lạnh &amp; Nước suối
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, borderTop: '1px solid #f1efe9' }}>
                      <span style={{ fontSize: 12, color: '#166534', fontWeight: 600 }}>Đang mở bán</span>
                      <a href={href} style={{ color: '#14171f', fontWeight: 600, fontSize: 13, textDecoration: 'none' }}>
                        Chọn chuyến →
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
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.2em', color: '#9a7136', marginBottom: 6 }}>
                Tiêu chuẩn phục vụ
              </div>
              <h2 className="bf-section-title">Trải nghiệm xứng tầm trên từng cây số</h2>
            </div>
          </div>

          <div className="bf-pillars-grid">
            <div className="bf-pillar-card">
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.2em', color: '#b58a4a', marginBottom: 14 }}>01</div>
              <h3 className="bf-serif" style={{ fontSize: 20, margin: '0 0 10px', color: '#14171f' }}>Đội xe đời mới</h3>
              <p style={{ fontSize: 14, color: '#66635b', lineHeight: 1.7, margin: 0 }}>
                Toàn bộ xe Limousine và giường nằm được bảo dưỡng định kỳ, kiểm định nghiêm ngặt trước mỗi chuyến xuất bến.
              </p>
            </div>
            <div className="bf-pillar-card">
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.2em', color: '#b58a4a', marginBottom: 14 }}>02</div>
              <h3 className="bf-serif" style={{ fontSize: 20, margin: '0 0 10px', color: '#14171f' }}>Đổi chuyến linh hoạt</h3>
              <p style={{ fontSize: 14, color: '#66635b', lineHeight: 1.7, margin: 0 }}>
                Chính sách đổi giờ, đổi ghế và hoàn vé công khai minh bạch trực tiếp trên hệ thống mà không cần chờ đợi tại quầy.
              </p>
            </div>
            <div className="bf-pillar-card">
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.2em', color: '#b58a4a', marginBottom: 14 }}>03</div>
              <h3 className="bf-serif" style={{ fontSize: 20, margin: '0 0 10px', color: '#14171f' }}>An toàn tuyệt đối</h3>
              <p style={{ fontSize: 14, color: '#66635b', lineHeight: 1.7, margin: 0 }}>
                Đội ngũ tài xế giàu kinh nghiệm, tuân thủ chặt chẽ quy định hạng bằng lái và thời gian nghỉ giữa các hành trình.
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="bf-footer">
        <div className="bf-container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
          <div>
            <div className="bf-serif" style={{ color: '#fff', fontSize: 22, fontWeight: 700, marginBottom: 6 }}>BusFlow</div>
            <div style={{ fontSize: 13 }}>Dịch vụ vận tải hành khách liên tỉnh hạng thương gia.</div>
          </div>
          <div style={{ display: 'flex', gap: 24, fontSize: 13, fontWeight: 500 }}>
            <a href="/app/" style={{ color: '#d6d3cb', textDecoration: 'none' }}>Đặt vé trực tuyến</a>
            <a href="/admin/" style={{ color: '#d6d3cb', textDecoration: 'none' }}>Điều hành nội bộ</a>
            <span style={{ color: '#d4af6a' }}>Tổng đài: 1900 6067</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
