import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../core/theme.dart';
import '../services/api_client.dart';
import '../utils/formatters.dart';
import 'common.dart';

class MemberQrPassCard extends StatefulWidget {
  const MemberQrPassCard({
    super.key,
    required this.member,
    this.membershipStatus,
    this.planName,
    this.onMemberUpdated,
  });

  final Map<String, dynamic> member;
  final String? membershipStatus;
  final String? planName;
  final void Function(Map<String, dynamic> updated)? onMemberUpdated;

  @override
  State<MemberQrPassCard> createState() => _MemberQrPassCardState();
}

class _MemberQrPassCardState extends State<MemberQrPassCard> {
  bool _regenerating = false;
  late Map<String, dynamic> _member;
  String? _statusMsg;

  @override
  void initState() {
    super.initState();
    _member = Map<String, dynamic>.from(widget.member);
  }

  @override
  void didUpdateWidget(covariant MemberQrPassCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.member['qr_token'] != _member['qr_token'] ||
        widget.member['id'] != _member['id']) {
      _member = Map<String, dynamic>.from(widget.member);
    }
  }

  String get _qrPayload {
    final p = _member['qr_payload']?.toString();
    if (p != null && p.isNotEmpty) return p;
    final token = _member['qr_token']?.toString() ?? '';
    return token.isNotEmpty ? 'FITSPHERE-MEMBER:$token' : '';
  }

  Future<void> _regenerateQr() async {
    final id = _member['id'];
    if (id == null) return;
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Regenerate QR Pass?'),
        content: const Text(
          'This immediately invalidates any screenshot or old copy of your gym QR pass and generates a new code.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Regenerate'),
          ),
        ],
      ),
    );
    if (confirm != true) return;

    setState(() {
      _regenerating = true;
      _statusMsg = null;
    });
    try {
      final res = await ApiClient.instance.dio.post('members/$id/regenerate-qr/');
      if (!mounted) return;
      final updated = Map<String, dynamic>.from(res.data as Map);
      setState(() {
        _member = updated;
        _regenerating = false;
        _statusMsg = 'Generated a fresh unique QR pass.';
      });
      widget.onMemberUpdated?.call(updated);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _regenerating = false;
        _statusMsg = errorText(e, 'Could not regenerate QR pass.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final payload = _qrPayload;
    final tokenShort = (_member['qr_token'] ?? '').toString();
    final previewToken = tokenShort.length >= 8
        ? '${tokenShort.substring(0, 8).toUpperCase()}...'
        : tokenShort;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(9),
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(
                    Icons.qr_code_2,
                    color: AppColors.primaryDark,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'My Digital Gym QR Pass',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppColors.text,
                        ),
                      ),
                      Text(
                        widget.planName ??
                            (_member['username'] ?? 'FitSphere Member').toString(),
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
                if (widget.membershipStatus != null)
                  AppBadge(
                    label: titleCase(widget.membershipStatus),
                    tone: AppBadge.toneForStatus(widget.membershipStatus),
                  ),
              ],
            ),
            const SizedBox(height: 16),
            if (payload.isEmpty)
              const StatusBanner(
                message: 'QR pass is not available yet. Pull to refresh.',
                isError: true,
              )
            else
              Center(
                child: Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.border, width: 1.5),
                  ),
                  child: QrImageView(
                    data: payload,
                    version: QrVersions.auto,
                    size: 196,
                    backgroundColor: Colors.white,
                    eyeStyle: const QrEyeStyle(
                      eyeShape: QrEyeShape.square,
                      color: Color(0xFF1A251E),
                    ),
                    dataModuleStyle: const QrDataModuleStyle(
                      dataModuleShape: QrDataModuleShape.square,
                      color: Color(0xFF1A251E),
                    ),
                  ),
                ),
              ),
            const SizedBox(height: 12),
            Text(
              'Scan this pass at the gym entrance scanner when arriving and again when leaving.',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 12.5,
                color: AppColors.textSub,
              ),
            ),
            if (previewToken.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                'Pass ID: $previewToken',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textMuted,
                  letterSpacing: 0.6,
                ),
              ),
            ],
            if (_statusMsg != null) ...[
              const SizedBox(height: 10),
              StatusBanner(message: _statusMsg!),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: payload.isEmpty
                        ? null
                        : () async {
                            await Clipboard.setData(ClipboardData(text: payload));
                            if (!mounted) return;
                            setState(() {
                              _statusMsg = 'QR code string copied.';
                            });
                          },
                    icon: const Icon(Icons.copy_outlined, size: 17),
                    label: const Text('Copy Code'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _regenerating ? null : _regenerateQr,
                    icon: _regenerating
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.refresh, size: 17),
                    label: const Text('Rotate QR'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
