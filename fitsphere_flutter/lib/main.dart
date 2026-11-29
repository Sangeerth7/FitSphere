import 'package:flutter/material.dart';

import 'core/theme.dart';
import 'screens/auth/login_screen.dart';
import 'screens/shells/role_shells.dart';
import 'services/api_client.dart';
import 'services/auth_storage.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const FitSphereApp());
}

class FitSphereApp extends StatefulWidget {
  const FitSphereApp({super.key});

  @override
  State<FitSphereApp> createState() => _FitSphereAppState();
}

class _FitSphereAppState extends State<FitSphereApp> {
  AuthSession? _session;
  bool _checking = true;

  @override
  void initState() {
    super.initState();
    ApiClient.instance.onSessionExpired = () {
      if (mounted) {
        setState(() => _session = null);
      }
    };
    _loadSession();
  }

  Future<void> _loadSession() async {
    final session = await AuthStorage.loadSession();
    if (!mounted) return;
    setState(() {
      _session = session;
      _checking = false;
    });
  }

  Future<void> _logout() async {
    await AuthStorage.clear();
    if (!mounted) return;
    setState(() => _session = null);
  }

  Widget _buildHome() {
    if (_checking) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }
    final session = _session;
    if (session == null) {
      return LoginScreen(onAuthenticated: _loadSession);
    }
    switch (session.role.toLowerCase()) {
      case 'admin':
        return AdminShell(session: session, onLogout: _logout);
      case 'trainer':
        return TrainerShell(session: session, onLogout: _logout);
      default:
        return MemberShell(session: session, onLogout: _logout);
    }
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'FitSphere',
      debugShowCheckedModeBanner: false,
      theme: buildFitSphereTheme(),
      home: _buildHome(),
    );
  }
}
