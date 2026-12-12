import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api_client.dart';
import '../../core/auth_storage.dart';

final authStorageProvider = Provider<AuthStorage>((ref) => SecureAuthStorage());

final apiClientProvider = Provider<BusFlowApiClient>((ref) {
  return BusFlowApiClient(storage: ref.watch(authStorageProvider));
});

class AuthState {
  final StoredUser? user;
  final bool loading;
  final String? error;

  const AuthState({this.user, this.loading = false, this.error});

  bool get isAuthenticated => user != null;
}

class AuthNotifier extends StateNotifier<AuthState> {
  final BusFlowApiClient _api;
  final AuthStorage _storage;

  AuthNotifier(this._api, this._storage) : super(const AuthState(loading: true)) {
    _restore();
  }

  Future<void> _restore() async {
    final token = await _storage.getAccessToken();
    final user = await _storage.getUser();
    if (token != null && user != null) {
      state = AuthState(user: user, loading: false);
    } else {
      state = const AuthState(loading: false);
    }
  }

  Future<bool> login(String tenDangNhap, String matKhau) async {
    state = const AuthState(loading: true);
    try {
      final res = await _api.dio.post(
        '/api/v1/auth/login',
        data: {'tenDangNhap': tenDangNhap, 'matKhau': matKhau},
      );
      final data = res.data as Map<String, dynamic>;
      final token = data['accessToken'] as String;
      final u = data['user'] as Map<String, dynamic>;
      final user = StoredUser(
        maNguoiDung: u['maNguoiDung'] as String,
        tenDangNhap: u['tenDangNhap'] as String,
        vaiTro: u['vaiTro'] as String,
        chucVu: u['chucVu'] as String?,
        hoTen: u['hoTen'] as String? ?? tenDangNhap,
      );
      await _storage.saveSession(accessToken: token, user: user);
      state = AuthState(user: user, loading: false);
      return true;
    } catch (_) {
      state = const AuthState(
        loading: false,
        error: 'Đăng nhập thất bại. Vui lòng kiểm tra tài khoản và kết nối mạng.',
      );
      return false;
    }
  }

  Future<void> logout() async {
    await _storage.clear();
    state = const AuthState(loading: false);
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier(
    ref.watch(apiClientProvider),
    ref.watch(authStorageProvider),
  );
});
