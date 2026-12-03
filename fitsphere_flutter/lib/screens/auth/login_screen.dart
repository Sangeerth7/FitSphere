import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../services/auth_storage.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';
import 'register_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.onAuthenticated});

  final Future<void> Function() onAuthenticated;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _userCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  bool _obscure = true;
  bool _loading = false;
  String _error = '';

  @override
  void dispose() {
    _userCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final username = _userCtrl.text.trim();
    final password = _passCtrl.text;
    if (username.isEmpty || password.isEmpty) {
      setState(() => _error = 'Enter your username and password.');
      return;
    }
    setState(() {
      _loading = true;
      _error = '';
    });
    try {
      final res = await ApiClient.instance.dio.post(
        'login/',
        data: {'username': username, 'password': password},
      );
      await AuthStorage.saveLoginResponse(Map<String, dynamic>.from(res.data));
      await widget.onAuthenticated();
    } catch (e) {
      setState(() => _error = errorText(e, 'Invalid username or password.'));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openResetSheet() async {
    final idCtrl = TextEditingController();
    final uidCtrl = TextEditingController();
    final tokenCtrl = TextEditingController();
    final newPwCtrl = TextEditingController();
    int step = 1;
    bool busy = false;
    String msg = '';
    String err = '';

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 20,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 24,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  step == 1 ? 'Reset Password (Step 1/2)' : 'Confirm Reset Token (Step 2/2)',
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 12),
                if (msg.isNotEmpty) ...[
                  StatusBanner(message: msg),
                  const SizedBox(height: 10),
                ],
                if (err.isNotEmpty) ...[
                  StatusBanner(message: err, isError: true),
                  const SizedBox(height: 10),
                ],
                if (step == 1) ...[
                  TextField(
                    controller: idCtrl,
                    decoration: const InputDecoration(labelText: 'Username or Email'),
                  ),
                  const SizedBox(height: 14),
                  FilledButton(
                    onPressed: busy
                        ? null
                        : () async {
                            final id = idCtrl.text.trim();
                            if (id.isEmpty) {
                              setModalState(() => err = 'Enter username or email.');
                              return;
                            }
                            setModalState(() {
                              busy = true;
                              err = '';
                              msg = '';
                            });
                            try {
                              final payload = id.contains('@')
                                  ? {'email': id}
                                  : {'username': id};
                              final res = await ApiClient.instance.dio.post(
                                'password-reset/',
                                data: payload,
                              );
                              setModalState(() {
                                msg = (res.data['message'] ?? 'Reset token sent.').toString();
                                step = 2;
                              });
                            } catch (e) {
                              setModalState(() => err = errorText(e, 'Reset request failed.'));
                            } finally {
                              setModalState(() => busy = false);
                            }
                          },
                    child: Text(busy ? 'Sending...' : 'Send Reset Token'),
                  ),
                  TextButton(
                    onPressed: () => setModalState(() => step = 2),
                    child: const Text('Already have UID & token?'),
                  ),
                ] else ...[
                  TextField(controller: uidCtrl, decoration: const InputDecoration(labelText: 'UID')),
                  const SizedBox(height: 10),
                  TextField(controller: tokenCtrl, decoration: const InputDecoration(labelText: 'Reset Token')),
                  const SizedBox(height: 10),
                  TextField(
                    controller: newPwCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'New Password'),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => setModalState(() => step = 1),
                          child: const Text('Back'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton(
                          onPressed: busy
                              ? null
                              : () async {
                                  if (newPwCtrl.text.length < 6) {
                                    setModalState(() => err = 'Password must be at least 6 chars.');
                                    return;
                                  }
                                  setModalState(() {
                                    busy = true;
                                    err = '';
                                    msg = '';
                                  });
                                  try {
                                    final res = await ApiClient.instance.dio.post(
                                      'password-reset/confirm/',
                                      data: {
                                        'uid': uidCtrl.text.trim(),
                                        'token': tokenCtrl.text.trim(),
                                        'new_password': newPwCtrl.text,
                                      },
                                    );
                                    setModalState(() {
                                      msg = (res.data['message'] ?? 'Password reset!').toString();
                                      step = 1;
                                    });
                                  } catch (e) {
                                    setModalState(() => err = errorText(e, 'Invalid reset token.'));
                                  } finally {
                                    setModalState(() => busy = false);
                                  }
                                },
                          child: Text(busy ? 'Saving...' : 'Confirm Reset'),
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SingleChildScrollView(
        child: Column(
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.fromLTRB(24, 64, 24, 40),
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [AppColors.mintGlow, AppColors.bg, AppColors.peachGlow],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.vertical(bottom: Radius.circular(32)),
              ),
              child: Column(
                children: [
                  Container(
                    width: 62,
                    height: 62,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [AppColors.primary, AppColors.coral],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primary.withValues(alpha: 0.25),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    alignment: Alignment.center,
                    child: const Text(
                      'F',
                      style: TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w900),
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'FitSphere',
                    style: TextStyle(color: AppColors.text, fontSize: 28, fontWeight: FontWeight.w900, letterSpacing: -0.5),
                  ),
                  const SizedBox(height: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.85),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: const Text(
                      'YOUR FITNESS JOURNEY STARTS HERE',
                      style: TextStyle(
                        color: AppColors.primaryDark,
                        fontSize: 10.5,
                        letterSpacing: 1.4,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(20),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(22),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Sign in to your account',
                        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Admin, Trainer, and Member — same login.',
                        style: TextStyle(fontSize: 13, color: AppColors.textMuted),
                      ),
                      const SizedBox(height: 18),
                      if (_error.isNotEmpty) ...[
                        StatusBanner(message: _error, isError: true),
                        const SizedBox(height: 14),
                      ],
                      TextField(
                        controller: _userCtrl,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'Username',
                          prefixIcon: Icon(Icons.person_outline, size: 20),
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _passCtrl,
                        obscureText: _obscure,
                        onSubmitted: (_) => _submit(),
                        decoration: InputDecoration(
                          labelText: 'Password',
                          prefixIcon: const Icon(Icons.lock_outline, size: 20),
                          suffixIcon: IconButton(
                            icon: Icon(_obscure ? Icons.visibility_off : Icons.visibility, size: 20),
                            onPressed: () => setState(() => _obscure = !_obscure),
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      FilledButton(
                        onPressed: _loading ? null : _submit,
                        child: _loading
                            ? const SizedBox(
                                height: 18,
                                width: 18,
                                child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                              )
                            : const Text('Sign in'),
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        children: [
                          TextButton(
                            onPressed: _openResetSheet,
                            child: const Text('Forgot password?'),
                          ),
                          TextButton(
                            onPressed: () => Navigator.of(context).push(
                              MaterialPageRoute(
                                builder: (_) => RegisterScreen(onAuthenticated: widget.onAuthenticated),
                              ),
                            ),
                            child: const Text('Create member account'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
