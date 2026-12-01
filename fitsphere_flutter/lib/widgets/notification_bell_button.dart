import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../services/api_client.dart';
import '../screens/shared/notifications_screen.dart';

class NotificationBellButton extends StatefulWidget {
  const NotificationBellButton({
    super.key,
    this.isAdmin = false,
    this.initialUnreadCount = 0,
    this.autoFetch = true,
  });

  final bool isAdmin;
  final int initialUnreadCount;
  final bool autoFetch;

  @override
  State<NotificationBellButton> createState() => _NotificationBellButtonState();
}

class _NotificationBellButtonState extends State<NotificationBellButton> {
  late int _unreadCount;

  @override
  void initState() {
    super.initState();
    _unreadCount = widget.initialUnreadCount;
    if (widget.autoFetch) _fetchCount();
  }

  Future<void> _fetchCount() async {
    try {
      final res = await ApiClient.instance.dio.get('notifications/unread-count/');
      if (!mounted) return;
      final data = res.data as Map?;
      final count = data?['unread_count'];
      if (count is int) {
        setState(() => _unreadCount = count);
      }
    } catch (_) {
      // Keep bell usable even if background count poll fails
    }
  }

  Future<void> _openInbox() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => NotificationsScreen(isAdmin: widget.isAdmin),
      ),
    );
    if (mounted) _fetchCount();
  }

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: 'Notifications',
      onPressed: _openInbox,
      icon: Badge(
        isLabelVisible: _unreadCount > 0,
        backgroundColor: AppColors.rose,
        textColor: Colors.white,
        label: Text(
          _unreadCount > 9 ? '9+' : '$_unreadCount',
          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800),
        ),
        child: const Icon(Icons.notifications_outlined),
      ),
    );
  }
}
