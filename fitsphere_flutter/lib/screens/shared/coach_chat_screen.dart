import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class CoachChatScreen extends StatefulWidget {
  const CoachChatScreen({
    super.key,
    required this.isTrainer,
    this.initialMemberId,
    this.initialMemberName,
  });

  final bool isTrainer;
  final int? initialMemberId;
  final String? initialMemberName;

  @override
  State<CoachChatScreen> createState() => _CoachChatScreenState();
}

class _CoachChatScreenState extends State<CoachChatScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _threads = [];
  Map<String, dynamic>? _activeThread;

  @override
  void initState() {
    super.initState();
    _loadThreads();
  }

  Future<void> _loadThreads() async {
    setState(() {
      _error = null;
      if (_threads.isEmpty) _loading = true;
    });
    try {
      final res = await ApiClient.instance.dio.get('coach-messages/threads/');
      if (!mounted) return;
      final list = ((res.data as List?) ?? const [])
          .whereType<Map>()
          .map((m) => Map<String, dynamic>.from(m))
          .toList();

      Map<String, dynamic>? picked;
      if (!widget.isTrainer && list.isNotEmpty) {
        picked = list.first;
      } else if (widget.initialMemberId != null) {
        for (final t in list) {
          if (t['member_id'] == widget.initialMemberId) {
            picked = t;
            break;
          }
        }
      }

      setState(() {
        _threads = list;
        _activeThread = picked;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Could not load coaching conversations.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_activeThread != null) {
      return _ChatThreadView(
        thread: _activeThread!,
        isTrainer: widget.isTrainer,
        onBack: widget.isTrainer && widget.initialMemberId == null
            ? () {
                setState(() => _activeThread = null);
                _loadThreads();
              }
            : null,
      );
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Coaching Chat')),
      body: RefreshIndicator(
        onRefresh: _loadThreads,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            SectionHeader(
              eyebrow: 'DIRECT COACHING',
              title: widget.isTrainer ? 'Client Conversations' : 'Chat With Coach',
              subtitle: widget.isTrainer
                  ? 'Message your assigned members and answer workout/diet questions'
                  : 'Ask your assigned trainer about form, workouts, or diet swaps',
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              StatusBanner(message: _error!, isError: true),
            ],
            const SizedBox(height: 16),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_threads.isEmpty)
              EmptyCard(
                icon: Icons.chat_bubble_outline,
                title: widget.isTrainer ? 'No Assigned Members' : 'No Coach Assigned Yet',
                description: widget.isTrainer
                    ? 'Once the gym admin assigns members to you, you can message them directly here.'
                    : 'Ask the gym admin to assign a trainer to unlock direct coaching chat.',
              )
            else
              ..._threads.map((t) {
                final unread = (t['unread_count'] as num?)?.toInt() ?? 0;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: ListTile(
                      onTap: () => setState(() => _activeThread = t),
                      leading: CircleAvatar(
                        backgroundColor: AppColors.primaryLight,
                        child: Text(
                          (t['member_name'] ?? 'M')
                              .toString()
                              .substring(0, 1)
                              .toUpperCase(),
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                          ),
                        ),
                      ),
                      title: Text(
                        (t['member_name'] ?? 'Member').toString(),
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                      subtitle: Text(
                        (t['last_message'] ?? 'Tap to start coaching conversation').toString(),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      trailing: unread > 0
                          ? AppBadge(label: '$unread new', tone: BadgeTone.green)
                          : const Icon(Icons.chevron_right),
                    ),
                  ),
                );
              }),
          ],
        ),
      ),
    );
  }
}

class _ChatThreadView extends StatefulWidget {
  const _ChatThreadView({
    required this.thread,
    required this.isTrainer,
    this.onBack,
  });

  final Map<String, dynamic> thread;
  final bool isTrainer;
  final VoidCallback? onBack;

  @override
  State<_ChatThreadView> createState() => _ChatThreadViewState();
}

class _ChatThreadViewState extends State<_ChatThreadView> {
  final _msgCtrl = TextEditingController();
  final _scrollCtrl = ScrollController();
  Timer? _pollTimer;

  bool _loading = true;
  bool _sending = false;
  String? _error;
  List<Map<String, dynamic>> _messages = [];

