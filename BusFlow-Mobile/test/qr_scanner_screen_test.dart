import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:busflow_mobile/features/driver/driver_repository.dart';
import 'package:busflow_mobile/features/driver/qr_scanner_screen.dart';

class MockDriverRepository extends Mock implements DriverRepository {}

void main() {
  testWidgets(
    'displays green valid card on HOP_LE, red card on DA_SU_DUNG, and network/401 error card with paused scanner',
    (tester) async {
      final mockRepo = MockDriverRepository();
      var fakeNow = DateTime(2026, 12, 12, 8, 0, 0);

      Widget buildScanner() => ProviderScope(
            overrides: [
              driverRepositoryProvider.overrideWithValue(mockRepo),
            ],
            child: MaterialApp(
              home: QrScannerScreen(
                maChuyen: 'trip-1',
                enableCamera: false,
                clock: () => fakeNow,
              ),
            ),
          );

      Future<void> triggerCode(String code) async {
        await tester.enterText(find.byKey(const Key('qr_manual_input')), code);
        await tester.tap(find.byKey(const Key('qr_submit_button')));
        await tester.pumpAndSettle();
      }

      await tester.pumpWidget(buildScanner());

      // 1. Valid ticket -> green card
      when(() => mockRepo.scanQr('trip-1', 'BF.v1.a.b')).thenAnswer(
        (_) async => const QrScanResult(
          ketQua: 'HOP_LE',
          soGhe: 'A1',
          hoTen: 'Nguyen A',
        ),
      );
      await triggerCode('BF.v1.a.b');
      expect(find.byKey(const Key('qr_valid_card')), findsOneWidget);
      expect(find.textContaining('Vé hợp lệ'), findsOneWidget);
      expect(find.textContaining('A1'), findsOneWidget);

      // 2. Duplicate scan -> red card with prior timestamp
      fakeNow = fakeNow.add(const Duration(seconds: 3));
      when(() => mockRepo.scanQr('trip-1', 'BF.v1.a.b')).thenAnswer(
        (_) async => const QrScanResult(
          ketQua: 'DA_SU_DUNG',
          daQuetLuc: '2026-12-12T08:05:00Z',
        ),
      );
      await triggerCode('BF.v1.a.b');
      expect(find.byKey(const Key('qr_invalid_card')), findsOneWidget);
      expect(find.textContaining('Vé đã được sử dụng'), findsOneWidget);
      expect(find.textContaining('2026-12-12T08:05:00Z'), findsOneWidget);

      // 3. Offline / connection timeout -> pauses scanner & displays error
      when(() => mockRepo.scanQr('trip-1', 'BF.v2.a.b')).thenThrow(
        DioException.connectionTimeout(
          timeout: const Duration(seconds: 5),
          requestOptions: RequestOptions(path: '/api/v1/boarding/trips/trip-1/scan'),
        ),
      );
      await triggerCode('BF.v2.a.b');
      expect(find.byKey(const Key('qr_network_error_card')), findsOneWidget);
      expect(find.textContaining('Mất kết nối mạng'), findsOneWidget);
      expect(find.byKey(const Key('qr_valid_card')), findsNothing);

      // Resume after acknowledgement and verify 401 expiry also pauses scanner
      await tester.tap(find.byKey(const Key('qr_resume_button')));
      await tester.pumpAndSettle();

      when(() => mockRepo.scanQr('trip-1', 'BF.v3.a.b')).thenThrow(
        DioException(
          requestOptions: RequestOptions(path: '/api/v1/boarding/trips/trip-1/scan'),
          response: Response(
            requestOptions: RequestOptions(path: '/api/v1/boarding/trips/trip-1/scan'),
            statusCode: 401,
          ),
          type: DioExceptionType.badResponse,
        ),
      );
      await triggerCode('BF.v3.a.b');
      expect(find.byKey(const Key('qr_network_error_card')), findsOneWidget);
      expect(find.textContaining('Phiên hết hạn'), findsOneWidget);
    },
  );
}
