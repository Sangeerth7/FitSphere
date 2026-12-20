import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';
import '../shared/coach_chat_screen.dart';
import 'trainer_diets.dart';
import 'trainer_workouts.dart';

class TrainerMembersScreen extends StatefulWidget {
  const TrainerMembersScreen({super.key});

  @override
  State<TrainerMembersScreen> createState() => _TrainerMembersScreenState();
}

class _TrainerMembersScreenState extends State<TrainerMembersScreen> {
  bool _loading = true;
  String? _error;
  String _search = '';
  List<Map<String, dynamic>> _members = [];
  List<Map<String, dynamic>> _workouts = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_members.isEmpty) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('members/'),
        ApiClient.instance.fetchAll('workouts/'),
      ]);
      if (!mounted) return;
      setState(() {
        _members = results[0];
        _workouts = results[1];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Assigned members could not be loaded.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final coachedMemberIds = _workouts
        .map((w) => w['member'])
        .whereType<int>()
        .toSet();

    final query = _search.trim().toLowerCase();
    final filtered = _members.where((m) {
      if (query.isEmpty) return true;
      final hay = [
        m['username'],
        m['goal'],
        m['email'],
        m['phone'],
        m['fitness_level'],
      ].map((v) => (v ?? '').toString().toLowerCase()).join(' ');
      return hay.contains(query);
    }).toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'ROSTER',
            title: 'Assigned Members',
            subtitle: 'Members assigned to your coaching roster',
            trailing: AppBadge(
              label: '${_members.length} Total',
              tone: BadgeTone.green,
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            decoration: const InputDecoration(
              hintText: 'Search by name, goal, level, or contact...',
              prefixIcon: Icon(Icons.search),
            ),
            onChanged: (v) => setState(() => _search = v),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _error!, isError: true),
          ],
          const SizedBox(height: 14),
          if (_loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (filtered.isEmpty)
            EmptyCard(
              icon: Icons.group_off_outlined,
              title: _members.isEmpty ? 'No Assigned Members' : 'No Matches Found',
              description: _members.isEmpty
                  ? 'Ask the gym admin to assign members to your trainer profile.'
                  : 'Try another search keyword.',
            )
          else
            ...filtered.map((m) {
              final hasWorkout = coachedMemberIds.contains(m['id']);
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            CircleAvatar(
                              radius: 22,
                              backgroundColor: AppColors.primaryLight,
                              child: Text(
                                (m['username'] ?? 'M')
                                    .toString()
                                    .substring(0, 1)
                                    .toUpperCase(),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    (m['username'] ?? 'Member').toString(),
                                    style: const TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.text,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    [
                                      if ((m['email'] ?? '').toString().isNotEmpty)
                                        m['email'].toString(),
                                      if ((m['phone'] ?? '').toString().isNotEmpty)
                                        m['phone'].toString(),
                                    ].join(' · '),
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            AppBadge(
                              label: hasWorkout ? 'Has Plan' : 'Needs Plan',
                              tone: hasWorkout ? BadgeTone.green : BadgeTone.amber,
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            if ((m['goal'] ?? '').toString().isNotEmpty)
                              AppBadge(
                                label: titleCase(m['goal'].toString()),
                                tone: BadgeTone.sky,
                              ),
                            if ((m['fitness_level'] ?? '').toString().isNotEmpty)
                              AppBadge(
                                label: titleCase(m['fitness_level'].toString()),
                                tone: BadgeTone.violet,
                              ),
                            if (m['age'] != null)
                              AppBadge(label: '${m['age']} yrs', tone: BadgeTone.slate),
                            if (m['weight'] != null)
                              AppBadge(label: '${m['weight']} kg', tone: BadgeTone.slate),
                            if (m['height'] != null)
                              AppBadge(label: '${m['height']} cm', tone: BadgeTone.slate),
                          ],
                        ),
                        if ((m['injuries'] ?? '').toString().isNotEmpty ||
                            (m['medical_conditions'] ?? '').toString().isNotEmpty) ...[
                          const SizedBox(height: 8),
                          Text(
                            'Health alert: ${[
                              if ((m['injuries'] ?? '').toString().isNotEmpty) m['injuries'],
                              if ((m['medical_conditions'] ?? '').toString().isNotEmpty) m['medical_conditions'],
                            ].join(' · ')}',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.coralDark,
                            ),
                          ),
                        ],
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: () => Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) => Scaffold(
                                      appBar: AppBar(
                                        title: Text('${m['username']} · Workouts'),
                                      ),
                                      body: TrainerWorkoutsScreen(
                                        initialMemberId: m['id'] as int?,
                                      ),
                                    ),
                                  ),
                                ),
                                icon: const Icon(Icons.fitness_center, size: 17),
                                label: const Text('Workouts'),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: () => Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) => Scaffold(
                                      appBar: AppBar(
                                        title: Text('${m['username']} · Diets'),
                                      ),
                                      body: TrainerDietsScreen(
                                        initialMemberId: m['id'] as int?,
                                      ),
                                    ),
                                  ),
                                ),
                                icon: const Icon(Icons.restaurant_menu, size: 17),
                                label: const Text('Diet Plans'),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        SizedBox(
                          width: double.infinity,
                          child: TextButton.icon(
                            onPressed: () => Navigator.of(context).push(
                              MaterialPageRoute(
                                builder: (_) => CoachChatScreen(
                                  isTrainer: true,
                                  initialMemberId: m['id'] as int?,
                                  initialMemberName: m['username']?.toString(),
                                ),
                              ),
                            ),
                            icon: const Icon(Icons.forum_outlined, size: 17),
                            label: const Text('Message Member'),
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
    );
  }
}
