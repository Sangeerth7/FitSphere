import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class AdminTrainersScreen extends StatefulWidget {
  const AdminTrainersScreen({super.key});

  @override
  State<AdminTrainersScreen> createState() => _AdminTrainersScreenState();
}

class _AdminTrainersScreenState extends State<AdminTrainersScreen> {
  bool _loading = true;
  String? _error;
  String? _message;
  String _search = '';
  List<Map<String, dynamic>> _trainers = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_trainers.isEmpty) _loading = true;
    });
    try {
      final rows = await ApiClient.instance.fetchAll('trainers/');
      if (!mounted) return;
      setState(() {
        _trainers = rows;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Trainers could not be loaded.');
        _loading = false;
      });
    }
  }

  Future<void> _openTrainerSheet({Map<String, dynamic>? existing}) async {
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
    final specCtrl = TextEditingController(
      text: (existing?['specialization'] ?? 'Strength & Conditioning').toString(),
    );
    final qualCtrl = TextEditingController(
      text: (existing?['qualification'] ?? '').toString(),
    );
    final expCtrl = TextEditingController(
      text: (existing?['experience'] ?? '2').toString(),
    );
    final salCtrl = TextEditingController(
      text: (existing?['salary'] ?? '25000').toString(),
    );
    var available = existing?['availability'] != false;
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
                        Expanded(
                          child: Text(
                            existing == null ? 'Add Gym Trainer' : 'Edit Trainer',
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
                          TextField(
                            controller: phoneCtrl,
                            keyboardType: TextInputType.phone,
                            decoration: const InputDecoration(labelText: 'Phone'),
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: specCtrl,
                            decoration: const InputDecoration(
                              labelText: 'Specialization *',
                            ),
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: qualCtrl,
                            decoration: const InputDecoration(
                              labelText: 'Qualification *',
                            ),
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: expCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(
                                    labelText: 'Experience (yrs) *',
                                  ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: TextField(
                                  controller: salCtrl,
                                  keyboardType: const TextInputType.numberWithOptions(
                                    decimal: true,
                                  ),
                                  decoration: const InputDecoration(
                                    labelText: 'Salary (INR/mo) *',
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            title: const Text('Available for Assignments'),
                            value: available,
                            onChanged: (v) => setSheetState(() => available = v),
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
                              if (specCtrl.text.trim().isEmpty ||
                                  qualCtrl.text.trim().isEmpty) {
                                setSheetState(() {
                                  modalError =
                                      'Specialization and qualification are required.';
                                });
                                return;
                              }
                              final salaryVal = double.tryParse(salCtrl.text.trim());
                              if (salaryVal == null) {
                                setSheetState(() {
                                  modalError = 'Enter a valid numeric salary.';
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
                                  'phone': phoneCtrl.text.trim(),
                                  'specialization': specCtrl.text.trim(),
                                  'qualification': qualCtrl.text.trim(),
                                  'experience': int.tryParse(expCtrl.text.trim()) ?? 0,
                                  'salary': salaryVal.toStringAsFixed(2),
                                  'availability': available,
                                };
                                if (existing == null) {
                                  payload['username'] = userCtrl.text.trim();
                                  payload['password'] = passCtrl.text;
                                  await ApiClient.instance.dio.post(
                                    'trainers/',
                                    data: payload,
                                  );
                                } else {
                                  await ApiClient.instance.dio.patch(
                                    'trainers/${existing['id']}/',
                                    data: payload,
                                  );
                                }
                                if (!ctx.mounted) return;
                                Navigator.pop(ctx);
                                if (!mounted) return;
                                setState(() {
                                  _message = existing == null
                                      ? 'Trainer created!'
                                      : 'Trainer updated!';
                                });
                                await _loadData();
                              } catch (e) {
                                setSheetState(() {
                                  saving = false;
                                  modalError = errorText(e, 'Could not save trainer.');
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
                          : Text(existing == null ? 'Create Trainer' : 'Save Changes'),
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
    specCtrl.dispose();
    qualCtrl.dispose();
    expCtrl.dispose();
    salCtrl.dispose();
  }

  Future<void> _deleteTrainer(Map<String, dynamic> t) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Remove trainer?'),
        content: Text('Delete trainer profile for "${t['username']}"?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: TextButton.styleFrom(foregroundColor: AppColors.rose),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    try {
      await ApiClient.instance.dio.delete('trainers/${t['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Removed trainer "${t['username']}".');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not remove trainer.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = _search.trim().toLowerCase();
    final filtered = _trainers.where((t) {
      if (q.isEmpty) return true;
      final hay =
          '${t['username']} ${t['specialization']} ${t['qualification']} ${t['email']}'
              .toLowerCase();
      return hay.contains(q);
    }).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Trainers & Salaries')),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            SectionHeader(
              eyebrow: 'COACHING STAFF',
              title: 'Trainers',
              subtitle: 'Manage coaching roster, availability & monthly salary',
              trailing: ElevatedButton.icon(
                onPressed: () => _openTrainerSheet(),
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
                hintText: 'Search trainer by name or specialization...',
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
                icon: Icons.badge_outlined,
                title: 'No Trainers Found',
                description: 'Add a gym coach using the Add button above.',
              )
            else
              ...filtered.map((t) {
                final avail = t['availability'] != false;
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
                              Expanded(
                                child: Text(
                                  (t['username'] ?? 'Trainer').toString(),
                                  style: const TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ),
                              AppBadge(
                                label: avail ? 'Available' : 'Unavailable',
                                tone: avail ? BadgeTone.green : BadgeTone.amber,
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${t['specialization'] ?? 'Coach'} · ${t['qualification'] ?? ''}',
                            style: const TextStyle(
                              fontSize: 13,
                              color: AppColors.textSub,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              AppBadge(
                                label: '${t['experience'] ?? 0} yrs exp',
                                tone: BadgeTone.sky,
                              ),
                              if (t['salary'] != null)
                                AppBadge(
                                  label: '${formatCurrency(t['salary'])}/mo',
                                  tone: BadgeTone.violet,
                                ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              TextButton.icon(
                                onPressed: () => _openTrainerSheet(existing: t),
                                icon: const Icon(Icons.edit_outlined, size: 17),
                                label: const Text('Edit'),
                              ),
                              TextButton.icon(
                                onPressed: () => _deleteTrainer(t),
                                icon: const Icon(
                                  Icons.delete_outline,
                                  size: 17,
                                  color: AppColors.rose,
                                ),
                                label: const Text(
                                  'Delete',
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
      ),
    );
  }
}
