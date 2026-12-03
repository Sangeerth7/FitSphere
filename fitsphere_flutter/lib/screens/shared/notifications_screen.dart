import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({
    super.key,
    this.isAdmin = false,
    this.initialTab = 0,
  });

  final bool isAdmin;
  final int initialTab;

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  bool _loading = true;
  bool _runningSweep = false;
  String? _error;
  String? _message;
  List<Map<String, dynamic>> _notifications = [];
  List<Map<String, dynamic>> _announcements = [];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(
      length: 2,
      vsync: this,
      initialIndex: widget.initialTab.clamp(0, 1),
    );
    _loadData();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_notifications.isEmpty && _announcements.isEmpty) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('notifications/'),
        ApiClient.instance.fetchAll('announcements/'),
      ]);
      if (!mounted) return;
      setState(() {
        _notifications = results[0];
        _announcements = results[1];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Could not load notifications.');
        _loading = false;
      });
    }
  }

  Future<void> _markAllRead() async {
    try {
      await ApiClient.instance.dio.post('notifications/mark-all-read/');
      if (!mounted) return;
      setState(() {
        _message = 'All notifications marked as read.';
        _notifications = _notifications
            .map((n) => {...n, 'is_read': true})
            .toList();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not mark notifications read.'));
    }
  }

  Future<void> _markRead(Map<String, dynamic> item) async {
    if (item['is_read'] == true) return;
    try {
      await ApiClient.instance.dio.post('notifications/${item['id']}/mark-read/');
      if (!mounted) return;
      setState(() {
        _notifications = _notifications
            .map((n) => n['id'] == item['id'] ? {...n, 'is_read': true} : n)
            .toList();
      });
    } catch (_) {}
  }

  Future<void> _deleteNotification(Map<String, dynamic> item) async {
    try {
      await ApiClient.instance.dio.delete('notifications/${item['id']}/');
      if (!mounted) return;
      setState(() {
        _notifications =
            _notifications.where((n) => n['id'] != item['id']).toList();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not remove notification.'));
    }
  }

  Future<void> _runExpiryReminders() async {
    setState(() {
      _runningSweep = true;
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.post(
        'announcements/run-expiry-reminders/',
      );
      if (!mounted) return;
      final data = Map<String, dynamic>.from(res.data as Map);
      setState(() {
        _runningSweep = false;
        _message =
            'Synced ${data['expired_count'] ?? 0} expired plan(s) and sent ${data['reminders_sent'] ?? 0} reminder(s).';
      });
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _runningSweep = false;
        _error = errorText(e, 'Could not run expiry reminder sweep.');
      });
    }
  }

  Future<void> _openBroadcastSheet() async {
    final titleCtrl = TextEditingController();
    final msgCtrl = TextEditingController();
    var audience = 'all';
    var sending = false;
    String? modalError;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                20,
                20,
                20,
                MediaQuery.of(ctx).viewInsets.bottom + 24,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Post Gym Announcement',
                          style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                  TextField(
                    controller: titleCtrl,
                    decoration: const InputDecoration(labelText: 'Title *'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: msgCtrl,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Announcement Message *',
                    ),
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'Target Audience',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    children: [
                      ('all', 'Everyone'),
                      ('members', 'Members Only'),
                      ('trainers', 'Trainers Only'),
                    ].map((opt) {
                      return ChoiceChip(
                        label: Text(opt.$2),
                        selected: audience == opt.$1,
                        onSelected: (_) => setSheetState(() => audience = opt.$1),
                        selectedColor: AppColors.primaryLight,
                        showCheckmark: false,
                      );
                    }).toList(),
                  ),
                  if (modalError != null) ...[
                    const SizedBox(height: 10),
                    StatusBanner(message: modalError!, isError: true),
                  ],
                  const SizedBox(height: 14),
                  ElevatedButton.icon(
                    onPressed: sending
                        ? null
                        : () async {
                            if (titleCtrl.text.trim().isEmpty ||
                                msgCtrl.text.trim().isEmpty) {
                              setSheetState(() {
                                modalError = 'Title and message are required.';
                              });
                              return;
                            }
                            setSheetState(() {
                              sending = true;
                              modalError = null;
                            });
                            try {
                              await ApiClient.instance.dio.post(
                                'announcements/',
                                data: {
                                  'title': titleCtrl.text.trim(),
                                  'message': msgCtrl.text.trim(),
                                  'audience': audience,
                                },
                              );
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() {
                                _message = 'Announcement broadcasted!';
                              });
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                sending = false;
                                modalError = errorText(
                                  e,
                                  'Could not broadcast announcement.',
                                );
                              });
                            }
                          },
                    icon: const Icon(Icons.campaign_outlined),
                    label: Text(sending ? 'Sending...' : 'Broadcast Now'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    titleCtrl.dispose();
    msgCtrl.dispose();
  }

  Future<void> _deleteAnnouncement(Map<String, dynamic> ann) async {
    try {
      await ApiClient.instance.dio.delete('announcements/${ann['id']}/');
      if (!mounted) return;
      setState(() {
        _announcements =
            _announcements.where((a) => a['id'] != ann['id']).toList();
        _message = 'Announcement deleted.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete announcement.'));
    }
  }

  ({BadgeTone tone, IconData icon}) _categoryMeta(String? category) {
    switch (category) {
      case 'expiry_reminder':
        return (tone: BadgeTone.amber, icon: Icons.hourglass_bottom_outlined);
      case 'membership_expired':
        return (tone: BadgeTone.rose, icon: Icons.error_outline);
      case 'payment':
        return (tone: BadgeTone.green, icon: Icons.payments_outlined);
      case 'workout':
        return (tone: BadgeTone.sky, icon: Icons.fitness_center_outlined);
      case 'diet':
        return (tone: BadgeTone.violet, icon: Icons.restaurant_menu_outlined);
      case 'trainer':
        return (tone: BadgeTone.green, icon: Icons.badge_outlined);
      case 'announcement':
        return (tone: BadgeTone.amber, icon: Icons.campaign_outlined);
      default:
        return (tone: BadgeTone.slate, icon: Icons.notifications_outlined);
    }
  }

  @override
  Widget build(BuildContext context) {
    final unreadCount =
        _notifications.where((n) => n['is_read'] != true).length;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications & Updates'),
        bottom: TabBar(
          controller: _tabController,
          labelColor: AppColors.primaryDark,
          indicatorColor: AppColors.primary,
          tabs: [
            Tab(text: unreadCount > 0 ? 'Inbox ($unreadCount)' : 'Inbox'),
            const Tab(text: 'Announcements'),
          ],
        ),
        actions: [
          if (unreadCount > 0)
            TextButton(
              onPressed: _markAllRead,
              child: const Text('Mark All Read'),
            ),
        ],
      ),
      floatingActionButton: widget.isAdmin
          ? FloatingActionButton.extended(
              onPressed: _openBroadcastSheet,
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.campaign_outlined),
              label: const Text('Announce'),
            )
          : null,
      body: Column(
        children: [
          if (_message != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              child: StatusBanner(message: _message!),
            ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              child: StatusBanner(message: _error!, isError: true),
            ),
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                RefreshIndicator(
                  onRefresh: _loadData,
                  child: _loading
                      ? const Center(child: CircularProgressIndicator())
                      : _notifications.isEmpty
                          ? ListView(
                              padding: const EdgeInsets.all(18),
                              children: const [
                                EmptyCard(
                                  icon: Icons.notifications_none,
                                  title: 'You Are All Caught Up',
                                  description:
                                      'Expiry reminders, payment confirmations, coach assignments, and announcements appear here.',
                                ),
                              ],
                            )
                          : ListView.builder(
                              padding: const EdgeInsets.all(16),
                              itemCount: _notifications.length,
                              itemBuilder: (context, idx) {
                                final item = _notifications[idx];
                                final isUnread = item['is_read'] != true;
                                final meta =
                                    _categoryMeta(item['category']?.toString());
                                return Padding(
                                  padding: const EdgeInsets.only(bottom: 10),
                                  child: Card(
                                    color: isUnread
                                        ? AppColors.primaryLight.withValues(alpha: 0.55)
                                        : AppColors.surface,
                                    child: ListTile(
                                      onTap: () => _markRead(item),
                                      leading: CircleAvatar(
                                        backgroundColor: AppColors.surfaceAlt,
                                        child: Icon(
                                          meta.icon,
                                          size: 20,
                                          color: AppColors.primaryDark,
                                        ),
                                      ),
                                      title: Row(
                                        children: [
                                          Expanded(
                                            child: Text(
                                              (item['title'] ?? 'Notification')
                                                  .toString(),
                                              style: TextStyle(
                                                fontWeight: isUnread
                                                    ? FontWeight.w800
                                                    : FontWeight.w600,
                                                fontSize: 14.5,
                                              ),
                                            ),
                                          ),
                                          if (isUnread)
                                            Container(
                                              width: 8,
                                              height: 8,
                                              decoration: const BoxDecoration(
                                                color: AppColors.primary,
                                                shape: BoxShape.circle,
                                              ),
                                            ),
                                        ],
                                      ),
                                      subtitle: Padding(
                                        padding: const EdgeInsets.only(top: 4),
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              (item['message'] ?? '').toString(),
                                              style: const TextStyle(
                                                fontSize: 13,
                                                color: AppColors.textSub,
                                              ),
                                            ),
                                            const SizedBox(height: 6),
                                            Wrap(
                                              spacing: 8,
                                              crossAxisAlignment:
                                                  WrapCrossAlignment.center,
                                              children: [
                                                AppBadge(
                                                  label: titleCase(
                                                    item['category']?.toString(),
                                                  ),
                                                  tone: meta.tone,
                                                ),
                                                Text(
                                                  formatDate(
                                                    item['created_at']?.toString(),
                                                  ),
                                                  style: const TextStyle(
                                                    fontSize: 11.5,
                                                    color: AppColors.textMuted,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                      trailing: IconButton(
                                        icon: const Icon(
                                          Icons.close,
                                          size: 18,
                                          color: AppColors.textMuted,
                                        ),
                                        onPressed: () =>
                                            _deleteNotification(item),
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                ),
                RefreshIndicator(
                  onRefresh: _loadData,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (widget.isAdmin) ...[
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(14),
                            child: Row(
                              children: [
                                const Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'Membership Expiry Sweep',
                                        style: TextStyle(
                                          fontWeight: FontWeight.w800,
                                          fontSize: 14.5,
                                        ),
                                      ),
                                      SizedBox(height: 2),
                                      Text(
                                        'Expire past-due memberships & send 7-day / 1-day alerts.',
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: AppColors.textMuted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                OutlinedButton(
                                  onPressed: _runningSweep
                                      ? null
                                      : _runExpiryReminders,
                                  child: Text(
                                    _runningSweep ? 'Running...' : 'Run Now',
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),
                      ],
                      if (_loading)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 48),
                          child: Center(child: CircularProgressIndicator()),
                        )
                      else if (_announcements.isEmpty)
                        const EmptyCard(
                          icon: Icons.campaign_outlined,
                          title: 'No Announcements Yet',
                          description:
                              'Gym announcements posted by admins will appear here.',
                        )
                      else
                        ..._announcements.map((a) {
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: Card(
                              child: Padding(
                                padding: const EdgeInsets.all(15),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        AppBadge(
                                          label: titleCase(
                                            a['audience']?.toString() ?? 'all',
                                          ),
                                          tone: BadgeTone.amber,
                                        ),
                                        const SizedBox(width: 8),
                                        Text(
                                          formatDate(a['created_at']?.toString()),
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: AppColors.textMuted,
                                          ),
                                        ),
                                        const Spacer(),
                                        if (widget.isAdmin)
                                          IconButton(
                                            icon: const Icon(
                                              Icons.delete_outline,
                                              size: 18,
                                              color: AppColors.rose,
                                            ),
                                            onPressed: () =>
                                                _deleteAnnouncement(a),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      (a['title'] ?? 'Announcement').toString(),
                                      style: const TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      (a['message'] ?? '').toString(),
                                      style: const TextStyle(
                                        fontSize: 13.5,
                                        color: AppColors.textSub,
                                        height: 1.4,
                                      ),
                                    ),
                                  ],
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
          ),
        ],
      ),
    );
  }
}
