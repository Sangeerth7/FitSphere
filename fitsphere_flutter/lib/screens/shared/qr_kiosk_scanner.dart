import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class QrKioskScannerScreen extends StatefulWidget {
  const QrKioskScannerScreen({super.key});

  @override
  State<QrKioskScannerScreen> createState() => _QrKioskScannerScreenState();
}

class _QrKioskScannerScreenState extends State<QrKioskScannerScreen> {
  final MobileScannerController _scannerController = MobileScannerController(
    detectionSpeed: DetectionSpeed.normal,
    returnImage: false,
  );

  bool _processing = false;
  bool _pausedAfterScan = false;
  bool _torchOn = false;
  Timer? _resumeTimer;

  _ScanOutcome? _latestOutcome;
  final List<_ScanOutcome> _recentScans = [];

  @override
  void dispose() {
    _resumeTimer?.cancel();
    _scannerController.dispose();
    super.dispose();
  }

  Future<void> _submitQrCode(String rawCode) async {
    final cleaned = rawCode.trim();
    if (cleaned.isEmpty || _processing || _pausedAfterScan) return;

    setState(() {
      _processing = true;
      _pausedAfterScan = true;
    });

    try {
      final res = await ApiClient.instance.dio.post(
        'attendance/qr-scan/',
        data: {'qr_code': cleaned},
      );
      if (!mounted) return;
      final data = Map<String, dynamic>.from(res.data as Map);
      final action = (data['action'] ?? 'check_in').toString();
      final outcome = _ScanOutcome(
        action: action,
        title: action == 'check_out'
            ? 'CHECKED OUT'
            : action == 'cooldown'
                ? 'ALREADY IN'
                : 'CHECKED IN',
        memberName: (data['member_name'] ?? 'Member').toString(),
        planLabel: data['plan_name'] != null
            ? '${data['plan_name']} (${titleCase(data['plan_tier']?.toString())})'
            : null,
        message: (data['message'] ?? 'Attendance updated').toString(),
        isError: false,
        timestamp: DateTime.now(),
      );
      setState(() {
        _processing = false;
        _latestOutcome = outcome;
        _recentScans.insert(0, outcome);
        if (_recentScans.length > 12) _recentScans.removeLast();
      });
    } catch (e) {
      if (!mounted) return;
      final outcome = _ScanOutcome(
        action: 'denied',
        title: 'SCAN DENIED',
        memberName: 'Check-In Blocked',
        message: errorText(e, 'Unrecognized or ineligible QR code.'),
        isError: true,
        timestamp: DateTime.now(),
      );
      setState(() {
        _processing = false;
        _latestOutcome = outcome;
        _recentScans.insert(0, outcome);
        if (_recentScans.length > 12) _recentScans.removeLast();
      });
    } finally {
      _resumeTimer?.cancel();
      _resumeTimer = Timer(const Duration(seconds: 3), () {
        if (mounted) {
          setState(() => _pausedAfterScan = false);
        }
      });
    }
  }

