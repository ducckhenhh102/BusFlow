import { LoaiGhe, LoaiXe } from '@prisma/client';

export interface SeatSpec {
  soGhe: string;
  loaiGhe: LoaiGhe;
  viTri: string;
  tang: number;
  hang: number;
  cot: number;
}

export function getVehicleSpec(loaiXe: LoaiXe): { soTang: number; soCho: number } {
  switch (loaiXe) {
    case LoaiXe.GHE_NGOI_29:
    case LoaiXe.LIMOUSINE_29:
      return { soTang: 1, soCho: 29 };
    case LoaiXe.GIUONG_NAM_36:
      return { soTang: 2, soCho: 36 };
    case LoaiXe.GIUONG_NAM_45:
      return { soTang: 2, soCho: 45 };
  }
}

export function generateSeatMatrix(loaiXe: LoaiXe): SeatSpec[] {
  const { soCho } = getVehicleSpec(loaiXe);
  const seats: SeatSpec[] = [];

  if (loaiXe === LoaiXe.GHE_NGOI_29 || loaiXe === LoaiXe.LIMOUSINE_29) {
    const prefix = loaiXe === LoaiXe.LIMOUSINE_29 ? 'V' : 'A';
    const loaiGhe = loaiXe === LoaiXe.LIMOUSINE_29 ? LoaiGhe.VIP : LoaiGhe.THUONG;
    for (let i = 1; i <= soCho; i++) {
      const hang = Math.ceil(i / 4);
      const cot = ((i - 1) % 4) + 1;
      seats.push({
        soGhe: `${prefix}${i}`,
        loaiGhe,
        viTri: `T1-H${hang}-C${cot}`,
        tang: 1,
        hang,
        cot,
      });
    }
    return seats;
  }

  const floor1Count = loaiXe === LoaiXe.GIUONG_NAM_36 ? 18 : 23;
  const floor2Count = soCho - floor1Count;

  for (let i = 1; i <= floor1Count; i++) {
    const hang = Math.ceil(i / 3);
    const cot = ((i - 1) % 3) + 1;
    seats.push({
      soGhe: `A${i}`,
      loaiGhe: LoaiGhe.GIUONG_NAM,
      viTri: `T1-H${hang}-C${cot}`,
      tang: 1,
      hang,
      cot,
    });
  }
  for (let i = 1; i <= floor2Count; i++) {
    const hang = Math.ceil(i / 3);
    const cot = ((i - 1) % 3) + 1;
    seats.push({
      soGhe: `B${i}`,
      loaiGhe: LoaiGhe.GIUONG_NAM,
      viTri: `T2-H${hang}-C${cot}`,
      tang: 2,
      hang,
      cot,
    });
  }
  return seats;
}
