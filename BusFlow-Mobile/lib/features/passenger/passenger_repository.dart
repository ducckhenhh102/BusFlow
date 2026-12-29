import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api_client.dart';
import '../auth/auth_provider.dart';

class TicketDto {
  final String maVe;
  final String maQr;
  final String soGhe;
  final String tuyen;
  final String gioKhoiHanh;
  final String diemDon;
  final String diemTra;
  final String trangThai;

  const TicketDto({
    required this.maVe,
    required this.maQr,
    required this.soGhe,
    required this.tuyen,
    required this.gioKhoiHanh,
    required this.diemDon,
    required this.diemTra,
    required this.trangThai,
  });

  factory TicketDto.fromJson(Map<String, dynamic> json) {
    final chiTiet = json['chiTiet'] as Map<String, dynamic>? ?? const {};
    final ghe = chiTiet['ghe'] as Map<String, dynamic>? ?? const {};
    final tramLen = chiTiet['tramLen'] as Map<String, dynamic>? ?? const {};
    final tramXuong = chiTiet['tramXuong'] as Map<String, dynamic>? ?? const {};
    final datVe = chiTiet['datVe'] as Map<String, dynamic>? ?? const {};
    final chuyen = datVe['chuyen'] as Map<String, dynamic>? ?? const {};
    final tuyen = chuyen['tuyen'] as Map<String, dynamic>? ?? const {};

    return TicketDto(
      maVe: json['maVe'] as String? ?? json['maChiTiet'] as String? ?? '',
      maQr: json['maQr'] as String? ?? '',
      soGhe: ghe['soGhe'] as String? ?? json['soGhe'] as String? ?? '',
      tuyen: tuyen['maTuyenCode'] as String? ??
          json['tuyen'] as String? ??
          json['maTuyenCode'] as String? ??
          '',
      gioKhoiHanh: chuyen['gioKhoiHanh']?.toString() ??
          json['gioKhoiHanh']?.toString() ??
          '',
      diemDon: tramLen['tenTram'] as String? ?? json['diemDon'] as String? ?? '',
      diemTra: tramXuong['tenTram'] as String? ?? json['diemTra'] as String? ?? '',
      trangThai: json['trangThai'] as String? ?? '',
    );
  }
}

class NotificationItemDto {
  final String maThongBao;
  final String tieuDe;
  final String noiDung;
  final String thoiGianGui;

  const NotificationItemDto({
    required this.maThongBao,
    required this.tieuDe,
    required this.noiDung,
    required this.thoiGianGui,
  });

  factory NotificationItemDto.fromJson(Map<String, dynamic> json) {
    return NotificationItemDto(
      maThongBao: json['maThongBao'] as String? ?? '',
      tieuDe: json['tieuDe'] as String? ?? '',
      noiDung: json['noiDung'] as String? ?? '',
      thoiGianGui: json['thoiGianGui']?.toString() ?? '',
    );
  }
}

abstract class PassengerRepository {
  Future<List<TicketDto>> fetchMyTickets();
  Future<List<NotificationItemDto>> fetchNotifications();
}

class ApiPassengerRepository implements PassengerRepository {
  final BusFlowApiClient _api;

  ApiPassengerRepository(this._api);

  @override
  Future<List<TicketDto>> fetchMyTickets() async {
    final res = await _api.dio.get('/api/v1/tickets/my');
    final list = res.data as List<dynamic>;
    return list
        .map((e) => TicketDto.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  @override
  Future<List<NotificationItemDto>> fetchNotifications() async {
    final res = await _api.dio.get('/api/v1/notifications/my');
    final list = res.data as List<dynamic>;
    return list
        .map((e) => NotificationItemDto.fromJson(e as Map<String, dynamic>))
        .toList();
  }
}

final passengerRepositoryProvider = Provider<PassengerRepository>((ref) {
  return ApiPassengerRepository(ref.watch(apiClientProvider));
});
