type Stop = { thuTuDung: number; kmTichLuy?: number | null };
type Sale = { maGhe: string; thuTuLen: number; thuTuXuong: number };
export const percentage = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 100000) / 1000 : null;

// A seat can be sold again at the arrival stop. Never infer kilometres from fares.
export function usage(route: { cuLy: number; tuyenTrams: Stop[] }, capacity: number, sales: Sale[]) {
  const stops = [...route.tuyenTrams].sort((a, b) => a.thuTuDung - b.thuTuDung);
  if (capacity <= 0 || stops.length < 2 || stops.some((s, i) => s.thuTuDung !== i + 1)) return null;
  const km = stops.map((s, i) => s.kmTichLuy ?? (i === 0 ? 0 : i === stops.length - 1 ? route.cuLy : NaN));
  if (
    km[0] !== 0 ||
    km[km.length - 1] !== route.cuLy ||
    km.some((n, i) => !Number.isFinite(n) || (i > 0 && n <= km[i - 1]))
  )
    return null;

  const seats = stops.slice(1).map(() => new Set<string>());
  for (const { maGhe, thuTuLen, thuTuXuong } of sales) {
    if (thuTuLen < 1 || thuTuXuong > stops.length || thuTuLen >= thuTuXuong) return null;
    for (let i = thuTuLen - 1; i < thuTuXuong - 1; i++) {
      if (seats[i].has(maGhe) || seats[i].size >= capacity) return null;
      seats[i].add(maGhe);
    }
  }
  const segments = seats.map((set, i) => ({
    from: i + 1,
    to: i + 2,
    km: km[i + 1] - km[i],
    sold: set.size,
    percent: percentage(set.size, capacity)!,
  }));
  const passengerKm = segments.reduce((sum, s) => sum + s.km * s.sold, 0);
  const seatKm = capacity * route.cuLy;
  const peak = segments.reduce((max, s) => (s.sold > max.sold ? s : max));
  return { segments, peak, passengerKm, seatKm, percent: percentage(passengerKm, seatKm)! };
}
