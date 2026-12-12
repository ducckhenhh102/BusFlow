import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'driver_repository.dart';

class ManifestScreen extends ConsumerStatefulWidget {
  final String maChuyen;
  const ManifestScreen({super.key, required this.maChuyen});

  @override
  ConsumerState<ManifestScreen> createState() => _ManifestScreenState();
}

class _ManifestScreenState extends ConsumerState<ManifestScreen> {
  late Future<List<ManifestItemDto>> _future;
  bool _busy = false;
  String? _statusMsg;

  @override
  void initState() {
    super.initState();
    _future = ref.read(driverRepositoryProvider).fetchManifest(widget.maChuyen);
  }

  void _reload() {
    setState(() {
      _future = ref.read(driverRepositoryProvider).fetchManifest(widget.maChuyen);
    });
  }

  Future<void> _action(Future<void> Function() fn, String successMsg) async {
    setState(() {
      _busy = true;
      _statusMsg = null;
    });
    try {
      await fn();
      setState(() => _statusMsg = successMsg);
      _reload();
    } catch (e) {
      setState(() => _statusMsg = 'Lỗi cập nhật trạng thái: $e');
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.read(driverRepositoryProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Danh sách hành khách'),
        actions: [
          IconButton(
            icon: const Icon(Icons.qr_code_scanner),
            onPressed: () => context.push('/driver/trips/${widget.maChuyen}/scan'),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Expanded(
                  child: ElevatedButton(
                    onPressed: _busy
                        ? null
                        : () => _action(
                              () => repo.departTrip(widget.maChuyen),
                              'Đã xác nhận khởi hành chuyến.',
                            ),
                    child: const Text('Khởi hành'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () => _action(
                              () => repo.completeTrip(widget.maChuyen),
                              'Đã hoàn thành chuyến.',
                            ),
                    child: const Text('Hoàn thành chuyến'),
                  ),
                ),
              ],
            ),
          ),
          if (_statusMsg != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              child: Text(_statusMsg!, style: const TextStyle(fontWeight: FontWeight.w500)),
            ),
          Expanded(
            child: FutureBuilder<List<ManifestItemDto>>(
              future: _future,
              builder: (context, snap) {
                if (snap.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (snap.hasError) {
                  return Center(child: Text('Lỗi tải danh sách: ${snap.error}'));
                }
                final items = snap.data ?? const [];
                if (items.isEmpty) {
                  return const Center(child: Text('Chưa có hành khách nào trên chuyến này.'));
                }
                final grouped = <String, List<ManifestItemDto>>{};
                for (final item in items) {
                  final stop = item.diemDon.isEmpty ? 'Điểm đón mặc định' : item.diemDon;
                  grouped.putIfAbsent(stop, () => []).add(item);
                }
                final stops = grouped.keys.toList();
                return ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: stops.length,
                  itemBuilder: (context, idx) {
                    final stop = stops[idx];
                    final passengers = grouped[stop]!;
                    return Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Điểm đón: $stop (${passengers.length})',
                              style: const TextStyle(fontWeight: FontWeight.bold),
                            ),
                            const Divider(),
                            ...passengers.map(
                              (p) => ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                title: Text('Ghế ${p.soGhe} — ${p.hoTen}'),
                                subtitle: Text('Trả tại: ${p.diemTra} • ${p.trangThai}'),
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
