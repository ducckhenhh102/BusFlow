interface FeaturedRoute {
  maTuyen: string;
  maTuyenCode: string;
  benDi?: string;
  benDen?: string;
  tuyenTrams?: Array<{ tram?: { tenTram: string } }>;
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
    <main style={{ maxWidth: 960, margin: '0 auto', padding: '40px 20px', fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, color: '#1d4ed8', margin: 0 }}>BusFlow</h1>
        <nav style={{ display: 'flex', gap: 16 }}>
          <a href="/app/" style={{ color: '#1d4ed8', fontWeight: 600, textDecoration: 'none' }}>Đặt vé trực tuyến</a>
          <a href="/admin/" style={{ color: '#475569', textDecoration: 'none' }}>Quản trị điều hành</a>
        </nav>
      </header>

      <section style={{ background: '#eff6ff', borderRadius: 16, padding: 32, marginBottom: 32 }}>
        <h2 style={{ fontSize: 32, marginTop: 0, marginBottom: 12, color: '#0f172a' }}>
          Nền tảng đặt vé xe khách liên tỉnh hiện đại
        </h2>
        <p style={{ color: '#334155', marginBottom: 20 }}>
          Chọn ghế trực quan theo chặng, giữ chỗ tức thời 10 phút, thanh toán an toàn và nhận vé điện tử QR ngay lập tức.
        </p>
        <a
          href="/app/"
          style={{
            display: 'inline-block',
            background: '#2563eb',
            color: '#fff',
            padding: '12px 24px',
            borderRadius: 8,
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          Tìm chuyến & Đặt vé ngay
        </a>
      </section>

      <section>
        <h3 style={{ fontSize: 20, marginBottom: 16, color: '#0f172a' }}>Tuyến đường nổi bật</h3>
        {routes.length === 0 ? (
          <p style={{ color: '#64748b' }}>Khám phá các tuyến đường liên tỉnh đang mở bán trên BusFlow.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
            {routes.map((r) => {
              const stops = r.tuyenTrams ?? [];
              const first = stops[0]?.tram?.tenTram || r.benDi || '';
              const last = stops[stops.length - 1]?.tram?.tenTram || r.benDen || '';
              return (
                <div
                  key={r.maTuyen}
                  style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, background: '#fff' }}
                >
                  <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 6 }}>{r.maTuyenCode}</div>
                  <div style={{ fontSize: 14, color: '#475569', marginBottom: 12 }}>
                    {first && last ? `${first} → ${last}` : 'Tuyến xe khách liên tỉnh'}
                  </div>
                  <a href="/app/" style={{ fontSize: 14, color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}>
                    Đặt vé →
                  </a>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
