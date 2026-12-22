import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:intl/intl.dart';

class EduColors {
  static const Color canvas = Color(0xFFF6F7FB);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color obsidian = Color(0xFF111318);
  static const Color cobalt = Color(0xFF2554E8);
  static const Color heritageGold = Color(0xFFF6C94E);
  static const Color periwinkle = Color(0xFFDCE6FF);
  static const Color sageTint = Color(0xFFDFF5EA);
  static const Color sageInk = Color(0xFF0F3D2E);
  static const Color amberTint = Color(0xFFFEF3C7);
  static const Color amberInk = Color(0xFF92400E);
  static const Color roseTint = Color(0xFFFDE8E8);
  static const Color roseInk = Color(0xFF991B1B);
  static const Color slate500 = Color(0xFF64748B);
  static const Color slate600 = Color(0xFF475569);
  static const Color border = Color(0xFFE5E7EB);
}

class EduTheme {
  static ThemeData light() {
    final baseText = GoogleFonts.dmSansTextTheme();
    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: EduColors.canvas,
      colorScheme: ColorScheme.fromSeed(
        seedColor: EduColors.cobalt,
        brightness: Brightness.light,
        primary: EduColors.obsidian,
        secondary: EduColors.cobalt,
        surface: EduColors.surface,
      ),
      textTheme: baseText.copyWith(
        headlineMedium: GoogleFonts.plusJakartaSans(
          fontSize: 24,
          fontWeight: FontWeight.w800,
          color: EduColors.obsidian,
          letterSpacing: -0.4,
        ),
        titleLarge: GoogleFonts.plusJakartaSans(
          fontSize: 19,
          fontWeight: FontWeight.w700,
          color: EduColors.obsidian,
          letterSpacing: -0.2,
        ),
        titleMedium: GoogleFonts.plusJakartaSans(
          fontSize: 16,
          fontWeight: FontWeight.w700,
          color: EduColors.obsidian,
        ),
        bodyMedium: GoogleFonts.dmSans(
          fontSize: 14,
          color: EduColors.obsidian,
        ),
        bodySmall: GoogleFonts.dmSans(
          fontSize: 12,
          color: EduColors.slate500,
        ),
      ),
      cardTheme: CardThemeData(
        color: EduColors.surface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
          side: const BorderSide(color: Color(0xB8E2E8F0)),
        ),
        margin: EdgeInsets.zero,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: EduColors.obsidian,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 48),
          shape: const StadiumBorder(),
          textStyle: GoogleFonts.plusJakartaSans(
            fontWeight: FontWeight.w700,
            fontSize: 14,
          ),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: EduColors.obsidian,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 48),
          shape: const StadiumBorder(),
          textStyle: GoogleFonts.plusJakartaSans(
            fontWeight: FontWeight.w700,
            fontSize: 14,
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(16),
          borderSide: const BorderSide(color: EduColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(16),
          borderSide: const BorderSide(color: EduColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(16),
          borderSide: const BorderSide(color: EduColors.cobalt, width: 1.5),
        ),
      ),
    );
  }
}

class LuminousBackdrop extends StatelessWidget {
  final Widget child;
  const LuminousBackdrop({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: EduColors.canvas,
        gradient: RadialGradient(
          center: Alignment(-0.8, -1.0),
          radius: 1.25,
          colors: [
            Color(0xFFEEF2FF),
            EduColors.canvas,
          ],
        ),
      ),
      child: child,
    );
  }
}

String formatGhs(int pesewas, {bool masked = false}) {
  if (masked) return 'GH₵ •••••';
  final neg = pesewas < 0;
  final f = NumberFormat('#,##0.00', 'en_US');
  return '${neg ? '-' : ''}GH₵ ${f.format(pesewas.abs() / 100)}';
}

String formatShortDate(String raw) {
  if (raw.isEmpty) return '—';
  final dt = DateTime.tryParse(raw);
  if (dt == null) return raw;
  return DateFormat('d MMM yyyy').format(dt.toLocal());
}

String formatTimeShort(String raw) {
  if (raw.isEmpty) return '';
  final dt = DateTime.tryParse(raw);
  if (dt == null) return '';
  return DateFormat('h:mm a').format(dt.toLocal());
}

Widget statusPill(String label, {required Color fg, required Color bg}) {
  return Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    decoration: BoxDecoration(
      color: bg,
      borderRadius: BorderRadius.circular(999),
    ),
    child: Text(
      label.toUpperCase(),
      style: TextStyle(
        color: fg,
        fontSize: 10,
        fontWeight: FontWeight.w800,
        letterSpacing: 0.4,
      ),
    ),
  );
}
