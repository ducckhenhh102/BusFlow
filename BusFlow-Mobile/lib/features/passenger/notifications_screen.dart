import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'passenger_repository.dart';

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  late Future<List<NotificationItemDto>> _future;

  @override
  void initState() {
    super.initState();
    _future = ref.read(passengerRepositoryProvider).fetchNotifications();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Thông báo hành trình')),
      body: FutureBuilder<List<NotificationItemDto>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return Center(child: Text('Không thể tải thông báo: ${snap.error}'));
          }
          final items = snap.data ?? const [];
          if (items.isEmpty) {
            return const Center(child: Text('Chưa có thông báo nào.'));
          }
          return ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (context, idx) {
              final n = items[idx];
              return Card(
                child: ListTile(
                  title: Text(n.tieuDe),
                  subtitle: Text('${n.noiDung}\n${n.thoiGianGui}'),
                  isThreeLine: true,
                ),
              );
            },
          );
        },
      ),
    );
  }
}
