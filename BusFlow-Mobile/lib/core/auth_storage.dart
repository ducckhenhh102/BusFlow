import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class StoredUser {
  final String maNguoiDung;
  final String tenDangNhap;
  final String vaiTro;
  final String? chucVu;
  final String hoTen;

  const StoredUser({
    required this.maNguoiDung,
    required this.tenDangNhap,
    required this.vaiTro,
    required this.hoTen,
    this.chucVu,
  });

  bool get isDriver =>
      vaiTro == 'TAI_XE_PHU_XE' ||
      chucVu == 'TAI_XE' ||
      chucVu == 'PHU_XE';
}

abstract class AuthStorage {
  Future<void> saveSession({
    required String accessToken,
    required StoredUser user,
  });
  Future<String?> getAccessToken();
  Future<StoredUser?> getUser();
  Future<void> clear();
}

class SecureAuthStorage implements AuthStorage {
  final FlutterSecureStorage _storage;

  SecureAuthStorage([FlutterSecureStorage? storage])
      : _storage = storage ?? const FlutterSecureStorage();

  static const _kToken = 'bf_access_token';
  static const _kUserId = 'bf_user_id';
  static const _kUsername = 'bf_username';
  static const _kRole = 'bf_role';
  static const _kPosition = 'bf_position';
  static const _kFullName = 'bf_full_name';

  @override
  Future<void> saveSession({
    required String accessToken,
    required StoredUser user,
  }) async {
    await _storage.write(key: _kToken, value: accessToken);
    await _storage.write(key: _kUserId, value: user.maNguoiDung);
    await _storage.write(key: _kUsername, value: user.tenDangNhap);
    await _storage.write(key: _kRole, value: user.vaiTro);
    if (user.chucVu != null) {
      await _storage.write(key: _kPosition, value: user.chucVu);
    } else {
      await _storage.delete(key: _kPosition);
    }
    await _storage.write(key: _kFullName, value: user.hoTen);
  }

  @override
  Future<String?> getAccessToken() => _storage.read(key: _kToken);

  @override
  Future<StoredUser?> getUser() async {
    final id = await _storage.read(key: _kUserId);
    final username = await _storage.read(key: _kUsername);
    final role = await _storage.read(key: _kRole);
    final name = await _storage.read(key: _kFullName);
    if (id == null || username == null || role == null || name == null) {
      return null;
    }
    final position = await _storage.read(key: _kPosition);
    return StoredUser(
      maNguoiDung: id,
      tenDangNhap: username,
      vaiTro: role,
      chucVu: position,
      hoTen: name,
    );
  }

  @override
  Future<void> clear() async {
    await _storage.deleteAll();
  }
}
