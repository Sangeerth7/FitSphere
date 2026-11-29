import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class AdminPlansScreen extends StatefulWidget {
  const AdminPlansScreen({super.key});

  @override
  State<AdminPlansScreen> createState() => _AdminPlansScreenState();
}

class _AdminPlansScreenState extends State<AdminPlansScreen> {
  static const Map<String, ({String name, String price, String months, String desc, List<String> benefits})>
      _presets = {
    'silver': (
      name: 'Silver Essential',
      price: '1499',
      months: '1',
      desc: 'Essential gym floor & cardio membership for everyday training.',
      benefits: [
        'Full gym floor & cardio equipment access',
        'Locker room & shower facilities',
        'Initial fitness & BMI assessment',
      ],
    ),
    'gold': (
      name: 'Gold Performance',
      price: '3999',
      months: '3',
      desc: 'Popular 3-month plan combining group classes and guided fitness.',
      benefits: [
        'Extended hours access (5 AM - 11 PM)',
        'Unlimited group classes',
        'Monthly trainer check-in & split plan',
      ],
    ),
    'platinum': (
      name: 'Platinum VIP',
      price: '12999',
      months: '12',
      desc: 'All-access annual VIP membership with 1-on-1 coaching.',
      benefits: [
        'Priority 24/7 VIP gym access',
        '8 personal trainer sessions per month',
        'Bi-weekly body composition tracking',
      ],
    ),
  };

