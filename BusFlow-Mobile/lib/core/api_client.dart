import 'package:dio/dio.dart';
import 'auth_storage.dart';

class BusFlowApiClient {
  final Dio dio;
  final AuthStorage storage;

  BusFlowApiClient({
    required this.storage,
    String baseUrl = const String.fromEnvironment(
      'BUSFLOW_API_URL',
      defaultValue: 'http://10.0.2.2:4000',
    ),
    Dio? dioOverride,
  }) : dio = dioOverride ??
            Dio(
              BaseOptions(
                baseUrl: baseUrl,
                connectTimeout: const Duration(seconds: 8),
                receiveTimeout: const Duration(seconds: 10),
                headers: {'Content-Type': 'application/json'},
              ),
            ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await storage.getAccessToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          if (err.response?.statusCode == 401) {
            await storage.clear();
          }
          handler.next(err);
        },
      ),
    );
  }
}
