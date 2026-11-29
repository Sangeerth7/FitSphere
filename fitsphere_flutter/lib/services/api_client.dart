import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../core/config.dart';
import 'auth_storage.dart';

class ApiClient {
  ApiClient._internal() {
    _dio = Dio(
      BaseOptions(
        baseUrl: apiBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
        headers: {'Content-Type': 'application/json'},
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await AuthStorage.getAccess();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final status = err.response?.statusCode;
          final requestOptions = err.requestOptions;
          final path = requestOptions.path;

          if (status != 401 ||
              requestOptions.extra['_retry'] == true ||
              path.contains('login/') ||
              path.contains('token/refresh/')) {
            if (status == 401 && path.contains('token/refresh/')) {
              await _handleSessionExpired();
            }
            return handler.next(err);
          }

          final refresh = await AuthStorage.getRefresh();
          if (refresh == null || refresh.isEmpty) {
            await _handleSessionExpired();
            return handler.next(err);
          }

          requestOptions.extra['_retry'] = true;
          try {
            final newAccess = await _refreshAccessToken(refresh);
            requestOptions.headers['Authorization'] = 'Bearer $newAccess';
            final retryResponse = await _dio.fetch(requestOptions);
            return handler.resolve(retryResponse);
          } catch (_) {
            await _handleSessionExpired();
            return handler.next(err);
          }
        },
      ),
    );
  }

  static final ApiClient instance = ApiClient._internal();

  late final Dio _dio;
  Future<String>? _refreshFuture;
  VoidCallback? onSessionExpired;

  Dio get dio => _dio;

  Future<String> _refreshAccessToken(String refresh) {
    _refreshFuture ??= _performRefresh(refresh).whenComplete(() {
      _refreshFuture = null;
    });
    return _refreshFuture!;
  }

  Future<String> _performRefresh(String refresh) async {
    final bare = Dio(
      BaseOptions(
        baseUrl: apiBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
        headers: {'Content-Type': 'application/json'},
      ),
    );
    final res = await bare.post('token/refresh/', data: {'refresh': refresh});
    final data = res.data as Map<String, dynamic>;
    final nextAccess = (data['access'] ?? '').toString();
    if (nextAccess.isEmpty) {
      throw Exception('Missing access token in refresh response');
    }
    await AuthStorage.saveAccess(
      nextAccess,
      refresh: data['refresh']?.toString(),
    );
    return nextAccess;
  }

  Future<void> _handleSessionExpired() async {
    await AuthStorage.clear();
    onSessionExpired?.call();
  }

  /// Fetch all pages for paginated DRF endpoints (`{count, next, results}`).
  Future<List<Map<String, dynamic>>> fetchAll(String endpoint) async {
    final items = <Map<String, dynamic>>[];
    String? nextUrl = endpoint;

    while (nextUrl != null && nextUrl.isNotEmpty) {
      final res = await _dio.get(nextUrl);
      final data = res.data;
      if (data is List) {
        for (final row in data) {
          if (row is Map) items.add(Map<String, dynamic>.from(row));
        }
        break;
      }
      if (data is Map) {
        final results = data['results'];
        if (results is List) {
          for (final row in results) {
            if (row is Map) items.add(Map<String, dynamic>.from(row));
          }
        }
        final rawNext = data['next']?.toString();
        if (rawNext != null && rawNext.isNotEmpty) {
          if (rawNext.startsWith(apiBaseUrl)) {
            nextUrl = rawNext.substring(apiBaseUrl.length);
          } else {
            final idx = rawNext.indexOf('/api/accounts/');
            nextUrl = idx >= 0
                ? rawNext.substring(idx + '/api/accounts/'.length)
                : rawNext;
          }
        } else {
          nextUrl = null;
        }
      } else {
        break;
      }
    }
    return items;
  }
}
