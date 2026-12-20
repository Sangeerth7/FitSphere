import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class SessionsScreen extends StatefulWidget {
  const SessionsScreen({super.key, required this.role});

  final String role;

  @override
  State<SessionsScreen> createState() => _SessionsScreenState();
}

class _SessionsScreenState extends State<SessionsScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  bool _loading = true;
  String _typeFilter = 'all';
  String? _error;
  String? _message;

  List<Map<String, dynamic>> _sessions = [];
  List<Map<String, dynamic>> _bookings = [];
  List<Map<String, dynamic>> _trainers = [];

  bool get _canManage => widget.role == 'admin' || widget.role == 'trainer';

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 2, vsync: this);
    _loadData();
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_sessions.isEmpty && _bookings.isEmpty) _loading = true;
    });
    try {
      final futures = <Future<List<Map<String, dynamic>>>>[
        ApiClient.instance.fetchAll('sessions/'),
        ApiClient.instance.fetchAll('bookings/'),
        if (widget.role == 'admin') ApiClient.instance.fetchAll('trainers/'),
      ];
      final results = await Future.wait(futures);
      if (!mounted) return;
      setState(() {
        _sessions = results[0];
        _bookings = results[1];
        if (widget.role == 'admin' && results.length > 2) {
          _trainers = results[2];
        }
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Sessions could not be loaded.');
        _loading = false;
      });
    }
  }

  String _hhmm(String? raw) {
    if (raw == null || raw.isEmpty) return '—';
    return raw.length >= 5 ? raw.substring(0, 5) : raw;
  }

  Future<void> _bookSession(Map<String, dynamic> session) async {
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      await ApiClient.instance.dio.post('sessions/${session['id']}/book/');
      if (!mounted) return;
      setState(() => _message = 'Booked "${session['title']}"!');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not book session.'));
    }
  }

  Future<void> _cancelSessionBooking(Map<String, dynamic> session) async {
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      await ApiClient.instance.dio.post(
        'sessions/${session['id']}/cancel-booking/',
      );
      if (!mounted) return;
      setState(() => _message = 'Cancelled booking for "${session['title']}".');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not cancel booking.'));
    }
  }

  Future<void> _joinWaitlist(Map<String, dynamic> session) async {
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.post('sessions/${session['id']}/join-waitlist/');
      final data = Map<String, dynamic>.from(res.data as Map);
      if (!mounted) return;
      setState(() {
        _message = data['status'] == 'booked'
            ? 'Spot opened! Booked "${session['title']}".'
            : 'Added to waitlist for "${session['title']}".';
      });
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not join waitlist.'));
    }
  }

  Future<void> _leaveWaitlist(Map<String, dynamic> session) async {
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      await ApiClient.instance.dio.post('sessions/${session['id']}/leave-waitlist/');
      if (!mounted) return;
      setState(() => _message = 'Left waitlist for "${session['title']}".');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not leave waitlist.'));
    }
  }

  Future<void> _cancelByBookingId(Map<String, dynamic> booking) async {
    try {
      await ApiClient.instance.dio.post('bookings/${booking['id']}/cancel/');
      if (!mounted) return;
      setState(() => _message = 'Booking cancelled.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not cancel booking.'));
    }
  }

  Future<void> _markBookingStatus(Map<String, dynamic> booking, String next) async {
    try {
      await ApiClient.instance.dio.post(
        'bookings/${booking['id']}/mark-status/',
        data: {'status': next},
      );
      if (!mounted) return;
      setState(() => _message = 'Marked booking as ${titleCase(next)}.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not update booking status.'));
    }
  }

  Future<void> _cancelWholeSession(Map<String, dynamic> session) async {
    try {
      await ApiClient.instance.dio.patch(
        'sessions/${session['id']}/',
        data: {'status': 'cancelled'},
      );
      if (!mounted) return;
      setState(() => _message = 'Cancelled session "${session['title']}".');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not cancel session.'));
    }
  }

  Future<void> _openCreateSessionSheet() async {
    final titleCtrl = TextEditingController();
    final dateCtrl = TextEditingController(
      text: DateTime.now()
          .add(const Duration(days: 1))
          .toIso8601String()
          .split('T')
          .first,
    );
    final startCtrl = TextEditingController(text: '07:00');
    final endCtrl = TextEditingController(text: '08:00');
    final capCtrl = TextEditingController(text: '12');
    final locCtrl = TextEditingController(text: 'Main Gym Floor');
    final descCtrl = TextEditingController();

    var sessionType = 'group_class';
    var category = 'hiit';
    int? trainerId = _trainers.isNotEmpty ? _trainers.first['id'] as int? : null;
    var saving = false;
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
            return SizedBox(
              height: MediaQuery.of(ctx).size.height * 0.85,
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  20,
                  18,
                  20,
                  MediaQuery.of(ctx).viewInsets.bottom + 20,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        const Expanded(
                          child: Text(
                            'Schedule Class / PT Session',
                            style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                          ),
                        ),
                        IconButton(
                          onPressed: () => Navigator.pop(ctx),
                          icon: const Icon(Icons.close),
                        ),
                      ],
                    ),
                    Expanded(
                      child: ListView(
                        children: [
                          TextField(
                            controller: titleCtrl,
                            decoration: const InputDecoration(
                              labelText: 'Session Title *',
                              hintText: 'e.g. Morning HIIT or 1-on-1 Strength Coaching',
                            ),
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            children: [
                              ('group_class', 'Group Class'),
                              ('personal_training', '1-on-1 PT'),
                            ].map((opt) {
                              return ChoiceChip(
                                label: Text(opt.$2),
                                selected: sessionType == opt.$1,
                                onSelected: (_) => setSheetState(() {
                                  sessionType = opt.$1;
                                  if (sessionType == 'personal_training') {
                                    capCtrl.text = '1';
                                    category = 'pt';
                                  } else if (capCtrl.text == '1') {
                                    capCtrl.text = '12';
                                  }
                                }),
                                selectedColor: AppColors.primaryLight,
                                showCheckmark: false,
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: ['hiit', 'strength', 'yoga', 'cardio', 'mobility', 'pt']
                                .map((c) {
                              return ChoiceChip(
                                label: Text(titleCase(c)),
                                selected: category == c,
                                onSelected: (_) => setSheetState(() => category = c),
                                selectedColor: AppColors.primaryLight,
                                showCheckmark: false,
                              );
                            }).toList(),
                          ),
                          if (widget.role == 'admin' && _trainers.isNotEmpty) ...[
                            const SizedBox(height: 10),
                            DropdownButtonFormField<int?>(
                              initialValue: trainerId,
                              decoration: const InputDecoration(labelText: 'Coach / Trainer'),
                              items: _trainers
                                  .map(
                                    (t) => DropdownMenuItem<int?>(
                                      value: t['id'] as int,
                                      child: Text((t['username'] ?? '').toString()),
                                    ),
                                  )
                                  .toList(),
                              onChanged: (v) => setSheetState(() => trainerId = v),
                            ),
                          ],
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: dateCtrl,
                                  decoration: const InputDecoration(
                                    labelText: 'Date (YYYY-MM-DD)',
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: TextField(
                                  controller: capCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(labelText: 'Capacity'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: startCtrl,
                                  decoration: const InputDecoration(labelText: 'Start (HH:MM)'),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: TextField(
                                  controller: endCtrl,
                                  decoration: const InputDecoration(labelText: 'End (HH:MM)'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: locCtrl,
                            decoration: const InputDecoration(labelText: 'Location / Studio'),
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: descCtrl,
                            maxLines: 2,
                            decoration: const InputDecoration(labelText: 'Description'),
                          ),
                        ],
                      ),
                    ),
                    if (modalError != null) ...[
                      const SizedBox(height: 8),
                      StatusBanner(message: modalError!, isError: true),
                    ],
                    const SizedBox(height: 10),
                    ElevatedButton(
                      onPressed: saving
                          ? null
                          : () async {
                              if (titleCtrl.text.trim().isEmpty) {
                                setSheetState(() => modalError = 'Title is required.');
                                return;
                              }
                              setSheetState(() {
                                saving = true;
                                modalError = null;
                              });
                              try {
                                final payload = <String, dynamic>{
                                  'title': titleCtrl.text.trim(),
                                  'session_type': sessionType,
                                  'category': category,
                                  'date': dateCtrl.text.trim(),
                                  'start_time': startCtrl.text.trim(),
                                  'end_time': endCtrl.text.trim(),
                                  'capacity': int.tryParse(capCtrl.text.trim()) ?? 12,
                                  'location': locCtrl.text.trim(),
                                  'description': descCtrl.text.trim(),
                                };
                                if (widget.role == 'admin' && trainerId != null) {
                                  payload['trainer'] = trainerId;
                                }
                                await ApiClient.instance.dio.post('sessions/', data: payload);
                                if (!ctx.mounted) return;
                                Navigator.pop(ctx);
                                if (!mounted) return;
                                setState(() => _message = 'Session scheduled!');
                                await _loadData();
                              } catch (e) {
                                setSheetState(() {
                                  saving = false;
                                  modalError = errorText(e, 'Could not create session.');
                                });
                              }
                            },
                      child: saving
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Text('Publish Session'),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );

    titleCtrl.dispose();
    dateCtrl.dispose();
    startCtrl.dispose();
    endCtrl.dispose();
    capCtrl.dispose();
    locCtrl.dispose();
    descCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final visibleSessions = _typeFilter == 'all'
        ? _sessions
        : _sessions.where((s) => s['session_type'] == _typeFilter).toList();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Classes & PT Booking'),
        bottom: TabBar(
          controller: _tabs,
          labelColor: AppColors.primaryDark,
          indicatorColor: AppColors.primary,
          tabs: [
            Tab(text: 'Schedule (${visibleSessions.length})'),
            Tab(text: 'Bookings (${_bookings.length})'),
          ],
        ),
      ),
      floatingActionButton: _canManage
          ? FloatingActionButton.extended(
              onPressed: _openCreateSessionSheet,
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add),
              label: const Text('Schedule'),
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
              controller: _tabs,
              children: [
                RefreshIndicator(
                  onRefresh: _loadData,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      Wrap(
                        spacing: 8,
                        children: [
                          ('all', 'All'),
                          ('group_class', 'Group Classes'),
                          ('personal_training', '1-on-1 PT'),
                        ].map((opt) {
                          return ChoiceChip(
                            label: Text(opt.$2),
                            selected: _typeFilter == opt.$1,
                            onSelected: (_) => setState(() => _typeFilter = opt.$1),
                            selectedColor: AppColors.primaryLight,
                            showCheckmark: false,
                          );
                        }).toList(),
                      ),
                      const SizedBox(height: 12),
                      if (_loading)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 48),
                          child: Center(child: CircularProgressIndicator()),
                        )
                      else if (visibleSessions.isEmpty)
                        const EmptyCard(
                          icon: Icons.event_available_outlined,
                          title: 'No Sessions Scheduled',
                          description:
                              'Group fitness classes and trainer 1-on-1 slots appear here.',
                        )
                      else
                        ...visibleSessions.map((s) {
                          final seatsLeft = (s['seats_left'] as num?)?.toInt() ?? 0;
                          final capacity = (s['capacity'] as num?)?.toInt() ?? 1;
                          final booked = s['my_booking_id'] != null;
                          final isScheduled = s['status'] == 'scheduled';
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: Card(
                              child: Padding(
                                padding: const EdgeInsets.all(15),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        AppBadge(
                                          label: s['session_type'] == 'personal_training'
                                              ? '1-on-1 PT'
                                              : 'Group Class',
                                          tone: s['session_type'] == 'personal_training'
                                              ? BadgeTone.violet
                                              : BadgeTone.sky,
                                        ),
                                        const SizedBox(width: 6),
                                        AppBadge(
                                          label: titleCase(s['status']?.toString()),
                                          tone: s['status'] == 'scheduled'
                                              ? BadgeTone.green
                                              : BadgeTone.rose,
                                        ),
                                        const Spacer(),
                                        Text(
                                          '$seatsLeft / $capacity left${((s['waitlist_count'] ?? 0) > 0) ? ' · ${s['waitlist_count']} wait' : ''}',
                                          style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w800,
                                            color: seatsLeft == 0
                                                ? AppColors.rose
                                                : AppColors.primaryDark,
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 8),
                                    Text(
                                      (s['title'] ?? 'Session').toString(),
                                      style: const TextStyle(
                                        fontSize: 16.5,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      '${formatDate(s['date']?.toString())} · ${_hhmm(s['start_time']?.toString())} – ${_hhmm(s['end_time']?.toString())} · ${s['location'] ?? 'Gym Floor'}',
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        color: AppColors.textSub,
                                      ),
                                    ),
                                    if ((s['trainer_name'] ?? '').toString().isNotEmpty)
                                      Padding(
                                        padding: const EdgeInsets.only(top: 3),
                                        child: Text(
                                          'Coach: ${s['trainer_name']}',
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w600,
                                            color: AppColors.primaryDark,
                                          ),
                                        ),
                                      ),
                                    if ((s['description'] ?? '').toString().isNotEmpty)
                                      Padding(
                                        padding: const EdgeInsets.only(top: 6),
                                        child: Text(
                                          s['description'].toString(),
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            color: AppColors.textMuted,
                                          ),
                                        ),
                                      ),
                                    const SizedBox(height: 12),
                                    if (widget.role == 'member' && isScheduled)
                                      s['my_booking_status'] == 'waitlisted'
                                          ? OutlinedButton.icon(
                                              onPressed: () => _leaveWaitlist(s),
                                              icon: const Icon(Icons.hourglass_bottom, size: 17),
                                              label: Text('Waitlist #${s['my_waitlist_position'] ?? 1} · Leave'),
                                            )
                                          : booked
                                              ? OutlinedButton.icon(
                                                  onPressed: () => _cancelSessionBooking(s),
                                                  icon: const Icon(Icons.close, size: 17),
                                                  label: const Text('Cancel My Booking'),
                                                )
                                              : seatsLeft <= 0
                                                  ? OutlinedButton.icon(
                                                      onPressed: () => _joinWaitlist(s),
                                                      icon: const Icon(Icons.playlist_add, size: 17),
                                                      label: const Text('Join Waitlist'),
                                                    )
                                                  : ElevatedButton.icon(
                                                      onPressed: () => _bookSession(s),
                                                      icon: const Icon(Icons.event_available, size: 17),
                                                      label: const Text('Book Slot'),
                                                    ),
                                    if (_canManage && isScheduled)
                                      Align(
                                        alignment: Alignment.centerRight,
                                        child: TextButton(
                                          onPressed: () => _cancelWholeSession(s),
                                          child: const Text(
                                            'Cancel Session',
                                            style: TextStyle(color: AppColors.rose),
                                          ),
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
                RefreshIndicator(
                  onRefresh: _loadData,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_bookings.isEmpty)
                        const EmptyCard(
                          icon: Icons.bookmark_border,
                          title: 'No Bookings Yet',
                          description: 'Booked classes and PT slots appear here.',
                        )
                      else
                        ..._bookings.map((b) {
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: Card(
                              child: Padding(
                                padding: const EdgeInsets.all(14),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            (b['session_title'] ?? 'Session').toString(),
                                            style: const TextStyle(
                                              fontWeight: FontWeight.w800,
                                              fontSize: 15,
                                            ),
                                          ),
                                        ),
                                        AppBadge(
                                          label: titleCase(b['status']?.toString()),
                                          tone: b['status'] == 'attended' || b['status'] == 'booked'
                                              ? BadgeTone.green
                                              : BadgeTone.rose,
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      '${_canManage ? '${b['member_name']} · ' : ''}${formatDate(b['session_date']?.toString())} · ${_hhmm(b['session_start_time']?.toString())}',
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        color: AppColors.textMuted,
                                      ),
                                    ),
                                    if (b['status'] == 'booked') ...[
                                      const SizedBox(height: 8),
                                      Wrap(
                                        spacing: 8,
                                        children: [
                                          if (_canManage)
                                            ElevatedButton(
                                              onPressed: () =>
                                                  _markBookingStatus(b, 'attended'),
                                              style: ElevatedButton.styleFrom(
                                                padding: const EdgeInsets.symmetric(
                                                  horizontal: 12,
                                                  vertical: 6,
                                                ),
                                                minimumSize: Size.zero,
                                              ),
                                              child: const Text('Mark Attended'),
                                            ),
                                          TextButton(
                                            onPressed: () => _cancelByBookingId(b),
                                            child: const Text(
                                              'Cancel',
                                              style: TextStyle(color: AppColors.rose),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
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
