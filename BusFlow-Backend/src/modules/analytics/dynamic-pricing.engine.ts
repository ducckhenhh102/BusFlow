export interface PricingInput {
  currentPrice: number;
  minPrice: number;
  maxPrice: number;
  occupancyRate: number;
  bookingVelocityPerHour: number;
  hoursToDeparture: number;
  historicalCompletedTrips: number;
}

export interface PricingSuggestionResult {
  status: 'DE_XUAT' | 'DU_LIEU_KHONG_DU_TIN_CAY';
  suggestedPrice: number;
  persisted: boolean;
  reason: string;
}

export function computeSuggestedFare(input: PricingInput): PricingSuggestionResult {
  if (input.historicalCompletedTrips < 5) {
    return {
      status: 'DU_LIEU_KHONG_DU_TIN_CAY',
      suggestedPrice: input.currentPrice,
      persisted: false,
      reason: `Tuyến mới có ${input.historicalCompletedTrips}/5 chuyến hoàn thành, chưa đủ dữ liệu tin cậy`,
    };
  }

  let multiplier = 1.0;
  const reasons: string[] = [];

  if (input.occupancyRate >= 80) {
    multiplier += 0.15;
    reasons.push(`Tỷ lệ lấp đầy cao (${input.occupancyRate.toFixed(1)}%)`);
  } else if (input.occupancyRate >= 65) {
    multiplier += 0.08;
    reasons.push(`Tỷ lệ lấp đầy tốt (${input.occupancyRate.toFixed(1)}%)`);
  } else if (input.occupancyRate < 30 && input.hoursToDeparture <= 24) {
    multiplier -= 0.1;
    reasons.push(`Tỷ lệ lấp đầy thấp gần giờ chạy (${input.occupancyRate.toFixed(1)}%)`);
  }

  if (input.bookingVelocityPerHour >= 4) {
    multiplier += 0.05;
    reasons.push(`Tốc độ bán nhanh (${input.bookingVelocityPerHour.toFixed(1)} vé/giờ)`);
  }

  const rounded = Math.round((input.currentPrice * multiplier) / 1000) * 1000;
  const clamped = Math.min(input.maxPrice, Math.max(input.minPrice, rounded));

  return {
    status: 'DE_XUAT',
    suggestedPrice: clamped,
    persisted: true,
    reason: reasons.length > 0 ? reasons.join('; ') : 'Giữ ổn định theo cung cầu hiện tại',
  };
}
