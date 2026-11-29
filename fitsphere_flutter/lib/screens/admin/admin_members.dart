import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class AdminMembersScreen extends StatefulWidget {
  const AdminMembersScreen({super.key});

  @override
  State<AdminMembersScreen> createState() => _AdminMembersScreenState();
}

class _AdminMembersScreenState extends State<AdminMembersScreen> {
  static const List<({String label, String value})> _goals = [
    (label: 'Weight Loss', value: 'weight_loss'),
    (label: 'Muscle Gain', value: 'muscle_gain'),
    (label: 'Maintenance', value: 'maintenance'),
    (label: 'General Fitness', value: 'general_fitness'),
  ];

  static const List<({String label, String value})> _levels = [
    (label: 'Beginner', value: 'beginner'),
    (label: 'Intermediate', value: 'intermediate'),
    (label: 'Advanced', value: 'advanced'),
  ];

  static const List<({String label, String value})> _diets = [
    (label: 'Non-Veg', value: 'non_vegetarian'),
    (label: 'Vegetarian', value: 'vegetarian'),
    (label: 'Vegan', value: 'vegan'),
    (label: 'Eggetarian', value: 'eggetarian'),
  ];

  bool _loading = true;
  String? _error;
  String? _message;
  String _search = '';
  List<Map<String, dynamic>> _members = [];
  List<Map<String, dynamic>> _trainers = [];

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
        ApiClient.instance.fetchAll('trainers/'),
      ]);
      if (!mounted) return;
      setState(() {
        _members = results[0];
        _trainers = results[1];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Members could not be loaded.');
        _loading = false;
      });
    }
  }

  Future<void> _openAssignTrainerSheet(Map<String, dynamic> member) async {
    int? pickedTrainerId = member['assigned_trainer'] as int?;
    var saving = false;
    String? modalError;

    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return Padding(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Assign Trainer to ${member['username']}',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: AppColors.text,
                    ),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int?>(
                    initialValue: pickedTrainerId != null &&
                            _trainers.any((t) => t['id'] == pickedTrainerId)
                        ? pickedTrainerId
                        : null,
                    decoration: const InputDecoration(labelText: 'Select Trainer'),
                    items: [
                      const DropdownMenuItem<int?>(
                        value: null,
                        child: Text('Unassigned (No Trainer)'),
                      ),
                      ..._trainers.map((t) {
                        return DropdownMenuItem<int?>(
                          value: t['id'] as int,
                          child: Text(
                            '${t['username']} · ${t['specialization'] ?? 'Coach'}',
                          ),
                        );
                      }),
                    ],
                    onChanged: (val) => setSheetState(() => pickedTrainerId = val),
                  ),
                  if (modalError != null) ...[
                    const SizedBox(height: 10),
                    StatusBanner(message: modalError!, isError: true),
                  ],
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: saving
                        ? null
                        : () async {
                            setSheetState(() {
                              saving = true;
                              modalError = null;
                            });
                            try {
                              final res = await ApiClient.instance.dio.post(
                                'members/${member['id']}/assign-trainer/',
                                data: {'trainer_id': pickedTrainerId},
                              );
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              final updated = Map<String, dynamic>.from(res.data as Map);
                              setState(() {
                                _message = pickedTrainerId != null
                                    ? 'Assigned ${updated['assigned_trainer_name'] ?? 'trainer'} to "${updated['username']}".'
                                    : 'Unassigned trainer from "${updated['username']}".';
                              });
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(e, 'Could not assign trainer.');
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
                        : const Text('Save Trainer Assignment'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _openMemberSheet({Map<String, dynamic>? existing}) async {
    final userCtrl = TextEditingController(
      text: (existing?['username'] ?? '').toString(),
    );
    final passCtrl = TextEditingController();
    final emailCtrl = TextEditingController(
      text: (existing?['email'] ?? '').toString(),
    );
    final phoneCtrl = TextEditingController(
      text: (existing?['phone'] ?? '').toString(),
    );
    final ageCtrl = TextEditingController(
      text: existing?['age']?.toString() ?? '',
    );
    final heightCtrl = TextEditingController(
      text: existing?['height']?.toString() ?? '',
    );
    final weightCtrl = TextEditingController(
      text: existing?['weight']?.toString() ?? '',
    );
    var gender = (existing?['gender'] ?? 'male').toString().toLowerCase();
    var goal = (existing?['goal'] ?? 'general_fitness').toString();
    if (!_goals.any((g) => g.value == goal)) goal = 'general_fitness';
    var fitnessLevel = (existing?['fitness_level'] ?? 'beginner').toString();
    var dietPref = (existing?['diet_preference'] ?? 'non_vegetarian').toString();
    int? assignedTrainer = existing?['assigned_trainer'] as int?;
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
              height: MediaQuery.of(ctx).size.height * 0.88,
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
                        Expanded(
                          child: Text(
                            existing == null ? 'Add Gym Member' : 'Edit Member',
                            style: const TextStyle(
                              fontSize: 19,
                              fontWeight: FontWeight.w800,
                              color: AppColors.text,
                            ),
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
                          if (existing == null) ...[
                            TextField(
                              controller: userCtrl,
                              decoration: const InputDecoration(labelText: 'Username *'),
                            ),
                            const SizedBox(height: 10),
                            TextField(
                              controller: passCtrl,
                              obscureText: true,
                              decoration: const InputDecoration(
                                labelText: 'Password (min 6 chars) *',
                              ),
                            ),
                            const SizedBox(height: 10),
                          ],
                          TextField(
                            controller: emailCtrl,
                            keyboardType: TextInputType.emailAddress,
                            decoration: const InputDecoration(labelText: 'Email'),
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: phoneCtrl,
                                  keyboardType: TextInputType.phone,
                                  decoration: const InputDecoration(labelText: 'Phone'),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: TextField(
                                  controller: ageCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(labelText: 'Age'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: heightCtrl,
                                  keyboardType: const TextInputType.numberWithOptions(
                                    decimal: true,
                                  ),
                                  decoration: const InputDecoration(labelText: 'Height (cm)'),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: TextField(
                                  controller: weightCtrl,
                                  keyboardType: const TextInputType.numberWithOptions(
                                    decimal: true,
                                  ),
                                  decoration: const InputDecoration(labelText: 'Weight (kg)'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            children: ['male', 'female', 'other'].map((g) {
                              return ChoiceChip(
                                label: Text(titleCase(g)),
                                selected: gender == g,
                                onSelected: (_) => setSheetState(() => gender = g),
                                selectedColor: AppColors.primaryLight,
                                showCheckmark: false,
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 12),
                          DropdownButtonFormField<int?>(
                            initialValue: assignedTrainer != null &&
                                    _trainers.any((t) => t['id'] == assignedTrainer)
                                ? assignedTrainer
                                : null,
                            decoration: const InputDecoration(
                              labelText: 'Assigned Trainer',
                            ),
                            items: [
                              const DropdownMenuItem<int?>(
                                value: null,
                                child: Text('Unassigned'),
                              ),
                              ..._trainers.map((t) {
                                return DropdownMenuItem<int?>(
                                  value: t['id'] as int,
                                  child: Text((t['username'] ?? 'Trainer').toString()),
                                );
                              }),
                            ],
                            onChanged: (v) => setSheetState(() => assignedTrainer = v),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Goal',
                            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: _goals.map((g) {
                              return ChoiceChip(
                                label: Text(g.label),
                                selected: goal == g.value,
                                onSelected: (_) => setSheetState(() => goal = g.value),
                                selectedColor: AppColors.primaryLight,
                                showCheckmark: false,
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Fitness Level',
                            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 6,
                            children: _levels.map((l) {
                              return ChoiceChip(
                                label: Text(l.label),
                                selected: fitnessLevel == l.value,
                                onSelected: (_) =>
                                    setSheetState(() => fitnessLevel = l.value),
                                selectedColor: AppColors.primaryLight,
                                showCheckmark: false,
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Diet Preference',
                            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: _diets.map((d) {
                              return ChoiceChip(
                                label: Text(d.label),
                                selected: dietPref == d.value,
                                onSelected: (_) => setSheetState(() => dietPref = d.value),
                                selectedColor: AppColors.primaryLight,
                                showCheckmark: false,
                              );
                            }).toList(),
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
                              if (existing == null &&
                                  (userCtrl.text.trim().isEmpty ||
                                      passCtrl.text.length < 6)) {
                                setSheetState(() {
                                  modalError =
                                      'Username and password (min 6 chars) are required.';
                                });
                                return;
                              }
                              setSheetState(() {
                                saving = true;
                                modalError = null;
                              });
                              try {
                                final payload = <String, dynamic>{
                                  'email': emailCtrl.text.trim(),
                                  'phone': phoneCtrl.text.trim().isEmpty
                                      ? null
                                      : phoneCtrl.text.trim(),
                                  'age': int.tryParse(ageCtrl.text.trim()),
                                  'gender': gender,
                                  'height': double.tryParse(heightCtrl.text.trim()),
                                  'weight': double.tryParse(weightCtrl.text.trim()),
                                  'goal': goal,
                                  'fitness_level': fitnessLevel,
                                  'diet_preference': dietPref,
                                  'assigned_trainer': assignedTrainer,
                                };
                                if (existing == null) {
                                  payload['username'] = userCtrl.text.trim();
                                  payload['password'] = passCtrl.text;
                                  await ApiClient.instance.dio.post(
                                    'members/',
                                    data: payload,
                                  );
                                } else {
                                  await ApiClient.instance.dio.patch(
                                    'members/${existing['id']}/',
                                    data: payload,
                                  );
                                }
                                if (!ctx.mounted) return;
                                Navigator.pop(ctx);
                                if (!mounted) return;
                                setState(() {
                                  _message = existing == null
                                      ? 'Member created!'
                                      : 'Member updated!';
                                });
                                await _loadData();
                              } catch (e) {
                                setSheetState(() {
                                  saving = false;
                                  modalError = errorText(e, 'Could not save member.');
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
                          : Text(existing == null ? 'Create Member' : 'Save Changes'),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );

    userCtrl.dispose();
    passCtrl.dispose();
    emailCtrl.dispose();
    phoneCtrl.dispose();
    ageCtrl.dispose();
    heightCtrl.dispose();
    weightCtrl.dispose();
  }

  Future<void> _deactivateMember(Map<String, dynamic> m) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Deactivate member?'),
        content: Text(
          'Soft-delete "${m['username']}"? Past payment and attendance records remain protected.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: TextButton.styleFrom(foregroundColor: AppColors.rose),
            child: const Text('Deactivate'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    try {
      await ApiClient.instance.dio.delete('members/${m['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Deactivated "${m['username']}".');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not deactivate member.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = _search.trim().toLowerCase();
    final filtered = _members.where((m) {
      if (q.isEmpty) return true;
      final hay =
          '${m['username']} ${m['email']} ${m['phone']} ${m['goal']} ${m['assigned_trainer_name']}'
              .toLowerCase();
      return hay.contains(q);
    }).toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'ADMIN DIRECTORY',
            title: 'Gym Members',
            subtitle: 'Manage accounts, goals, and trainer assignments',
            trailing: ElevatedButton.icon(
              onPressed: () => _openMemberSheet(),
              icon: const Icon(Icons.person_add_outlined, size: 18),
              label: const Text('Add'),
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                minimumSize: Size.zero,
              ),
            ),
          ),
          if (_message != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _message!),
          ],
          if (_error != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _error!, isError: true),
          ],
          const SizedBox(height: 12),
          TextField(
            decoration: const InputDecoration(
              hintText: 'Search members or trainer...',
              prefixIcon: Icon(Icons.search),
            ),
            onChanged: (v) => setState(() => _search = v),
          ),
          const SizedBox(height: 14),
          if (_loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (filtered.isEmpty)
            const EmptyCard(
              icon: Icons.group_outlined,
              title: 'No Members Found',
              description: 'Tap Add above to register a gym member.',
            )
          else
            ...filtered.map((m) {
              final trainerName = m['assigned_trainer_name']?.toString();
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(15),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    (m['username'] ?? 'Member').toString(),
                                    style: const TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  if ((m['email'] ?? '').toString().isNotEmpty)
                                    Text(
                                      m['email'].toString(),
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        color: AppColors.textMuted,
                                      ),
                                    ),
                                ],
                              ),
                            ),
                            AppBadge(
                              label: trainerName != null && trainerName.isNotEmpty
                                  ? 'Coach: $trainerName'
                                  : 'Unassigned',
                              tone: trainerName != null && trainerName.isNotEmpty
                                  ? BadgeTone.green
                                  : BadgeTone.amber,
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            if ((m['goal'] ?? '').toString().isNotEmpty)
                              AppBadge(
                                label: titleCase(m['goal'].toString()),
                                tone: BadgeTone.sky,
                              ),
                            if (m['weight'] != null)
                              AppBadge(label: '${m['weight']} kg', tone: BadgeTone.slate),
                            if (m['height'] != null)
                              AppBadge(label: '${m['height']} cm', tone: BadgeTone.slate),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 6,
                          children: [
                            OutlinedButton.icon(
                              onPressed: () => _openAssignTrainerSheet(m),
                              icon: const Icon(Icons.assignment_ind_outlined, size: 16),
                              label: const Text('Assign Trainer'),
                            ),
                            TextButton.icon(
                              onPressed: () => _openMemberSheet(existing: m),
                              icon: const Icon(Icons.edit_outlined, size: 16),
                              label: const Text('Edit'),
                            ),
                            TextButton.icon(
                              onPressed: () => _deactivateMember(m),
                              icon: const Icon(
                                Icons.delete_outline,
                                size: 16,
                                color: AppColors.rose,
                              ),
                              label: const Text(
                                'Remove',
                                style: TextStyle(color: AppColors.rose),
                              ),
                            ),
                          ],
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
