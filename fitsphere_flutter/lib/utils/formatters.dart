import 'package:dio/dio.dart';
import 'package:intl/intl.dart';

String errorText(Object err, [String fallback = 'Something went wrong.']) {
  if (err is DioException) {
    final data = err.response?.data;
    if (data is Map) {
      if (data['detail'] != null) return data['detail'].toString();
      if (data['error'] != null) return data['error'].toString();
      final parts = <String>[];
      data.forEach((key, val) {
        if (val is List && val.isNotEmpty) {
          parts.add(val.join(' '));
        } else if (val != null) {
          parts.add(val.toString());
        }
      });
      if (parts.isNotEmpty) return parts.join(' ');
    }
    if (data is String && data.trim().isNotEmpty && !data.contains('<html')) {
      return data.trim();
    }
    if (err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.connectionError) {
      return 'Unable to reach FitSphere server. Check Wi-Fi and backend status.';
    }
  }
  return fallback;
}

String titleCase(String? raw) {
  if (raw == null || raw.trim().isEmpty) return '';
  return raw
      .replaceAll('_', ' ')
      .split(RegExp(r'\s+'))
      .where((w) => w.isNotEmpty)
      .map((w) => w[0].toUpperCase() + w.substring(1).toLowerCase())
      .join(' ');
}

String formatDate(String? raw) {
  if (raw == null || raw.trim().isEmpty) return '—';
  final parsed = DateTime.tryParse(raw.trim());
  if (parsed == null) return raw;
  return DateFormat('dd MMM yyyy').format(parsed);
}

String formatCurrency(dynamic val) {
  final num parsed = num.tryParse((val ?? 0).toString()) ?? 0;
  return NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: parsed % 1 == 0 ? 0 : 2,
  ).format(parsed);
}

double asDouble(dynamic val, [double fallback = 0]) {
  if (val == null) return fallback;
  if (val is num) return val.toDouble();
  return double.tryParse(val.toString()) ?? fallback;
}
