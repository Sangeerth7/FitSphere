import 'package:shared_preferences/shared_preferences.dart';

class AuthSession {
  const AuthSession({
    required this.access,
    required this.refresh,
    required this.role,
    required this.username,
    this.userId,
    this.memberId,
    this.trainerId,
  });

  final String access;
  final String refresh;
  final String role;
  final String username;
  final int? userId;
  final int? memberId;
  final int? trainerId;
}

class AuthStorage {
  static const _kAccess = 'access';
  static const _kRefresh = 'refresh';
  static const _kRole = 'role';
  static const _kUsername = 'username';
  static const _kUserId = 'userId';
  static const _kMemberId = 'memberId';
  static const _kTrainerId = 'trainerId';

  static Future<void> saveLoginResponse(Map<String, dynamic> data) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kAccess, (data['access'] ?? '').toString());
    await prefs.setString(_kRefresh, (data['refresh'] ?? '').toString());
    await prefs.setString(_kRole, (data['role'] ?? 'member').toString());
    await prefs.setString(_kUsername, (data['username'] ?? 'User').toString());
    if (data['user_id'] != null) {
      await prefs.setInt(_kUserId, (data['user_id'] as num).toInt());
    }
    if (data['member_id'] != null) {
      await prefs.setInt(_kMemberId, (data['member_id'] as num).toInt());
    } else {
      await prefs.remove(_kMemberId);
    }
    if (data['trainer_id'] != null) {
      await prefs.setInt(_kTrainerId, (data['trainer_id'] as num).toInt());
    } else {
      await prefs.remove(_kTrainerId);
    }
  }

  static Future<void> saveAccess(String access, {String? refresh}) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kAccess, access);
    if (refresh != null && refresh.isNotEmpty) {
      await prefs.setString(_kRefresh, refresh);
    }
  }

  static Future<AuthSession?> loadSession() async {
    final prefs = await SharedPreferences.getInstance();
    final access = prefs.getString(_kAccess);
    if (access == null || access.isEmpty) return null;
    return AuthSession(
      access: access,
      refresh: prefs.getString(_kRefresh) ?? '',
      role: prefs.getString(_kRole) ?? 'member',
      username: prefs.getString(_kUsername) ?? 'User',
      userId: prefs.getInt(_kUserId),
      memberId: prefs.getInt(_kMemberId),
      trainerId: prefs.getInt(_kTrainerId),
    );
  }

  static Future<String?> getAccess() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_kAccess);
  }

  static Future<String?> getRefresh() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_kRefresh);
  }

  static Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    for (final key in [
      _kAccess,
      _kRefresh,
      _kRole,
      _kUsername,
      _kUserId,
      _kMemberId,
      _kTrainerId,
    ]) {
      await prefs.remove(key);
    }
  }
}
