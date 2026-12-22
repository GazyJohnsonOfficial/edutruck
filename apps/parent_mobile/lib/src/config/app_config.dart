import 'package:flutter/foundation.dart';

class AppConfig {
  AppConfig._();

  static const String envSupabaseUrl = String.fromEnvironment('SUPABASE_URL');
  static const String envAnonKey = String.fromEnvironment('SUPABASE_ANON_KEY');

  static const String defaultAnonKey =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJlZHV0cmFjay1kZXYiLCJyb2xlIjoiYW5vbiIsImlhdCI6MTc5Nzg0OTU0OCwiZXhwIjoyMTEzMjA5NTQ4fQ.9UVUhT5To-Px0qvl6kGbY59kFNeoTYLAnhM5JosT_ao';

  static String? runtimeUrlOverride;

  static String get baseUrl {
    if (runtimeUrlOverride != null && runtimeUrlOverride!.trim().isNotEmpty) {
      return runtimeUrlOverride!.trim().replaceAll(RegExp(r'/+$'), '');
    }
    if (envSupabaseUrl.trim().isNotEmpty) {
      return envSupabaseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    }
    if (kIsWeb) return 'http://127.0.0.1:54321';
    if (defaultTargetPlatform == TargetPlatform.android) {
      // Android Emulator maps host localhost to 10.0.2.2; override in Account for real phone LAN IP
      return 'http://10.0.2.2:54321';
    }
    return 'http://127.0.0.1:54321';
  }

  static String get anonKey =>
      envAnonKey.trim().isNotEmpty ? envAnonKey.trim() : defaultAnonKey;
}
