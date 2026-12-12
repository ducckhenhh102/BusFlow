import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'passenger_repository.dart';

class TicketQrScreen extends StatelessWidget {
  final TicketDto ticket;

  const TicketQrScreen({super.key, required this.ticket});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(title: const Text('Mã QR lên xe')),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                '${ticket.tuyen} — Ghế ${ticket.soGhe}',
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 8),
              Text('${ticket.diemDon} → ${ticket.diemTra}'),
              const SizedBox(height: 24),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  border: Border.all(color: Colors.black12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: QrImageView(
                  key: const Key('ticket_qr_image'),
                  data: ticket.maQr,
                  version: QrVersions.auto,
                  size: 240,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                'Trạng thái: ${ticket.trangThai}',
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 4),
              Text(
                'Khởi hành: ${ticket.gioKhoiHanh}',
                style: const TextStyle(color: Colors.black54),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
