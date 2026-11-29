import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class MemberProfileScreen extends StatefulWidget {
  const MemberProfileScreen({super.key, required this.onLogout});

  final Future<void> Function() onLogout;

  @override
  State<MemberProfileScreen> createState() => _MemberProfileScreenState();
}

class _MemberProfileScreenState extends State<MemberProfileScreen> {
  static const List<({String label, String value})> _genders = [
    (label: 'Male', value: 'male'),
    (label: 'Female', value: 'female'),
    (label: 'Other', value: 'other'),
  ];

  static const List<({String label, String value})> _fitnessLevels = [
    (label: 'Beginner', value: 'beginner'),
    (label: 'Intermediate', value: 'intermediate'),
    (label: 'Advanced', value: 'advanced'),
  ];

  static const List<({String label, String value})> _activityLevels = [
    (label: 'Sedentary', value: 'sedentary'),
    (label: 'Light', value: 'light'),
    (label: 'Moderate', value: 'moderate'),
    (label: 'High', value: 'high'),
    (label: 'Very High', value: 'very_high'),
  ];

  static const List<({String label, String value})> _dietPrefs = [
    (label: 'Vegetarian', value: 'vegetarian'),
    (label: 'Non-Veg', value: 'non_vegetarian'),
    (label: 'Vegan', value: 'vegan'),
    (label: 'Eggetarian', value: 'eggetarian'),
  ];

  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _success;
  String _username = '';

  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _ageCtrl = TextEditingController();
  final _heightCtrl = TextEditingController();
  final _weightCtrl = TextEditingController();
  final _goalCtrl = TextEditingController();
  final _restrictionsCtrl = TextEditingController();

  String _gender = 'male';
  String _fitnessLevel = 'beginner';
  String _activityLevel = 'moderate';
  String _dietPref = 'non_vegetarian';

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  @override
  void dispose() {
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _ageCtrl.dispose();
    _heightCtrl.dispose();
    _weightCtrl.dispose();
    _goalCtrl.dispose();
    _restrictionsCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadProfile() async {
    setState(() {
      _error = null;
      if (_username.isEmpty) _loading = true;
    });
    try {
      final res = await ApiClient.instance.dio.get('me/');
      if (!mounted) return;
      final data = Map<String, dynamic>.from(res.data as Map);
      final m = data['member'] as Map<String, dynamic>?;
      setState(() {
        _username = (data['username'] ?? '').toString();
        _emailCtrl.text = (data['email'] ?? '').toString();
        _phoneCtrl.text = (data['phone'] ?? m?['phone'] ?? '').toString();
        if (m != null) {
          _ageCtrl.text = m['age']?.toString() ?? '';
          _heightCtrl.text = m['height']?.toString() ?? '';
          _weightCtrl.text = m['weight']?.toString() ?? '';
          _goalCtrl.text = (m['goal'] ?? '').toString();
          _restrictionsCtrl.text = (m['dietary_restrictions'] ?? '').toString();
          _gender = (m['gender'] ?? 'male').toString().toLowerCase();
          _fitnessLevel = (m['fitness_level'] ?? 'beginner').toString();
          _activityLevel = (m['activity_level'] ?? 'moderate').toString();
          _dietPref = (m['diet_preference'] ?? 'non_vegetarian').toString();
        }
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Failed to load profile.');
        _loading = false;
      });
    }
  }

  Future<void> _saveProfile() async {
    setState(() {
      _saving = true;
      _error = null;
      _success = null;
    });
    try {
      await ApiClient.instance.dio.patch(
        'me/',
        data: {
          'email': _emailCtrl.text.trim(),
          'phone': _phoneCtrl.text.trim(),
          'age': int.tryParse(_ageCtrl.text.trim()),
          'gender': _gender,
          'height': double.tryParse(_heightCtrl.text.trim()),
          'weight': double.tryParse(_weightCtrl.text.trim()),
          'goal': _goalCtrl.text.trim(),
          'activity_level': _activityLevel,
          'fitness_level': _fitnessLevel,
          'diet_preference': _dietPref,
          'dietary_restrictions': _restrictionsCtrl.text.trim(),
        },
      );
      if (!mounted) return;
      setState(() {
        _saving = false;
        _success = 'Profile updated successfully!';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = errorText(e, 'Failed to update profile.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _loadProfile,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'ACCOUNT & PREFERENCES',
            title: _username.isEmpty ? 'My Profile' : _username,
            subtitle: 'Keep your measurements and fitness preferences current',
          ),
          if (_success != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _success!),
          ],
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
          else ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'Personal & Body Details',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppColors.text,
                      ),
                    ),
                    const SizedBox(height: 14),
                    TextField(
                      controller: _emailCtrl,
                      keyboardType: TextInputType.emailAddress,
                      decoration: const InputDecoration(labelText: 'Email'),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _phoneCtrl,
                            keyboardType: TextInputType.phone,
                            decoration: const InputDecoration(labelText: 'Phone'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: TextField(
                            controller: _ageCtrl,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(labelText: 'Age'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _heightCtrl,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            decoration: const InputDecoration(labelText: 'Height (cm)'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: TextField(
                            controller: _weightCtrl,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            decoration: const InputDecoration(labelText: 'Weight (kg)'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      'Gender',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSub,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      children: _genders.map((opt) {
                        return ChoiceChip(
                          label: Text(opt.label),
                          selected: _gender == opt.value,
                          onSelected: (_) => setState(() => _gender = opt.value),
                          selectedColor: AppColors.primaryLight,
                          showCheckmark: false,
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),
                    TextField(
                      controller: _goalCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Primary Goal',
                        hintText: 'e.g. Muscle gain, fat loss, stamina',
                      ),
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      'Fitness Level',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSub,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      children: _fitnessLevels.map((opt) {
                        return ChoiceChip(
                          label: Text(opt.label),
                          selected: _fitnessLevel == opt.value,
                          onSelected: (_) => setState(() => _fitnessLevel = opt.value),
                          selectedColor: AppColors.primaryLight,
                          showCheckmark: false,
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      'Activity Level',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSub,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: _activityLevels.map((opt) {
                        return ChoiceChip(
                          label: Text(opt.label),
                          selected: _activityLevel == opt.value,
                          onSelected: (_) => setState(() => _activityLevel = opt.value),
                          selectedColor: AppColors.primaryLight,
                          showCheckmark: false,
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      'Diet Preference',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSub,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: _dietPrefs.map((opt) {
                        return ChoiceChip(
                          label: Text(opt.label),
                          selected: _dietPref == opt.value,
                          onSelected: (_) => setState(() => _dietPref = opt.value),
                          selectedColor: AppColors.primaryLight,
                          showCheckmark: false,
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),
                    TextField(
                      controller: _restrictionsCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Dietary Restrictions / Allergies',
                      ),
                    ),
                    const SizedBox(height: 18),
                    ElevatedButton(
                      onPressed: _saving ? null : _saveProfile,
                      child: _saving
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Text('Save Profile Changes'),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            const ChangePasswordCard(),
            const SizedBox(height: 16),
            OutlinedButton.icon(
              onPressed: widget.onLogout,
              icon: const Icon(Icons.logout, color: AppColors.rose),
              label: const Text(
                'Sign Out',
                style: TextStyle(color: AppColors.rose),
              ),
            ),
            const SizedBox(height: 20),
          ],
        ],
      ),
    );
  }
}
