import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api_client.dart';
import '../auth/auth_provider.dart';

class AssignedTripDto {
  final String maChuyen;
  final String maTuyenCode;
  final String benDi;
  final String benDen;
  final String bienSo;
  final String gioKhoiHanh;
  final String trangThai;

  const AssignedTripDto({
    required this.maChuyen,
    required this.maTuyenCode,
    required this.benDi,
    required this.benDen,
    required this.bienSo,
    required this.gioKhoiHanh,
    required this.trangThai,
  });

  factory AssignedTripDto.fromJson(Map<String, dynamic> json) {
    final tuyen = json['tuyen'] as Map<String, dynamic>? ?? const {};
    final xe = json['xe'] as Map<String, dynamic>? ?? const {};
    return AssignedTripDto(
      maChuyen: json['maChuyen'] as String? ?? '',
      maTuyenCode: tuyen['maTuyenCode'] as String? ?? '',
      benDi: tuyen['benDi'] as String? ?? '',
      benDen: tuyen['benDen'] as String? ?? '',
      bienSo: xe['bienSo'] as String? ?? '',
      gioKhoiHanh: json['gioKhoiHanh']?.toString() ?? '',
      trangThai: json['trangThai'] as String? ?? '',
    );
  }
}

class ManifestItemDto {
  final String maVe;
  final String soGhe;
  final String hoTen;
  final String? dienThoai;
  final String diemDon;
  final String diemTra;
  final String trangThai;

  const ManifestItemDto({
    required this.maVe,
    required this.soGhe,
    required this.hoTen,
    required this.diemDon,
    required this.diemTra,
    required this.trangThai,
    this.dienThoai,
  });

  factory ManifestItemDto.fromJson(Map<String, dynamic> json) {
    return ManifestItemDto(
      maVe: json['maVe'] as String? ?? json['maChiTiet'] as String? ?? '',
      soGhe: json['soGhe'] as String? ?? '',
      hoTen: json['hoTen'] as String? ?? 'Hành khách',
      dienThoai: json['soDienThoai'] as String? ?? json['dienThoai'] as String?,
      diemDon: json['tramLen'] as String? ?? json['diemDon'] as String? ?? '',
      diemTra: json['tramXuong'] as String? ?? json['diemTra'] as String? ?? '',
      trangThai: json['trangThai'] as String? ?? '',
    );
  }
}

class QrScanResult {
  final String ketQua;
  final String? soGhe;
  final String? hoTen;
  final String? diemDon;
  final String? diemTra;
  final String? daQuetLuc;
  final String? lyDo;

  const QrScanResult({
    required this.ketQua,
    this.soGhe,
    this.hoTen,
    this.diemDon,
    this.diemTra,
    this.daQuetLuc,
    this.lyDo,
  });

  factory QrScanResult.fromJson(Map<String, dynamic> json) {
    final ve = json['ve'] as Map<String, dynamic>? ?? const {};
    return QrScanResult(
      ketQua: json['ketQua'] as String? ?? 'KHONG_HOP_LE',
      soGhe: ve['soGhe'] as String? ?? json['soGhe'] as String?,
      hoTen: ve['hoTen'] as String? ?? json['hoTen'] as String?,
      diemDon: ve['tramLen'] as String? ?? json['diemDon'] as String?,
      diemTra: ve['tramXuong'] as String? ?? json['diemTra'] as String?,
      daQuetLuc: ve['daQuetLuc']?.toString() ??
          json['daQuetLuc']?.toString() ??
          json['thoiGianQuetTruoc']?.toString(),
      lyDo: json['lyDo'] as String? ?? json['message'] as String?,
    );
  }
}

abstract class DriverRepository {
  Future<List<AssignedTripDto>> fetchMyTrips();
  Future<List<ManifestItemDto>> fetchManifest(String maChuyen);
  Future<QrScanResult> scanQr(String maChuyen, String maQr);
  Future<void> departTrip(String maChuyen);
  Future<void> completeTrip(String maChuyen);
}

class ApiDriverRepository implements DriverRepository {
  final BusFlowApiClient _api;

  ApiDriverRepository(this._api);

  @override
  Future<List<AssignedTripDto>> fetchMyTrips() async {
    final res = await _api.dio.get('/api/v1/boarding/my-trips');
    final list = res.data as List<dynamic>;
    return list
        .map((e) => AssignedTripDto.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  @override
  Future<List<ManifestItemDto>> fetchManifest(String maChuyen) async {
    final res = await _api.dio.get('/api/v1/boarding/trips/$maChuyen/manifest');
    final raw = res.data;
    final List<dynamic> items = raw is List
        ? raw
        : (raw as Map<String, dynamic>)['passengers'] as List<dynamic>? ??
            (raw['items'] as List<dynamic>? ?? const []);
    return items
        .map((e) => ManifestItemDto.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  @override
  Future<QrScanResult> scanQr(String maChuyen, String maQr) async {
    final res = await _api.dio.post(
      '/api/v1/boarding/trips/$maChuyen/scan',
      data: {'maQR': maQr},
    );
    return QrScanResult.fromJson(res.data as Map<String, dynamic>);
  }

  @override
  Future<void> departTrip(String maChuyen) async {
    await _api.dio.post('/api/v1/boarding/trips/$maChuyen/depart');
  }

  @override
  Future<void> completeTrip(String maChuyen) async {
    await _api.dio.post('/api/v1/boarding/trips/$maChuyen/complete');
  }
}

final driverRepositoryProvider = Provider<DriverRepository>((ref) {
  return ApiDriverRepository(ref.watch(apiClientProvider));
});
