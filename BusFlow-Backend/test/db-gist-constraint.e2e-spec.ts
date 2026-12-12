import { Pool } from 'pg';
import { randomUUID } from 'crypto';

describe('ChiTietDatVe GiST segment exclusion constraint', () => {
  let pool: Pool;
  const maChuyen = randomUUID();
  const maGhe = randomUUID();
  const maTuyen = randomUUID();
  const maXe = randomUUID();
  const maKhachHang = randomUUID();
  const maTram1 = randomUUID();
  const maTram2 = randomUUID();
  const maTram3 = randomUUID();
  const maDatVe1 = randomUUID();
  const maDatVe2 = randomUUID();
  const maDatVe3 = randomUUID();
  const maDatVe4 = randomUUID();
  const firstDetailId = randomUUID();

  beforeAll(async () => {
    const url = process.env.DATABASE_URL || 'postgresql://busflow:busflow@postgres:5432/busflow?schema=public';
    pool = new Pool({ connectionString: url });

    await pool.query(
      `INSERT INTO tuyen_duong (ma_tuyen, ma_tuyen_code, ben_di, ben_den, cu_ly, gia_toi_thieu, gia_toi_da, trang_thai)
       VALUES ($1, $2, 'Ben A', 'Ben C', 100, 50000, 300000, 'HOAT_DONG')`,
      [maTuyen, `TEST-${maTuyen.slice(0, 8)}`],
    );
    await pool.query(
      `INSERT INTO tram_dung (ma_tram, ten_tram, dia_chi, tinh_thanh, trang_thai)
       VALUES ($1, 'Tram 1', 'DC 1', 'HN', 'HOAT_DONG'),
              ($2, 'Tram 2', 'DC 2', 'HY', 'HOAT_DONG'),
              ($3, 'Tram 3', 'DC 3', 'HP', 'HOAT_DONG')`,
      [maTram1, maTram2, maTram3],
    );
    await pool.query(
      `INSERT INTO xe (ma_xe, bien_so, loai_xe, so_tang, so_cho, han_dang_kiem, tai_trong_khoang_hang, trang_thai, trang_thai_bao_tri)
       VALUES ($1, $2, 'GHE_NGOI_29', 1, 29, '2028-12-31', 500, 'SAN_SANG', 'BINH_THUONG')`,
      [maXe, `29T-${maXe.slice(0, 6)}`],
    );
    await pool.query(
      `INSERT INTO ghe (ma_ghe, ma_xe, so_ghe, loai_ghe, vi_tri, tang, hang, cot)
       VALUES ($1, $2, 'A1', 'THUONG', 'T1-H1-C1', 1, 1, 1)`,
      [maGhe, maXe],
    );
    await pool.query(
      `INSERT INTO chuyen_xe (ma_chuyen, ma_tuyen, ma_xe, gio_khoi_hanh, gio_den_du_kien, gia_ve_co_ban, trang_thai)
       VALUES ($1, $2, $3, NOW() + interval '1 day', NOW() + interval '1 day 3 hours', 150000, 'MO_BAN')`,
      [maChuyen, maTuyen, maXe],
    );
    await pool.query(
      `INSERT INTO khach_hang (ma_khach_hang, ho_ten, so_dien_thoai, hang_thanh_vien, tong_diem)
       VALUES ($1, 'Test GiST', '0900000001', 'DONG', 0)`,
      [maKhachHang],
    );
    for (const id of [maDatVe1, maDatVe2, maDatVe3, maDatVe4]) {
      await pool.query(
        `INSERT INTO dat_ve (ma_dat_ve, ma_khach_hang, ma_chuyen, kenh_ban, tong_tien, trang_thai, thoi_han_thanh_toan)
         VALUES ($1, $2, $3, 'TRUC_TUYEN', 100000, 'DA_THANH_TOAN', NOW() + interval '10 minutes')`,
        [id, maKhachHang, maChuyen],
      );
    }
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM chi_tiet_dat_ve WHERE ma_chuyen = $1`, [maChuyen]).catch(() => undefined);
    await pool.query(`DELETE FROM dat_ve WHERE ma_chuyen = $1`, [maChuyen]).catch(() => undefined);
    await pool.query(`DELETE FROM chuyen_xe WHERE ma_chuyen = $1`, [maChuyen]).catch(() => undefined);
    await pool.query(`DELETE FROM ghe WHERE ma_xe = $1`, [maXe]).catch(() => undefined);
    await pool.query(`DELETE FROM xe WHERE ma_xe = $1`, [maXe]).catch(() => undefined);
    await pool.query(`DELETE FROM tram_dung WHERE ma_tram IN ($1, $2, $3)`, [maTram1, maTram2, maTram3]).catch(() => undefined);
    await pool.query(`DELETE FROM tuyen_duong WHERE ma_tuyen = $1`, [maTuyen]).catch(() => undefined);
    await pool.query(`DELETE FROM khach_hang WHERE ma_khach_hang = $1`, [maKhachHang]).catch(() => undefined);
    await pool.end();
  });

  async function insertDetail(params: {
    id?: string;
    maDatVe: string;
    thuTuLen: number;
    thuTuXuong: number;
    trangThai: string;
  }) {
    const id = params.id ?? randomUUID();
    const res = await pool.query(
      `INSERT INTO chi_tiet_dat_ve
         (ma_chi_tiet, ma_dat_ve, ma_chuyen, ma_ghe, gia_ve, trang_thai, ma_tram_len, ma_tram_xuong, thu_tu_len, thu_tu_xuong)
       VALUES ($1, $2, $3, $4, 100000, $5::"TrangThaiChiTietDatVe", $6, $7, $8, $9)
       RETURNING ma_chi_tiet`,
      [id, params.maDatVe, maChuyen, maGhe, params.trangThai, maTram1, maTram2, params.thuTuLen, params.thuTuXuong],
    );
    return res.rows[0];
  }

  it('rejects overlapping segment [2,4) when [1,3) is active with PG error 23P01', async () => {
    await insertDetail({
      id: firstDetailId,
      maDatVe: maDatVe1,
      thuTuLen: 1,
      thuTuXuong: 3,
      trangThai: 'DA_THANH_TOAN',
    });

    await expect(
      insertDetail({
        maDatVe: maDatVe2,
        thuTuLen: 2,
        thuTuXuong: 4,
        trangThai: 'CHO_THANH_TOAN',
      }),
    ).rejects.toMatchObject({ code: '23P01' });
  });

  it('allows adjacent non-overlapping segment [3,5) on same (maChuyen, maGhe)', async () => {
    const row = await insertDetail({
      maDatVe: maDatVe3,
      thuTuLen: 3,
      thuTuXuong: 5,
      trangThai: 'DA_THANH_TOAN',
    });
    expect(row).toHaveProperty('ma_chi_tiet');
  });

  it('allows re-booking [1,3) once previous row transitions to DA_HUY or HET_HAN', async () => {
    await pool.query(
      `UPDATE chi_tiet_dat_ve SET trang_thai = 'DA_HUY'::"TrangThaiChiTietDatVe" WHERE ma_chi_tiet = $1`,
      [firstDetailId],
    );
    const row = await insertDetail({
      maDatVe: maDatVe4,
      thuTuLen: 1,
      thuTuXuong: 3,
      trangThai: 'CHO_THANH_TOAN',
    });
    expect(row).toHaveProperty('ma_chi_tiet');
  });
});
