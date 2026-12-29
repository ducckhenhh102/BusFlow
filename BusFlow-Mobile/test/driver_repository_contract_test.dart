import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:busflow_mobile/core/api_client.dart';
import 'package:busflow_mobile/core/auth_storage.dart';
import 'package:busflow_mobile/features/driver/driver_repository.dart';

class _InMemoryAuthStorage implements AuthStorage {
  String? _token = 'test-jwt';
  StoredUser? _user;

  @override
  Future<void> clear() async {
    _token = null;
    _user = null;
  }

  @override
  Future<String?> getAccessToken() async => _token;

  @override
  Future<StoredUser?> getUser() async => _user;

  @override
  Future<void> saveSession({required String accessToken, required StoredUser user}) async {
    _token = accessToken;
    _user = user;
  }
}

class _CapturingHttpAdapter implements HttpClientAdapter {
  RequestOptions? lastOptions;
  Map<String, dynamic> nextResponseBody = {};
  int nextStatusCode = 200;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    lastOptions = options;
    return ResponseBody.fromString(
      jsonEncode(nextResponseBody),
      nextStatusCode,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  test('QA-020: ApiDriverRepository.scanQr serializes canonical maQR field and parses nested backend response', () async {
    final adapter = _CapturingHttpAdapter();
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000'))..httpClientAdapter = adapter;
    final apiClient = BusFlowApiClient(storage: _InMemoryAuthStorage(), dioOverride: dio);
    final repo = ApiDriverRepository(apiClient);

    adapter.nextResponseBody = {
      'ketQua': 'HOP_LE',
      'message': 'Vé hợp lệ — mời hành khách lên xe',
      've': {
        'maVe': 've-123',
        'soGhe': 'A1',
        'hoTen': 'Nguyen Van A',
        'tramLen': 'Giap Bat',
        'tramXuong': 'Niem Nghia',
      },
    };

    final res = await repo.scanQr('trip-001', 'BF.v1.payload.sig');

    expect(adapter.lastOptions?.path, '/api/v1/boarding/trips/trip-001/scan');
    expect(adapter.lastOptions?.method, 'POST');
    expect(adapter.lastOptions?.data, {'maQR': 'BF.v1.payload.sig'});
    expect((adapter.lastOptions?.data as Map).containsKey('maQr'), isFalse);

    expect(res.ketQua, 'HOP_LE');
    expect(res.soGhe, 'A1');
    expect(res.hoTen, 'Nguyen Van A');
    expect(res.diemDon, 'Giap Bat');
    expect(res.diemTra, 'Niem Nghia');

    // Also verify DA_SU_DUNG nested daQuetLuc parsing
    adapter.nextResponseBody = {
      'ketQua': 'DA_SU_DUNG',
      'message': 'Vé đã được sử dụng trước đó',
      've': {
        'maVe': 've-123',
        'soGhe': 'A1',
        'hoTen': 'Nguyen Van A',
        'daQuetLuc': '2026-12-29T08:05:00.000Z',
      },
    };
    final dup = await repo.scanQr('trip-001', 'BF.v1.payload.sig');
    expect(dup.ketQua, 'DA_SU_DUNG');
    expect(dup.daQuetLuc, '2026-12-29T08:05:00.000Z');
  });
}
