import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:busflow_mobile/features/passenger/passenger_repository.dart';
import 'package:busflow_mobile/features/passenger/ticket_qr_screen.dart';

void main() {
  testWidgets('renders passenger E-ticket QR code and trip metadata', (tester) async {
    const ticket = TicketDto(
      maVe: 've-1',
      maQr: 'BF.v1.payload.signature',
      soGhe: 'A2',
      tuyen: 'HN-HP',
      gioKhoiHanh: '2026-12-20 08:00',
      diemDon: 'Giap Bat',
      diemTra: 'Niem Nghia',
      trangThai: 'DA_THANH_TOAN',
    );

    await tester.pumpWidget(
      const MaterialApp(
        home: TicketQrScreen(ticket: ticket),
      ),
    );

    expect(find.byKey(const Key('ticket_qr_image')), findsOneWidget);
    expect(find.textContaining('HN-HP — Ghế A2'), findsOneWidget);
    expect(find.textContaining('Giap Bat → Niem Nghia'), findsOneWidget);
    expect(find.textContaining('DA_THANH_TOAN'), findsOneWidget);
  });
}
