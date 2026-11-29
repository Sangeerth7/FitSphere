import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class TrainerProfileScreen extends StatefulWidget {
  const TrainerProfileScreen({super.key, required this.onLogout});

  final Future<void> Function() onLogout;

  @override
  State<TrainerProfileScreen> createState() => _TrainerProfileScreenState();
}

class _TrainerProfileScreenState extends State<TrainerProfileScreen> {
  bool _loading = true;
  bool _saving = false;
  bool _availability = true;
  String _username = '';
  String? _error;
  String? _message;

  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _specCtrl = TextEditingController();
  final _qualCtrl = TextEditingController();
  final _expCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  @override
  void dispose() {
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _specCtrl.dispose();
    _qualCtrl.dispose();
    _expCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_username.isEmpty) _loading = true;
    });
    try {
      final res = await ApiClient.instance.dio.get('me/');
      if (!mounted) return;
      final data = Map<String, dynamic>.from(res.data as Map);
      final trainer = data['trainer'] as Map<String, dynamic>?;
      setState(() {
        _username = (data['username'] ?? '').toString();
        _emailCtrl.text = (data['email'] ?? '').toString();
        _phoneCtrl.text = (data['phone'] ?? trainer?['phone'] ?? '').toString();
        _specCtrl.text = (trainer?['specialization'] ?? '').toString();
        _qualCtrl.text = (trainer?['qualification'] ?? '').toString();
        _expCtrl.text = trainer?['experience']?.toString() ?? '';
        _availability = trainer?['availability'] != false;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Trainer profile could not be loaded.');
        _loading = false;
      });
    }
  }

  Future<void> _saveProfile() async {
    if (_specCtrl.text.trim().isEmpty || _qualCtrl.text.trim().isEmpty) {
      setState(() => _error = 'Specialization and qualification are required.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
      _message = null;
    });
    try {
      await ApiClient.instance.dio.patch(
        'me/',
        data: {
          'email': _emailCtrl.text.trim(),
          'phone': _phoneCtrl.text.trim(),
          'specialization': _specCtrl.text.trim(),
          'qualification': _qualCtrl.text.trim(),
          'experience': int.tryParse(_expCtrl.text.trim()) ?? 0,
          'availability': _availability,
        },
      );
      if (!mounted) return;
      setState(() {
        _saving = false;
        _message = 'Trainer profile saved successfully.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = errorText(e, 'Profile could not be saved.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'TRAINER ACCOUNT',
            title: _username.isEmpty ? 'Trainer Profile' : _username,
            subtitle: 'Update specialization, credentials, and availability',
            trailing: AppBadge(
              label: _availability ? 'Available' : 'Unavailable',
              tone: _availability ? BadgeTone.green : BadgeTone.amber,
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
                    TextField(
                      controller: _emailCtrl,
                      keyboardType: TextInputType.emailAddress,
                      decoration: const InputDecoration(labelText: 'Email'),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _phoneCtrl,
                      keyboardType: TextInputType.phone,
                      decoration: const InputDecoration(labelText: 'Phone'),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _specCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Specialization *',
                        hintText: 'e.g. Strength & Conditioning, Fat Loss',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _qualCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Qualification / Certifications *',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _expCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Experience (years)',
                      ),
                    ),
                    const SizedBox(height: 8),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text(
                        'Available for New Member Assignments',
                        style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
                      ),
                      value: _availability,
                      onChanged: (v) => setState(() => _availability = v),
                      activeThumbColor: AppColors.primary,
                    ),
                    const SizedBox(height: 10),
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
                          : const Text('Save Trainer Profile'),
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
