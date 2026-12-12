import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../auth/auth_provider.dart';
import 'driver_repository.dart';

class AssignedTripsScreen extends ConsumerStatefulWidget {
  const AssignedTripsScreen({super.key});

  @override
  ConsumerState<AssignedTripsScreen> createState() => _AssignedTripsScreenState();
}

class _AssignedTripsScreenState extends ConsumerState<AssignedTripsScreen> {
  late Future<List<AssignedTripDto>> _future;

  @override
  void initState() {
    super.initState();
    _future = ref.read(driverRepositoryProvider).fetchMyTrips();
  }

  void _reload() {
    setState(() {
      _future = ref.read(driverRepositoryProvider).fetchMyTrips();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Chuyến được phân công'),
        actions: [
          IconButton(icon: const Icon(Icons.refresh), onPressed: _reload),
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () => ref.read(authProvider.notifier).logout(),
          ),
        ],
      ),
      body: FutureBuilder<List<AssignedTripDto>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Text('Không thể tải danh sách chuyến: ${snapshot.error}'),
            );
          }
          final trips = snapshot.data ?? const [];
          if (trips.isEmpty) {
            return const Center(child: Text('Chưa có chuyến nào được phân công.'));
          }
          return ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: trips.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (context, idx) {
              final t = trips[idx];
              return Card(
                child: ListTile(
                  title: Text('${t.maTuyenCode} — ${t.benDi} → ${t.benDen}'),
                  subtitle: Text('Xe: ${t.bienSo} • Khởi hành: ${t.gioKhoiHanh} • ${t.trangThai}'),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      IconButton(
                        tooltip: 'Danh sách khách',
                        icon: const Icon(Icons.people),
                        onPressed: () => context.push('/driver/trips/${t.maChuyen}/manifest'),
                      ),
                      IconButton(
                        tooltip: 'Quét QR',
                        icon: const Icon(Icons.qr_code_scanner),
                        onPressed: () => context.push('/driver/trips/${t.maChuyen}/scan'),
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