  bool _loading = true;
  String? _error;
  String? _message;
  List<Map<String, dynamic>> _plans = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_plans.isEmpty) _loading = true;
    });
    try {
      final rows = await ApiClient.instance.fetchAll('plans/');
      if (!mounted) return;
      setState(() {
        _plans = rows;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Plans could not be loaded.');
        _loading = false;
      });
    }
  }

  BadgeTone _tierTone(String? tier) {
    switch ((tier ?? '').toLowerCase()) {
      case 'platinum':
        return BadgeTone.violet;
      case 'gold':
        return BadgeTone.amber;
      default:
        return BadgeTone.slate;
    }
  }

  Future<void> _openPlanSheet({Map<String, dynamic>? existing}) async {
    var tier = (existing?['tier'] ?? 'silver').toString().toLowerCase();
    final nameCtrl = TextEditingController(
      text: (existing?['name'] ?? _presets['silver']!.name).toString(),
    );
    final priceCtrl = TextEditingController(
      text: (existing?['price'] ?? _presets['silver']!.price).toString(),
    );
    final monthsCtrl = TextEditingController(
      text: (existing?['duration_months'] ?? _presets['silver']!.months).toString(),
    );
    final descCtrl = TextEditingController(
      text: (existing?['description'] ?? _presets['silver']!.desc).toString(),
    );
    final benefitsCtrl = TextEditingController(
      text: ((existing?['benefits'] as List?) ?? _presets['silver']!.benefits)
          .map((e) => e.toString())
          .join('\n'),
    );
    var active = existing?['active'] != false;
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
                            existing == null ? 'Create Membership Plan' : 'Edit Plan',
                            style: const TextStyle(
                              fontSize: 19,
                              fontWeight: FontWeight.w800,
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
                          const Text(
                            'Tier Preset',
                            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 8,
                            children: ['silver', 'gold', 'platinum'].map((t) {
                              return ChoiceChip(
                                label: Text(titleCase(t)),
                                selected: tier == t,
                                onSelected: (_) {
                                  setSheetState(() {
                                    tier = t;
                                    if (existing == null) {
                                      final p = _presets[t]!;
                                      nameCtrl.text = p.name;
                                      priceCtrl.text = p.price;
                                      monthsCtrl.text = p.months;
                                      descCtrl.text = p.desc;
                                      benefitsCtrl.text = p.benefits.join('\n');
                                    }
                                  });
                                },
                                selectedColor: AppColors.primaryLight,
                                showCheckmark: false,
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 12),
                          TextField(
                            controller: nameCtrl,
                            decoration: const InputDecoration(labelText: 'Plan Name *'),
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: priceCtrl,
                                  keyboardType: const TextInputType.numberWithOptions(
                                    decimal: true,
                                  ),
                                  decoration: const InputDecoration(
                                    labelText: 'Base Price (INR) *',
                                  ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: TextField(
                                  controller: monthsCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(
                                    labelText: 'Duration (months) *',
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: descCtrl,
                            maxLines: 2,
                            decoration: const InputDecoration(labelText: 'Description'),
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: benefitsCtrl,
                            maxLines: 4,
                            decoration: const InputDecoration(
                              labelText: 'Included Benefits (one per line)',
                            ),
                          ),
                          SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            title: const Text('Active (Visible to Members)'),
                            value: active,
                            onChanged: (v) => setSheetState(() => active = v),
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
                              final price = double.tryParse(priceCtrl.text.trim());
                              final months = int.tryParse(monthsCtrl.text.trim());
                              if (nameCtrl.text.trim().isEmpty ||
                                  price == null ||
                                  months == null ||
                                  months <= 0) {
                                setSheetState(() {
                                  modalError =
                                      'Plan name, valid price, and positive duration are required.';
                                });
                                return;
                              }
                              setSheetState(() {
                                saving = true;
                                modalError = null;
                              });
                              try {
                                final benefits = benefitsCtrl.text
                                    .split('\n')
                                    .map((s) => s.trim())
                                    .where((s) => s.isNotEmpty)
                                    .toList();
                                final payload = {
                                  'name': nameCtrl.text.trim(),
                                  'tier': tier,
                                  'price': price.toStringAsFixed(2),
                                  'duration_months': months,
                                  'description': descCtrl.text.trim(),
                                  'benefits': benefits,
                                  'active': active,
                                };
                                if (existing == null) {
                                  await ApiClient.instance.dio.post(
                                    'plans/',
                                    data: payload,
                                  );
                                } else {
                                  await ApiClient.instance.dio.patch(
                                    'plans/${existing['id']}/',
                                    data: payload,
                                  );
                                }
                                if (!ctx.mounted) return;
                                Navigator.pop(ctx);
                                if (!mounted) return;
                                setState(() {
                                  _message = existing == null
                                      ? 'Subscription plan created!'
                                      : 'Plan updated!';
                                });
                                await _loadData();
                              } catch (e) {
                                setSheetState(() {
                                  saving = false;
                                  modalError = errorText(e, 'Could not save plan.');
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
                          : Text(existing == null ? 'Create Plan' : 'Save Changes'),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );

    nameCtrl.dispose();
    priceCtrl.dispose();
    monthsCtrl.dispose();
    descCtrl.dispose();
    benefitsCtrl.dispose();
  }

  Future<void> _deletePlan(Map<String, dynamic> plan) async {
    try {
      await ApiClient.instance.dio.delete('plans/${plan['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Deleted "${plan['name']}".');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete plan.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Membership Plans')),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            SectionHeader(
              eyebrow: 'TIERS & PRICING',
              title: 'Subscription Plans',
              subtitle: 'Configure Silver, Gold & Platinum gym tiers',
              trailing: ElevatedButton.icon(
                onPressed: () => _openPlanSheet(),
                icon: const Icon(Icons.add, size: 18),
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
            const SizedBox(height: 14),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_plans.isEmpty)
              const EmptyCard(
                icon: Icons.layers_outlined,
                title: 'No Plans Published',
                description: 'Tap Add above to create Silver, Gold or Platinum tiers.',
              )
            else
              ..._plans.map((p) {
                final benefits = ((p['benefits'] as List?) ?? const [])
                    .map((e) => e.toString())
                    .toList();
                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              AppBadge(
                                label: titleCase(p['tier']?.toString() ?? 'silver'),
                                tone: _tierTone(p['tier']?.toString()),
                              ),
                              const SizedBox(width: 6),
                              AppBadge(
                                label: p['active'] != false ? 'Active' : 'Archived',
                                tone: p['active'] != false
                                    ? BadgeTone.green
                                    : BadgeTone.slate,
                              ),
                              const Spacer(),
                              Text(
                                formatCurrency(p['price'] ?? 0),
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            '${p['name']} · ${p['duration_months']} month(s)',
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          if ((p['description'] ?? '').toString().isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              p['description'].toString(),
                              style: const TextStyle(
                                fontSize: 12.5,
                                color: AppColors.textSub,
                              ),
                            ),
                          ],
                          if (benefits.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            ...benefits.take(4).map(
                              (b) => Padding(
                                padding: const EdgeInsets.only(bottom: 2),
                                child: Text(
                                  '• $b',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ),
                            ),
                          ],
                          const SizedBox(height: 6),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              TextButton.icon(
                                onPressed: () => _openPlanSheet(existing: p),
                                icon: const Icon(Icons.edit_outlined, size: 17),
                                label: const Text('Edit'),
                              ),
                              TextButton.icon(
                                onPressed: () => _deletePlan(p),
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
