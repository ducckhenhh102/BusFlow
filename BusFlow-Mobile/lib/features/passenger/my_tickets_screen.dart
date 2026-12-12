import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../auth/auth_provider.dart';
import 'passenger_repository.dart';

class MyTicketsScreen extends ConsumerStatefulWidget {
  const MyTicketsScreen({super.key});

  @override
  ConsumerState<MyTicketsScreen> createState() => _MyTicketsScreenState();
}

class _MyTicketsScreenState extends ConsumerState<MyTicketsScreen> {
  late Future<List<TicketDto>> _future;

  @override
  void initState() {
    super.initState();
    _future = ref.read(passengerRepositoryProvider).fetchMyTickets();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Vé điện tử của tôi'),
        actions: [
          IconButton(
            tooltip: 'Thông báo',
            icon: const Icon(Icons.notifications),
            onPressed: () => context.push('/passenger/notifications'),
          ),
          IconButton(
            tooltip: 'Đăng xuất',
            icon: const Icon(Icons.logout),
            onPressed: () => ref.read(authProvider.notifier).logout(),
          ),
        ],
      ),
      body: FutureBuilder<List<TicketDto>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return Center(child: Text('Không thể tải vé: ${snap.error}'));
          }
          final tickets = snap.data ?? const [];
          if (tickets.isEmpty) {
            return const Center(child: Text('Bạn chưa có vé nào.'));
          }
          return ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: tickets.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (context, idx) {
              final t = tickets[idx];
              return Card(
                child: ListTile(
                  title: Text('${t.tuyen} — Ghế ${t.soGhe}'),
                  subtitle: Text('${t.diemDon} → ${t.diemTra} • ${t.trangThai}'),
                  trailing: const Icon(Icons.qr_code_2),
                  onTap: () => context.push('/passenger/tickets/${t.maVe}', extra: t),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