  Future<void> _openManualCodeDialog() async {
    final ctrl = TextEditingController();
    final entered = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Enter or Scan QR Code'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: const InputDecoration(
            labelText: 'Member QR Code / UUID',
            hintText: 'FITSPHERE-MEMBER:...',
          ),
          onSubmitted: (v) => Navigator.pop(ctx, v),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text),
            child: const Text('Scan Now'),
          ),
        ],
      ),
    );
    ctrl.dispose();
    if (entered != null && entered.trim().isNotEmpty) {
      _resumeTimer?.cancel();
      if (mounted) setState(() => _pausedAfterScan = false);
      await _submitQrCode(entered);
    }
  }

  BadgeTone _toneForOutcome(_ScanOutcome o) {
    if (o.isError) return BadgeTone.rose;
    if (o.action == 'check_out') return BadgeTone.sky;
    if (o.action == 'cooldown') return BadgeTone.amber;
    return BadgeTone.green;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Gym QR Check-In Kiosk'),
        actions: [
          IconButton(
            tooltip: 'Toggle Flashlight',
            icon: Icon(_torchOn ? Icons.flash_on : Icons.flash_off),
            onPressed: () async {
              await _scannerController.toggleTorch();
              if (mounted) setState(() => _torchOn = !_torchOn);
            },
          ),
          IconButton(
            tooltip: 'Switch Camera',
            icon: const Icon(Icons.cameraswitch_outlined),
            onPressed: () => _scannerController.switchCamera(),
          ),
          IconButton(
            tooltip: 'Manual / USB Input',
            icon: const Icon(Icons.keyboard_outlined),
            onPressed: _openManualCodeDialog,
          ),
        ],
      ),
      body: Column(
        children: [
          SizedBox(
            height: 270,
            child: Stack(
              fit: StackFit.expand,
              children: [
                MobileScanner(
                  controller: _scannerController,
                  onDetect: (capture) {
                    if (_processing || _pausedAfterScan) return;
                    for (final barcode in capture.barcodes) {
                      final raw = barcode.rawValue;
                      if (raw != null && raw.trim().isNotEmpty) {
                        _submitQrCode(raw);
                        break;
                      }
                    }
                  },
                  errorBuilder: (context, error, _) {
                    return Container(
                      color: const Color(0xFF131C16),
                      padding: const EdgeInsets.all(20),
                      alignment: Alignment.center,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.videocam_off_outlined,
                            color: Colors.white70,
                            size: 40,
                          ),
                          const SizedBox(height: 10),
                          const Text(
                            'Camera preview unavailable on this device or browser.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 8),
                          ElevatedButton.icon(
                            onPressed: _openManualCodeDialog,
                            icon: const Icon(Icons.keyboard_outlined),
                            label: const Text('Use Manual / USB Scanner Input'),
                          ),
                        ],
                      ),
                    );
                  },
                ),
                IgnorePointer(
                  child: Center(
                    child: Container(
                      width: 190,
                      height: 190,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: _pausedAfterScan
                              ? AppColors.amber
                              : AppColors.primary,
                          width: 3,
                        ),
                      ),
                    ),
                  ),
                ),
                Positioned(
                  bottom: 10,
                  left: 16,
                  right: 16,
                  child: Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.68),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        _processing
                            ? 'Verifying member pass...'
                            : _pausedAfterScan
                                ? 'Ready for next member in 3s...'
                                : 'Point member QR pass here to Check In or Check Out',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (_latestOutcome != null) ...[
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              AppBadge(
                                label: _latestOutcome!.title,
                                tone: _toneForOutcome(_latestOutcome!),
                              ),
                              const Spacer(),
                              if (_pausedAfterScan)
                                TextButton(
                                  onPressed: () {
                                    _resumeTimer?.cancel();
                                    setState(() => _pausedAfterScan = false);
                                  },
                                  child: const Text('Scan Next Now'),
                                ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            _latestOutcome!.memberName,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: AppColors.text,
                            ),
                          ),
                          if (_latestOutcome!.planLabel != null)
                            Padding(
                              padding: const EdgeInsets.only(top: 2),
                              child: Text(
                                _latestOutcome!.planLabel!,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                            ),
                          const SizedBox(height: 6),
                          Text(
                            _latestOutcome!.message,
                            style: const TextStyle(
                              fontSize: 13.5,
                              color: AppColors.textSub,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                ],
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Session Scan Feed',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppColors.text,
                      ),
                    ),
                    TextButton.icon(
                      onPressed: _openManualCodeDialog,
                      icon: const Icon(Icons.keyboard_outlined, size: 17),
                      label: const Text('Manual Code'),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                if (_recentScans.isEmpty)
                  const EmptyCard(
                    icon: Icons.qr_code_scanner,
                    title: 'Scanner Ready',
                    description:
                        'First scan checks a member into the gym; scanning the same QR code when leaving records check-out.',
                  )
                else
                  ..._recentScans.map((item) {
                    final hh = item.timestamp.hour.toString().padLeft(2, '0');
                    final mm = item.timestamp.minute.toString().padLeft(2, '0');
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Card(
                        child: ListTile(
                          leading: AppBadge(
                            label: item.title,
                            tone: _toneForOutcome(item),
                          ),
                          title: Text(
                            item.memberName,
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 14,
                            ),
                          ),
                          subtitle: Text(
                            item.message,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12),
                          ),
                          trailing: Text(
                            '$hh:$mm',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ),
                      ),
                    );
                  }),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ScanOutcome {
  const _ScanOutcome({
    required this.action,
    required this.title,
    required this.memberName,
    this.planLabel,
    required this.message,
    required this.isError,
    required this.timestamp,
  });

  final String action;
  final String title;
  final String memberName;
  final String? planLabel;
  final String message;
  final bool isError;
  final DateTime timestamp;
}
