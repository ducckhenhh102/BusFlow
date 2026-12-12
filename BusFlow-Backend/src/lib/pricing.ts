import { LoaiGhe } from '@prisma/client';

export interface RouteStopFareInfo {
  thuTuDung: number;
  giaTichLuyTuDau: number;
}

const SEAT_TYPE_MULTIPLIER: Record<LoaiGhe, number> = {
  THUONG: 1.0,
  GIUONG_NAM: 1.0,
  VIP: 1.25,
};

/**
 * Computes deterministic segment fare from origin stop (thuTuLen) to destination stop (thuTuXuong),
 * scaled by seat type multiplier and rounded to nearest 1,000 VND.
 * If stops do not carry cumulative fare differences, falls back to baseFare.
 */
export function calculateSeatFare(
  baseFare: number,
  stops: RouteStopFareInfo[],
  thuTuLen: number,
  thuTuXuong: number,
  loaiGhe: LoaiGhe,
): number {
  if (!Number.isFinite(baseFare) || baseFare <= 0) {
    throw new Error('baseFare must be a positive number');
  }
  if (!Number.isInteger(thuTuLen) || !Number.isInteger(thuTuXuong) || thuTuLen >= thuTuXuong) {
    throw new Error('Invalid segment stop order: thuTuLen must be < thuTuXuong');
  }

  const fromStop = stops.find((s) => s.thuTuDung === thuTuLen);
  const toStop = stops.find((s) => s.thuTuDung === thuTuXuong);
  if (!fromStop || !toStop) {
    throw new Error(`Stops ${thuTuLen} -> ${thuTuXuong} not found on route`);
  }

  const sortedStops = [...stops].sort((a, b) => a.thuTuDung - b.thuTuDung);
  const maxCumulative = sortedStops[sortedStops.length - 1]?.giaTichLuyTuDau ?? 0;
  const segmentDelta = Math.max(0, Number(toStop.giaTichLuyTuDau) - Number(fromStop.giaTichLuyTuDau));

  const rawSegmentFare =
    maxCumulative > 0 && segmentDelta > 0
      ? Math.round((baseFare * segmentDelta) / maxCumulative)
      : baseFare;

  const multiplier = SEAT_TYPE_MULTIPLIER[loaiGhe] ?? 1.0;
  return Math.round((rawSegmentFare * multiplier) / 1000) * 1000;
}
