import 'package:flutter/material.dart';

class AppColors {
  static const Color bg = Color(0xFFFBF7F2);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color surfaceAlt = Color(0xFFF4EFE8);
  static const Color mintGlow = Color(0xFFDFF2EC);
  static const Color peachGlow = Color(0xFFFDE5D8);

  static const Color primary = Color(0xFF2A9D8F);
  static const Color primaryDark = Color(0xFF1D6E64);
  static const Color primaryLight = Color(0xFFE3F4F1);

  static const Color coral = Color(0xFFF28466);
  static const Color coralDark = Color(0xFFC8563A);
  static const Color coralLight = Color(0xFFFDECE6);

  static const Color border = Color(0xFFDCE6E2);
  static const Color borderLight = Color(0xFFE6ECE8);
  static const Color text = Color(0xFF162623);
  static const Color textSub = Color(0xFF4C5E5A);
  static const Color textMuted = Color(0xFF7A8B87);
  static const Color textFaint = Color(0xFF9BABA7);

  static const Color amber = Color(0xFFB77213);
  static const Color amberBg = Color(0xFFFEF4E0);
  static const Color rose = Color(0xFFE11D48);
  static const Color roseBg = Color(0xFFFFE4E6);
  static const Color sky = Color(0xFF0B6CB5);
  static const Color skyBg = Color(0xFFE3F2FD);
  static const Color violet = Color(0xFF5E4CD6);
  static const Color violetBg = Color(0xFFEEECFD);
}

ThemeData buildFitSphereTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AppColors.primary,
    primary: AppColors.primary,
    secondary: AppColors.coral,
    surface: AppColors.surface,
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: AppColors.bg,
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.bg,
      foregroundColor: AppColors.text,
      elevation: 0,
      surfaceTintColor: Colors.transparent,
      titleTextStyle: TextStyle(
        color: AppColors.text,
        fontSize: 18,
        fontWeight: FontWeight.w800,
        letterSpacing: -0.3,
      ),
    ),
    cardTheme: CardThemeData(
      color: AppColors.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(22),
        side: const BorderSide(color: AppColors.borderLight),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 15, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: AppColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: AppColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: AppColors.primary, width: 1.8),
      ),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: AppColors.primary,
        foregroundColor: Colors.white,
        elevation: 0,
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: AppColors.primary,
        foregroundColor: Colors.white,
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.text,
        side: const BorderSide(color: AppColors.border),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 13),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
      ),
    ),
  );
}
