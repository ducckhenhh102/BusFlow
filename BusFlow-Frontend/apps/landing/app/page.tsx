import { LandingHeaderAuth, LandingMemberLink } from './components/LandingAuthControls';

interface FeaturedRoute {
  maTuyen: string;
  maTuyenCode: string;
  benDi?: string;
  benDen?: string;
  cuLy?: number;
  giaToiThieu?: string | number;
  tuyenTrams?: Array<{
    thuTuDung?: number;
    thoiGianDuKienPhut?: number;
    giaTichLuyTuDau?: string | number;
    tram?: { maTram?: string; tenTram: string; tinhThanh?: string };
  }>;
}

const ROUTE_IMAGES: Record<string, { src: string; tag: string; fallbackDuration: string }> = {
  'HN-HP': { src: '/images/route-haiphong.jpg', tag: 'Biển đảo & Cảng biển', fallbackDuration: '~2 giờ' },
  'HN-SAPA': { src: '/images/route-sapa.jpg', tag: 'Du lịch Tây Bắc', fallbackDuration: '~5 giờ 30p' },
  'HN-VINH': { src: '/images/route-vinh.jpg', tag: 'Miền Trung biển xanh', fallbackDuration: '~5 giờ 30p' },
};

function formatRouteDuration(r: FeaturedRoute): string {
  const stops = r.tuyenTrams ?? [];
  const lastMin = stops.reduce((max, s) => Math.max(max, Number(s.thoiGianDuKienPhut || 0)), 0);
  if (lastMin > 0) {
    const h = Math.floor(lastMin / 60);
    const m = lastMin % 60;
    return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
  }
  return ROUTE_IMAGES[r.maTuyenCode]?.fallbackDuration || 'Chạy hằng ngày';
}

