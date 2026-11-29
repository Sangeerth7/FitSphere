import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/auth_storage.dart';
import '../../widgets/common.dart';

class MemberShell extends StatelessWidget {
  const MemberShell({super.key, required this.session, required this.onLogout});
  final AuthSession session;
  final Future<void> Function() onLogout;

  @override
  Widget build(BuildContext context) => _ShellPlaceholder(
        title: 'Member Portal',
        subtitle: 'Signed in as ${session.username}',
        onLogout: onLogout,
      );
}

class TrainerShell extends StatelessWidget {
  const TrainerShell({super.key, required this.session, required this.onLogout});
  final AuthSession session;
  final Future<void> Function() onLogout;

  @override
  Widget build(BuildContext context) => _ShellPlaceholder(
        title: 'Trainer Portal',
        subtitle: 'Signed in as ${session.username}',
        onLogout: onLogout,
      );
}

class AdminShell extends StatelessWidget {
  const AdminShell({super.key, required this.session, required this.onLogout});
  final AuthSession session;
  final Future<void> Function() onLogout;

  @override
  Widget build(BuildContext context) => _ShellPlaceholder(
        title: 'Admin Portal',
        subtitle: 'Signed in as ${session.username}',
        onLogout: onLogout,
      );
}

class _ShellPlaceholder extends StatelessWidget {
  const _ShellPlaceholder({
    required this.title,
    required this.subtitle,
    required this.onLogout,
  });

  final String title;
  final String subtitle;
  final Future<void> Function() onLogout;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(title),
        actions: [
          IconButton(
            onPressed: onLogout,
            icon: const Icon(Icons.logout, color: AppColors.rose),
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: [
            EmptyCard(
              icon: Icons.verified_user_outlined,
              title: title,
              description: subtitle,
            ),
            const SizedBox(height: 16),
            const ChangePasswordCard(),
          ],
        ),
      ),
    );
  }
}
