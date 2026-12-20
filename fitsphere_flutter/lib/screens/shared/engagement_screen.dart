import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class EngagementScreen extends StatefulWidget {
  const EngagementScreen({super.key, required this.role});

  final String role;

  @override
  State<EngagementScreen> createState() => _EngagementScreenState();
}

class _EngagementScreenState extends State<EngagementScreen> {
  bool _loading = true;
  String? _error;
  String? _message;
  String _tab = 'challenges';
  List<Map<String, dynamic>> _badges = [];
  List<Map<String, dynamic>> _challenges = [];
  List<Map<String, dynamic>> _trainers = [];
  List<Map<String, dynamic>> _reviews = [];

  bool get _isMember => widget.role == 'member';
  bool get _canCreateChallenge => widget.role == 'admin' || widget.role == 'trainer';

  @override
  void initState() {
    super.initState();
    _tab = _isMember ? 'badges' : 'challenges';
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_challenges.isEmpty && _trainers.isEmpty) _loading = true;
    });
    try {
      final res = await Future.wait([
        _isMember
            ? ApiClient.instance.dio.get('badges/my/')
            : Future.value(null),
        ApiClient.instance.fetchAll('challenges/'),
        ApiClient.instance.fetchAll('trainers/'),
        ApiClient.instance.fetchAll('trainer-reviews/'),
      ]);
      if (!mounted) return;
      final badgeData = res[0] != null ? ((res[0] as dynamic).data as Map<String, dynamic>?) : null;
      setState(() {
        _badges = ((badgeData?['results'] as List?) ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _challenges = res[1] as List<Map<String, dynamic>>;
        _trainers = res[2] as List<Map<String, dynamic>>;
        _reviews = res[3] as List<Map<String, dynamic>>;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Engagement data failed to load.');
        _loading = false;
      });
    }
  }

  Future<void> _joinChallenge(int id) async {
    try {
      await ApiClient.instance.dio.post('challenges/$id/join/');
      if (!mounted) return;
      setState(() => _message = 'Joined challenge!');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not join challenge.'));
    }
  }

  Future<void> _logProgress(int id) async {
    try {
      await ApiClient.instance.dio.post('challenges/$id/log-progress/', data: {'delta': 1});
      if (!mounted) return;
      setState(() => _message = 'Challenge progress +1 logged!');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not log progress.'));
    }
  }

  Future<void> _openCreateChallengeSheet() async {
    final titleCtrl = TextEditingController();
    final targetCtrl = TextEditingController(text: '12');
    final startCtrl = TextEditingController(text: DateTime.now().toIso8601String().split('T').first);
    final endCtrl = TextEditingController(
      text: DateTime.now().add(const Duration(days: 30)).toIso8601String().split('T').first,
    );
    final descCtrl = TextEditingController();
    var metric = 'attendance';
    var saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('New Gym Challenge', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 10),
              TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Title *')),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                children: ['attendance', 'workouts', 'custom'].map((m) {
                  return ChoiceChip(
                    label: Text(titleCase(m)),
                    selected: metric == m,
                    onSelected: (_) => setSheetState(() => metric = m),
                    selectedColor: AppColors.primaryLight,
                    showCheckmark: false,
                  );
                }).toList(),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: targetCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Target Value'),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(child: TextField(controller: startCtrl, decoration: const InputDecoration(labelText: 'Start YYYY-MM-DD'))),
                  const SizedBox(width: 8),
                  Expanded(child: TextField(controller: endCtrl, decoration: const InputDecoration(labelText: 'End YYYY-MM-DD'))),
                ],
              ),
              const SizedBox(height: 8),
              TextField(controller: descCtrl, decoration: const InputDecoration(labelText: 'Description')),
              const SizedBox(height: 14),
              ElevatedButton(
                onPressed: saving
                    ? null
                    : () async {
                        if (titleCtrl.text.trim().isEmpty) return;
                        setSheetState(() => saving = true);
                        try {
                          await ApiClient.instance.dio.post(
                            'challenges/',
                            data: {
                              'title': titleCtrl.text.trim(),
                              'metric': metric,
                              'target_value': int.tryParse(targetCtrl.text.trim()) ?? 12,
                              'start_date': startCtrl.text.trim(),
                              'end_date': endCtrl.text.trim(),
                              'description': descCtrl.text.trim(),
                            },
                          );
                          if (!ctx.mounted) return;
                          Navigator.pop(ctx);
                          if (!mounted) return;
                          setState(() => _message = 'Challenge published!');
                          await _loadData();
                        } catch (_) {
                          setSheetState(() => saving = false);
                        }
                      },
                child: Text(saving ? 'Publishing...' : 'Publish Challenge'),
              ),
            ],
          ),
        ),
      ),
    );
    titleCtrl.dispose();
    targetCtrl.dispose();
    startCtrl.dispose();
    endCtrl.dispose();
    descCtrl.dispose();
  }

  Future<void> _openReviewSheet() async {
    if (_trainers.isEmpty) return;
    int trainerId = _trainers.first['id'] as int;
    var rating = 5;
    var comm = 5;
    var punct = 5;
    var know = 5;
    final fbCtrl = TextEditingController();
    var saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Rate Trainer & Survey', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 10),
              DropdownButtonFormField<int>(
                initialValue: trainerId,
                decoration: const InputDecoration(labelText: 'Trainer'),
                items: _trainers
                    .map((t) => DropdownMenuItem<int>(
                          value: t['id'] as int,
                          child: Text((t['username'] ?? '').toString()),
                        ))
                    .toList(),
                onChanged: (v) => setSheetState(() => trainerId = v ?? trainerId),
              ),
              const SizedBox(height: 10),
              Text('Overall Rating: $rating ★', style: const TextStyle(fontWeight: FontWeight.w700)),
              Slider(
                value: rating.toDouble(),
                min: 1,
                max: 5,
                divisions: 4,
                onChanged: (v) => setSheetState(() => rating = v.round()),
              ),
              Text('Communication: $comm/5 · Punctuality: $punct/5 · Knowledge: $know/5', style: const TextStyle(fontSize: 12)),
              Row(
                children: [
                  Expanded(
                    child: Slider(value: comm.toDouble(), min: 1, max: 5, divisions: 4, onChanged: (v) => setSheetState(() => comm = v.round())),
                  ),
                  Expanded(
                    child: Slider(value: punct.toDouble(), min: 1, max: 5, divisions: 4, onChanged: (v) => setSheetState(() => punct = v.round())),
                  ),
                  Expanded(
                    child: Slider(value: know.toDouble(), min: 1, max: 5, divisions: 4, onChanged: (v) => setSheetState(() => know = v.round())),
                  ),
                ],
              ),
              TextField(controller: fbCtrl, decoration: const InputDecoration(labelText: 'Feedback')),
              const SizedBox(height: 14),
              ElevatedButton(
                onPressed: saving
                    ? null
                    : () async {
                        setSheetState(() => saving = true);
                        try {
                          await ApiClient.instance.dio.post(
                            'trainer-reviews/',
                            data: {
                              'trainer': trainerId,
                              'rating': rating,
                              'communication_score': comm,
                              'punctuality_score': punct,
                              'knowledge_score': know,
                              'feedback': fbCtrl.text.trim(),
                            },
                          );
                          if (!ctx.mounted) return;
                          Navigator.pop(ctx);
                          if (!mounted) return;
                          setState(() => _message = 'Trainer review submitted!');
                          await _loadData();
                        } catch (_) {
                          setSheetState(() => saving = false);
                        }
                      },
                child: Text(saving ? 'Saving...' : 'Submit Survey'),
              ),
            ],
          ),
        ),
      ),
    );
    fbCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Badges & Community'),
        actions: [
          if (_canCreateChallenge)
            TextButton.icon(
              onPressed: _openCreateChallengeSheet,
              icon: const Icon(Icons.add),
              label: const Text('Challenge'),
            )
          else if (_isMember)
            TextButton.icon(
              onPressed: _openReviewSheet,
              icon: const Icon(Icons.star_outline),
              label: const Text('Rate Coach'),
            ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            const SectionHeader(
              eyebrow: 'ENGAGEMENT',
              title: 'Challenges, Badges & Ratings',
              subtitle: 'Milestones, gym-wide competitions & coach feedback',
            ),
            if (_message != null) ...[
              const SizedBox(height: 10),
              StatusBanner(message: _message!),
            ],
            if (_error != null) ...[
              const SizedBox(height: 10),
              StatusBanner(message: _error!, isError: true),
            ],
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              children: [
                if (_isMember)
                  ChoiceChip(
                    label: Text('Badges (${_badges.where((b) => b['earned'] == true).length})'),
                    selected: _tab == 'badges',
                    onSelected: (_) => setState(() => _tab = 'badges'),
                    selectedColor: AppColors.primaryLight,
                    showCheckmark: false,
                  ),
                ChoiceChip(
                  label: Text('Challenges (${_challenges.length})'),
                  selected: _tab == 'challenges',
                  onSelected: (_) => setState(() => _tab = 'challenges'),
                  selectedColor: AppColors.primaryLight,
                  showCheckmark: false,
                ),
                ChoiceChip(
                  label: Text('Coach Ratings (${_reviews.length})'),
                  selected: _tab == 'reviews',
                  onSelected: (_) => setState(() => _tab = 'reviews'),
                  selectedColor: AppColors.coralLight,
                  showCheckmark: false,
                ),
              ],
            ),
            const SizedBox(height: 14),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_tab == 'badges' && _isMember) ...[
              ..._badges.map((b) {
                final earned = b['earned'] == true;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    color: earned ? AppColors.primaryLight : null,
                    child: ListTile(
                      leading: Icon(
                        Icons.emoji_events_outlined,
                        color: earned ? AppColors.primaryDark : AppColors.textMuted,
                      ),
                      title: Text((b['title'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: Text((b['description'] ?? '').toString()),
                      trailing: AppBadge(
                        label: earned ? 'Unlocked' : 'Locked',
                        tone: earned ? BadgeTone.green : BadgeTone.slate,
                      ),
                    ),
                  ),
                );
              }),
            ] else if (_tab == 'challenges') ...[
              if (_challenges.isEmpty)
                const EmptyCard(
                  icon: Icons.flag_outlined,
                  title: 'No Challenges Yet',
                  description: 'Gym challenges will appear here once published.',
                )
              else
                ..._challenges.map((c) {
                  final joined = c['joined'] == true;
                  final completed = c['completed'] == true;
                  final cid = c['id'] as int;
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
                                  child: Text((c['title'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                                ),
                                AppBadge(
                                  label: completed ? 'Completed' : '${c['target_value']} ${titleCase(c['metric']?.toString())}',
                                  tone: completed ? BadgeTone.green : BadgeTone.sky,
                                ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text('${formatDate(c['start_date']?.toString())} – ${formatDate(c['end_date']?.toString())} · ${c['participants_count']} joined', style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                            if (joined) ...[
                              const SizedBox(height: 8),
                              Text('Progress: ${c['my_progress']} / ${c['target_value']}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                            ],
                            if (_isMember) ...[
                              const SizedBox(height: 8),
                              if (!joined)
                                ElevatedButton(onPressed: () => _joinChallenge(cid), child: const Text('Join Challenge'))
                              else if (!completed)
                                OutlinedButton(onPressed: () => _logProgress(cid), child: const Text('+1 Log Progress')),
                            ],
                          ],
                        ),
                      ),
                    ),
                  );
                }),
            ] else ...[
              ..._trainers.map((t) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Card(
                    child: ListTile(
                      title: Text((t['username'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text((t['specialization'] ?? 'Coach').toString()),
                      trailing: AppBadge(
                        label: t['average_rating'] != null ? '${t['average_rating']} ★ (${t['rating_count']})' : 'New',
                        tone: BadgeTone.amber,
                      ),
                    ),
                  ),
                );
              }),
              const SizedBox(height: 8),
              ..._reviews.map((r) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    title: Text('${r['trainer_name']} · ${r['rating']}/5 ★', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('${r['member_name']}: ${r['feedback'] ?? ''}'),
                  ),
                ),
              )),
            ],
          ],
        ),
      ),
    );
  }
}