function getRouteStartPrice(r: FeaturedRoute): number {
  const stops = r.tuyenTrams ?? [];
  const maxAccum = stops.reduce((max, s) => Math.max(max, Number(s.giaTichLuyTuDau || 0)), 0);
  if (maxAccum > 0) return maxAccum;
  return Number(r.giaToiThieu || 150000);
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
  const stopMap = new Map<string, { maTram: string; tenTram: string; tinhThanh?: string }>();
  for (const r of routes) {
    for (const ts of r.tuyenTrams ?? []) {
      const id = ts.tram?.maTram;
      if (id && !stopMap.has(id)) {
        stopMap.set(id, {
          maTram: id,
          tenTram: ts.tram?.tenTram || id,
          tinhThanh: ts.tram?.tinhThanh,
        });
      }
    }
  }
  const allStops = Array.from(stopMap.values());
  const defaultFrom = routes[0]?.tuyenTrams?.[0]?.tram?.maTram || '';
  const defaultTo = routes[0]?.tuyenTrams?.[(routes[0]?.tuyenTrams?.length || 1) - 1]?.tram?.maTram || '';
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);

  const displayRoutes: FeaturedRoute[] =
    routes.length > 0
      ? routes
      : [
          { maTuyen: 'd1', maTuyenCode: 'HN-HP', benDi: 'Hà Nội', benDen: 'Hải Phòng', cuLy: 120, giaToiThieu: 150000 },
          { maTuyen: 'd2', maTuyenCode: 'HN-SAPA', benDi: 'Hà Nội', benDen: 'Sa Pa', cuLy: 320, giaToiThieu: 250000 },
          { maTuyen: 'd3', maTuyenCode: 'HN-VINH', benDi: 'Hà Nội', benDen: 'Vinh', cuLy: 310, giaToiThieu: 300000 },
        ];

  return (
    <div>
      {/* STICKY HEADER */}
      <div className="bf-header-wrap">
        <div className="bf-container">
          <header className="bf-nav">
            <a href="/" className="bf-brand">
              <span className="bf-brand-mark" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 6v6" />
                  <path d="M15 6v6" />
                  <path d="M2 12h19.6" />
                  <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                  <circle cx="7" cy="18" r="2" />
                  <path d="M9 18h5" />
                  <circle cx="16" cy="18" r="2" />
                </svg>
              </span>
              <span>
                Bus<span style={{ color: '#bae6fd' }}>Flow</span>
              </span>
            </a>

            <nav className="bf-nav-links">
              <a href="#tuyen-pho-bien" className="bf-nav-link">Tuyến phổ biến</a>
              <a href="#uu-dai" className="bf-nav-link">Ưu đãi</a>
              <a href="/app/my-tickets" className="bf-nav-link">Tra cứu vé</a>
              <LandingHeaderAuth />
            </nav>
          </header>
        </div>
      </div>

      {/* FULL-BLEED SCENIC HERO BANNER */}
      <section
        className="bf-hero-banner"
        style={{ backgroundImage: 'url(/images/route-vinh.jpg)' }}
      >
        <div className="bf-hero-overlay" />
        <div className="bf-container" style={{ width: '100%' }}>
          <div className="bf-hero-content">
            <div className="bf-hero-eyebrow">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Cam kết giữ đúng số ghế · Giá vé niêm yết minh bạch
            </div>
            <h1 className="bf-hero-title">
              Đặt vé xe khách liên tỉnh nhanh chóng, an tâm trên mọi cung đường
            </h1>
            <p className="bf-hero-sub">
              Chủ động chọn giường nằm hoặc ghế Limousine trên sơ đồ 2 tầng trực quan, thanh toán an toàn và nhận vé điện tử QR tức thì.
            </p>
            <div className="bf-hero-perks">
              <span className="bf-hero-perk">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Giữ chỗ an toàn 10 phút
              </span>
              <span className="bf-hero-perk">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Xe đời mới Wi-Fi &amp; sạc USB
              </span>
              <span className="bf-hero-perk">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Đổi / hủy vé trực tuyến
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* FLOATING OVERLAPPING BOOKING WIDGET (Vexere / FUTA style) */}
      <div className="bf-search-float">
        <div className="bf-container">
          <div className="bf-search-card">
            <div className="bf-search-tabs">
              <span className="bf-search-tab-active">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M8 6v6" />
                  <path d="M15 6v6" />
                  <path d="M2 12h19.6" />
                  <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                  <circle cx="7" cy="18" r="2" />
                  <circle cx="16" cy="18" r="2" />
                </svg>
                Xe khách liên tỉnh · Một chiều
              </span>
              <span style={{ fontSize: 12.5, color: '#64748b', fontWeight: 500 }}>
                Tổng đài hỗ trợ đặt vé: <strong style={{ color: '#0064d2' }}>1900 6067</strong>
              </span>
            </div>

            <form action="/app/" method="GET" className="bf-search-bar">
              <input type="hidden" name="autoSearch" value="1" />

              <div className="bf-search-cell">
                <label className="bf-search-label" htmlFor="landing-from">
                  <span style={{ width: 9, height: 9, borderRadius: '50%', border: '2.5px solid #0064d2', display: 'inline-block' }} />
                  Nơi xuất phát
                </label>
                <select id="landing-from" name="fromStopId" defaultValue={defaultFrom} className="bf-search-input">
                  {allStops.length > 0 ? (
                    allStops.map((s) => (
                      <option key={s.maTram} value={s.maTram}>
                        {s.tenTram}{s.tinhThanh ? ` (${s.tinhThanh})` : ''}
                      </option>
                    ))
                  ) : (
                    <option value="">Chọn điểm đi</option>
                  )}
                </select>
              </div>

              <div className="bf-search-cell">
                <label className="bf-search-label" htmlFor="landing-to">
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#f97316', display: 'inline-block' }} />
                  Nơi đến
                </label>
                <select id="landing-to" name="toStopId" defaultValue={defaultTo} className="bf-search-input">
                  {allStops.length > 0 ? (
                    allStops.map((s) => (
                      <option key={s.maTram} value={s.maTram}>
                        {s.tenTram}{s.tinhThanh ? ` (${s.tinhThanh})` : ''}
                      </option>
                    ))
                  ) : (
                    <option value="">Chọn điểm đến</option>
                  )}
                </select>
              </div>

              <div className="bf-search-cell" style={{ borderRight: 'none' }}>
                <label className="bf-search-label" htmlFor="landing-date">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0064d2" strokeWidth="2.2">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  Ngày đi
                </label>
                <input id="landing-date" type="date" name="date" defaultValue={tomorrow} className="bf-search-input" />
              </div>

              <button type="submit" className="bf-search-submit">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                Tìm chuyến
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* POPULAR ROUTES WITH REAL DESTINATION PHOTOGRAPHY */}
      <section id="tuyen-pho-bien" className="bf-section">
        <div className="bf-container">
          <div className="bf-section-head">
            <div>
              <h2 className="bf-section-title">Tuyến đường phổ biến</h2>
              <p className="bf-section-sub">
                Được hành khách đặt nhiều nhất mỗi ngày với tần suất chuyến dày và xe đời mới.
              </p>
            </div>
            <a href="/app/" style={{ color: '#0064d2', fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
              Xem tất cả chuyến →
            </a>
          </div>

          <div className="bf-routes-grid">
            {displayRoutes.map((r, idx) => {
              const stops = r.tuyenTrams ?? [];
              const first = stops[0]?.tram?.tenTram || r.benDi || 'Bến đi';
              const last = stops[stops.length - 1]?.tram?.tenTram || r.benDen || 'Bến đến';
              const fromId = stops[0]?.tram?.maTram;
              const toId = stops[stops.length - 1]?.tram?.maTram;
              const href =
                fromId && toId
                  ? `/app/?fromStopId=${encodeURIComponent(fromId)}&toStopId=${encodeURIComponent(toId)}&date=${tomorrow}&autoSearch=1`
                  : '/app/';
              const fallbackImgs = ['/images/route-haiphong.jpg', '/images/route-sapa.jpg', '/images/route-vinh.jpg'];
              const meta = ROUTE_IMAGES[r.maTuyenCode];
              const imgSrc = meta?.src || fallbackImgs[idx % fallbackImgs.length];
              const startPrice = getRouteStartPrice(r);
              const duration = formatRouteDuration(r);

              return (
                <a key={r.maTuyen} href={href} className="bf-route-card">
                  <div className="bf-route-thumb">
                    <img src={imgSrc} alt={`${r.benDi || first} đi ${r.benDen || last}`} />
                    <div className="bf-route-thumb-grad" />
                    <span
                      style={{
                        position: 'absolute',
                        top: 12,
                        left: 12,
                        background: 'rgba(255,255,255,0.92)',
                        color: '#0064d2',
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '4px 10px',
                        borderRadius: 999,
                      }}
                    >
                      {r.maTuyenCode}
                    </span>
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 12,
                        left: 14,
                        right: 14,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-end',
                        color: '#ffffff',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 11.5, opacity: 0.88 }}>Tuyến xe chất lượng cao</div>
                        <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em' }}>
                          {r.benDi || first} → {r.benDen || last}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bf-route-body">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 13, color: '#475569', fontWeight: 500 }}>
                        {first} → {last}
                      </div>
                      <div style={{ display: 'flex', gap: 12, fontSize: 12.5, color: '#64748b' }}>
                        <span>{r.cuLy ? `${r.cuLy} km` : 'Cao tốc'}</span>
                        <span>·</span>
                        <span>Thời gian: {duration}</span>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingTop: 12,
                        borderTop: '1px solid #f1f5f9',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>Giá vé chỉ từ</div>
                        <div style={{ fontSize: 19, fontWeight: 800, color: '#ea580c' }}>
                          {startPrice.toLocaleString('vi-VN')} <span style={{ fontSize: 13 }}>đ</span>
                        </div>
                      </div>
                      <span
                        style={{
                          padding: '8px 14px',
                          borderRadius: 10,
                          background: '#eff6ff',
                          color: '#0064d2',
                          fontSize: 13,
                          fontWeight: 700,
                        }}
                      >
                        Đặt ngay →
                      </span>
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* PROMOS & BENEFITS */}
      <section id="uu-dai" className="bf-section">
        <div className="bf-container">
          <div className="bf-section-head">
            <div>
              <h2 className="bf-section-title">Ưu đãi &amp; Quyền lợi hành khách</h2>
              <p className="bf-section-sub">Tối ưu chi phí cho mỗi chuyến đi khi đặt vé trực tuyến tại BusFlow.</p>
            </div>
          </div>

          <div className="bf-promo-grid">
            <div className="bf-promo-card" style={{ background: 'linear-gradient(135deg, #eff6ff, #dbeafe)', borderColor: '#bfdbfe' }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0064d2', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Thành viên BusFlow
              </span>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                Tích điểm đổi vé tới 50%
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.6 }}>
                Mỗi 100.000đ chi tiêu nhận ngay 1 điểm thưởng và quy đổi trực tiếp khi thanh toán đơn tiếp theo.
              </p>
              <LandingMemberLink
                guestLabel="Đăng ký thành viên →"
                memberLabel="Xem vé & điểm thưởng →"
                style={{ marginTop: 'auto', paddingTop: 6, color: '#0064d2', fontWeight: 700, fontSize: 13.5, textDecoration: 'none' }}
              />
            </div>

            <div className="bf-promo-card" style={{ background: 'linear-gradient(135deg, #fff7ed, #ffedd5)', borderColor: '#fed7aa' }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#c2410c', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Đặt vé trực tuyến
              </span>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                Chủ động chọn giường &amp; ghế
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.6 }}>
                Sơ đồ tầng trên, tầng dưới cập nhật theo thời gian thực. Giữ chỗ chắc chắn 10 phút trong lúc thanh toán.
              </p>
              <a href="/app/" style={{ marginTop: 'auto', paddingTop: 6, color: '#c2410c', fontWeight: 700, fontSize: 13.5, textDecoration: 'none' }}>
                Chọn ghế ngay →
              </a>
            </div>

            <div className="bf-promo-card" style={{ background: 'linear-gradient(135deg, #f0fdfa, #ccfbf1)', borderColor: '#99f6e4' }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0f766e', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                An tâm khởi hành
              </span>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                Đổi chuyến &amp; hoàn vé minh bạch
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.6 }}>
                Dễ dàng thay đổi lịch trình hoặc gửi yêu cầu hủy vé trực tuyến với biểu phí rõ ràng theo từng khung giờ.
              </p>
              <a href="/app/cancel-reschedule" style={{ marginTop: 'auto', paddingTop: 6, color: '#0f766e', fontWeight: 700, fontSize: 13.5, textDecoration: 'none' }}>
                Xem chính sách đổi/hủy →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* TRUST METRICS */}
      <section className="bf-section">
        <div className="bf-container">
          <div className="bf-trust-grid">
            {[
              { title: '100% đúng ghế', desc: 'Vé điện tử gắn số ghế cố định, không nhồi nhét dọc đường.' },
              { title: 'Xe đời mới', desc: 'Limousine và giường nằm kiểm định định kỳ, khoang sạch êm.' },
              { title: 'Quét QR lên xe', desc: 'Không cần in vé giấy, đối chiếu nhanh chỉ trong 3 giây.' },
              { title: 'Hỗ trợ 1900 6067', desc: 'Đội ngũ CSKH luôn sẵn sàng hỗ trợ hành khách mỗi ngày.' },
            ].map((item) => (
              <div key={item.title} className="bf-trust-card">
                <div style={{ fontSize: 17, fontWeight: 800, color: '#0064d2', marginBottom: 6 }}>
                  {item.title}
                </div>
                <div style={{ fontSize: 13.5, color: '#64748b', lineHeight: 1.6 }}>
                  {item.desc}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bf-footer">
        <div className="bf-container">
          <div className="bf-footer-grid">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <a href="/" className="bf-brand">
                <span className="bf-brand-mark" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 6v6" />
                    <path d="M15 6v6" />
                    <path d="M2 12h19.6" />
                    <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                    <circle cx="7" cy="18" r="2" />
                    <path d="M9 18h5" />
                    <circle cx="16" cy="18" r="2" />
                  </svg>
                </span>
                <span>
                  Bus<span style={{ color: '#7dd3fc' }}>Flow</span>
                </span>
              </a>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, color: 'rgba(224, 242, 254, 0.8)' }}>
                Nền tảng đặt vé xe khách liên tỉnh trực tuyến — chọn ghế 2 tầng trực quan, xuất vé điện tử QR và đổi trả minh bạch.
              </p>
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 14,
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  display: 'inline-flex',
                  flexDirection: 'column',
                  gap: 3,
                  alignSelf: 'flex-start',
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#bae6fd' }}>
                  Tổng đài hỗ trợ hành khách
                </span>
                <a href="tel:19006067" style={{ fontSize: 22, fontWeight: 800, color: '#ffffff', textDecoration: 'none' }}>
                  1900 6067
                </a>
                <span style={{ fontSize: 11.5, color: 'rgba(186, 230, 253, 0.8)' }}>Phục vụ mỗi ngày · 05:00 – 23:00</span>
              </div>
            </div>

            <div>
              <h3 className="bf-footer-col-title">Tuyến phổ biến</h3>
              <ul className="bf-footer-list">
                <li><a href="/app/">Hà Nội → Hải Phòng <span style={{ color: '#fdba74', fontWeight: 700 }}>(150.000đ)</span></a></li>
                <li><a href="/app/">Hà Nội → Sa Pa <span style={{ color: '#fdba74', fontWeight: 700 }}>(350.000đ)</span></a></li>
                <li><a href="/app/">Hà Nội → Vinh <span style={{ color: '#fdba74', fontWeight: 700 }}>(300.000đ)</span></a></li>
                <li><a href="/app/" style={{ color: '#7dd3fc', fontWeight: 700 }}>Xem tất cả chuyến →</a></li>
              </ul>
            </div>

            <div>
              <h3 className="bf-footer-col-title">Dịch vụ</h3>
              <ul className="bf-footer-list">
                <li><a href="/app/">Tìm chuyến xe</a></li>
                <li><a href="/app/my-tickets">Tra cứu vé điện tử</a></li>
                <li><a href="/app/cancel-reschedule">Hủy / Đổi vé trực tuyến</a></li>
                <li>
                  <LandingMemberLink
                    guestLabel="Đăng ký thành viên"
                    memberLabel="Vé của tôi"
                    style={{ color: 'rgba(224, 242, 254, 0.85)', textDecoration: 'none' }}
                  />
                </li>
              </ul>
            </div>

            <div>
              <h3 className="bf-footer-col-title">Hỗ trợ &amp; Thanh toán</h3>
              <ul className="bf-footer-list" style={{ fontSize: 12.5, color: 'rgba(224, 242, 254, 0.8)', gap: 7 }}>
                <li>• Giữ chỗ an toàn 10 phút trong lúc thanh toán.</li>
                <li>• Hủy vé trước ≥ 24h phí 10%, trước ≥ 4h phí 30%.</li>
                <li>• Tích điểm thành viên đổi giảm tới 50% giá vé.</li>
              </ul>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                {['VietQR', 'MoMo', 'VNPay', 'ZaloPay'].map((m) => (
                  <span
                    key={m}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 8,
                      background: 'rgba(255, 255, 255, 0.95)',
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: '#0b3a6e',
                    }}
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="bf-footer-bottom">
            <span>© 2026 BusFlow. Hệ thống đặt vé &amp; vận hành xe khách liên tỉnh.</span>
            <span>hotro@busflow.vn · Giữ chỗ 10 phút · Vé điện tử QR</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
