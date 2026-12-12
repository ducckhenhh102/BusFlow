import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'driver_repository.dart';

class QrScannerScreen extends ConsumerStatefulWidget {
  final String maChuyen;
  final bool enableCamera;
  final DateTime Function()? clock;

  const QrScannerScreen({
    super.key,
    required this.maChuyen,
    this.enableCamera = true,
    this.clock,
  });

  @override
  ConsumerState<QrScannerScreen> createState() => _QrScannerScreenState();
}

class _QrScannerScreenState extends ConsumerState<QrScannerScreen> {
  final _manualCtrl = TextEditingController();
  QrScanResult? _lastResult;
  String? _connectivityError;
  bool _isPaused = false;
  bool _isSubmitting = false;
  String? _lastScannedCode;
  DateTime? _lastScannedAt;

  static const _debounceDuration = Duration(milliseconds: 1500);

  @override
  void dispose() {
    _manualCtrl.dispose();
    super.dispose();
  }

  Future<void> handleCode(String rawCode) async {
    final code = rawCode.trim();
    if (code.isEmpty || _isPaused || _isSubmitting) return;

    final now = (widget.clock ?? DateTime.now)();
    if (_lastScannedCode == code &&
        _lastScannedAt != null &&
        now.difference(_lastScannedAt!) < _debounceDuration) {
      return;
    }
    _lastScannedCode = code;
    _lastScannedAt = now;

    setState(() {
      _isSubmitting = true;
      _connectivityError = null;
    });

    try {
      final result = await ref
          .read(driverRepositoryProvider)
          .scanQr(widget.maChuyen, code);
      if (!mounted) return;
      setState(() {
        _lastResult = result;
        _connectivityError = null;
      });
    } on DioException catch (err) {
      if (!mounted) return;
      final isAuthOrNetwork = err.response?.statusCode == 401 ||
          err.type == DioExceptionType.connectionTimeout ||
          err.type == DioExceptionType.receiveTimeout ||
          err.type == DioExceptionType.sendTimeout ||
          err.type == DioExceptionType.connectionError ||
          err.response == null;
      setState(() {
        _isPaused = true;
        _lastResult = null;
        _connectivityError = isAuthOrNetwork
            ? 'Mất kết nối mạng / Phiên hết hạn — vui lòng đăng nhập lại'
            : 'Không thể xác thực vé trực tuyến (${err.response?.statusCode ?? 'lỗi'}). Vui lòng thử lại.';
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isPaused = true;
        _lastResult = null;
        _connectivityError =
            'Mất kết nối mạng / Phiên hết hạn — vui lòng đăng nhập lại';
      });
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  void _resumeScanner() {
    setState(() {
      _isPaused = false;
      _connectivityError = null;
      _lastScannedCode = null;
      _lastScannedAt = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Soát vé QR (Trực tuyến)')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (widget.enableCamera)
              SizedBox(
                height: 240,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: _isPaused
                      ? Container(
                          color: Colors.black87,
                          alignment: Alignment.center,
                          child: const Text(
                            'Camera đã tạm dừng',
                            style: TextStyle(color: Colors.white),
                          ),
                        )
                      : MobileScanner(
                          onDetect: (capture) {
                            for (final barcode in capture.barcodes) {
                              final value = barcode.rawValue;
                              if (value != null && value.isNotEmpty) {
                                handleCode(value);
                                break;
                              }
                            }
                          },
                        ),
                ),
              ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    key: const Key('qr_manual_input'),
                    controller: _manualCtrl,
                    enabled: !_isPaused && !_isSubmitting,
                    decoration: const InputDecoration(
                      labelText: 'Nhập hoặc dán mã QR',
                      border: OutlineInputBorder(),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                ElevatedButton(
                  key: const Key('qr_submit_button'),
                  onPressed: (_isPaused || _isSubmitting)
                      ? null
                      : () async {
                          final code = _manualCtrl.text;
                          _manualCtrl.clear();
                          await handleCode(code);
                        },
                  child: const Text('Kiểm tra'),
                ),
              ],
            ),
            const SizedBox(height: 16),
            if (_connectivityError != null)
              Card(
                key: const Key('qr_network_error_card'),
                color: Colors.orange.shade50,
                shape: RoundedRectangleBorder(
                  side: const BorderSide(color: Colors.deepOrange, width: 1.5),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Cảnh báo soát vé trực tuyến',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: Colors.deepOrange,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(_connectivityError!),
                      const SizedBox(height: 10),
                      ElevatedButton(
                        key: const Key('qr_resume_button'),
                        onPressed: _resumeScanner,
                        child: const Text('Đã hiểu — Tiếp tục quét'),
                      ),
                    ],
                  ),
                ),
              ),
            if (_lastResult != null) _buildResultCard(_lastResult!),
          ],
        ),
      ),
    );
  }

  Widget _buildResultCard(QrScanResult res) {
    final isValid = res.ketQua == 'HOP_LE';
    final isDuplicate = res.ketQua == 'DA_SU_DUNG';
    final bgColor = isValid ? Colors.green.shade50 : Colors.red.shade50;
    final borderColor = isValid ? Colors.green : Colors.red;

    String title;
    if (isValid) {
      title = 'Vé hợp lệ — Mời hành khách lên xe';
    } else if (isDuplicate) {
      title = 'Vé đã được sử dụng';
    } else {
      title = 'Vé không hợp lệ (${res.ketQua})';
    }

    return Card(
      key: Key(isValid ? 'qr_valid_card' : 'qr_invalid_card'),
      color: bgColor,
      shape: RoundedRectangleBorder(
        side: BorderSide(color: borderColor, width: 2),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: isValid ? Colors.green.shade800 : Colors.red.shade800,
              ),
            ),
            const SizedBox(height: 6),
            if (res.hoTen != null) Text('Hành khách: ${res.hoTen}'),
            if (res.soGhe != null) Text('Số ghế: ${res.soGhe}'),
            if (res.diemDon != null && res.diemTra != null)
              Text('Chặng: ${res.diemDon} → ${res.diemTra}'),
            if (isDuplicate && res.daQuetLuc != null)
              Text('Đã quét trước đó lúc: ${res.daQuetLuc}'),
            if (!isValid && res.lyDo != null) Text('Lý do: ${res.lyDo}'),
          ],
        ),
      ),
    );
  }
}