  @override
  void initState() {
    super.initState();
    _loadMessages();
    _pollTimer = Timer.periodic(
      const Duration(seconds: 6),
      (_) => _loadMessages(silent: true),
    );
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _msgCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadMessages({bool silent = false}) async {
    if (!silent && _messages.isEmpty) {
      setState(() => _loading = true);
    }
    try {
      final memberId = widget.thread['member_id'];
      final url = widget.isTrainer
          ? 'coach-messages/?member=$memberId'
          : 'coach-messages/';
      final rows = await ApiClient.instance.fetchAll(url);
      await ApiClient.instance.dio.post(
        'coach-messages/mark-thread-read/',
        data: widget.isTrainer ? {'member': memberId} : {},
      );
      if (!mounted) return;
      setState(() {
        _messages = rows;
        _loading = false;
        _error = null;
      });
    } catch (e) {
      if (!mounted || silent) return;
      setState(() {
        _error = errorText(e, 'Could not load messages.');
        _loading = false;
      });
    }
  }

  Future<void> _sendMessage() async {
    final text = _msgCtrl.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final payload = <String, dynamic>{'body': text};
      if (widget.isTrainer) {
        payload['member'] = widget.thread['member_id'];
      }
      await ApiClient.instance.dio.post('coach-messages/', data: payload);
      _msgCtrl.clear();
      await _loadMessages(silent: true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Message could not be sent.'));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final title = widget.isTrainer
        ? (widget.thread['member_name'] ?? 'Member').toString()
        : 'Coach ${widget.thread['trainer_name'] ?? ''}';

    return Scaffold(
      appBar: AppBar(
        leading: widget.onBack != null
            ? IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: widget.onBack,
              )
            : null,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title),
            if (!widget.isTrainer &&
                (widget.thread['trainer_specialization'] ?? '').toString().isNotEmpty)
              Text(
                widget.thread['trainer_specialization'].toString(),
                style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
              ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadMessages,
          ),
        ],
      ),
      body: Column(
        children: [
          if (_error != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: StatusBanner(message: _error!, isError: true),
            ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _messages.isEmpty
                    ? const Padding(
                        padding: EdgeInsets.all(20),
                        child: EmptyCard(
                          icon: Icons.forum_outlined,
                          title: 'Start the Conversation',
                          description:
                              'Ask a question about form, reps, rest, or diet timing.',
                        ),
                      )
                    : ListView.builder(
                        controller: _scrollCtrl,
                        padding: const EdgeInsets.all(16),
                        itemCount: _messages.length,
                        itemBuilder: (context, idx) {
                          final m = _messages[idx];
                          final senderRole = (m['sender_role'] ?? '').toString();
                          final isMine = widget.isTrainer
                              ? senderRole == 'trainer'
                              : senderRole == 'member';
                          return Align(
                            alignment: isMine
                                ? Alignment.centerRight
                                : Alignment.centerLeft,
                            child: Container(
                              margin: const EdgeInsets.only(bottom: 10),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 10,
                              ),
                              constraints: BoxConstraints(
                                maxWidth: MediaQuery.of(context).size.width * 0.76,
                              ),
                              decoration: BoxDecoration(
                                color: isMine
                                    ? AppColors.primary
                                    : AppColors.surface,
                                borderRadius: BorderRadius.circular(16),
                                border: isMine
                                    ? null
                                    : Border.all(color: AppColors.border),
                              ),
                              child: Column(
                                crossAxisAlignment: isMine
                                    ? CrossAxisAlignment.end
                                    : CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    (m['body'] ?? '').toString(),
                                    style: TextStyle(
                                      color: isMine ? Colors.white : AppColors.text,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '${m['sender_name'] ?? ''} · ${formatDate(m['created_at']?.toString())}',
                                    style: TextStyle(
                                      color: isMine
                                          ? Colors.white70
                                          : AppColors.textMuted,
                                      fontSize: 10.5,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
          ),
          SafeArea(
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
              decoration: const BoxDecoration(
                color: AppColors.surface,
                border: Border(top: BorderSide(color: AppColors.border)),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _msgCtrl,
                      minLines: 1,
                      maxLines: 4,
                      decoration: const InputDecoration(
                        hintText: 'Type a coaching message...',
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                      ),
                      onSubmitted: (_) => _sendMessage(),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    onPressed: _sending ? null : _sendMessage,
                    style: IconButton.styleFrom(backgroundColor: AppColors.primary),
                    icon: _sending
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.send, color: Colors.white),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
