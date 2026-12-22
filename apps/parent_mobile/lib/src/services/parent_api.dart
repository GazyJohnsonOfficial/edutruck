import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../models/parent_models.dart';
import 'offline_cache.dart';

class ParentApiException implements Exception {
  final String message;
  final String? code;
  const ParentApiException(this.message, [this.code]);
  @override
  String toString() => message;
}

class ParentApi {
  static String get _deviceLabel {
    if (kIsWeb) return 'Chrome / Web App';
    if (defaultTargetPlatform == TargetPlatform.iOS) return 'iPhone App';
    if (defaultTargetPlatform == TargetPlatform.android) return 'Android Phone App';
    return 'EduTrack Mobile';
  }

  static Future<SchoolBrand> fetchSchoolBrand() async {
    try {
      final res = await http
          .get(
            Uri.parse('${AppConfig.baseUrl}/auth/v1/school-brand'),
            headers: {'apikey': AppConfig.anonKey},
          )
          .timeout(const Duration(seconds: 6));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        return SchoolBrand.fromJson(jsonDecode(res.body) as Map<String, dynamic>);
      }
    } catch (_) {
      // fallback offline brand
    }
    return const SchoolBrand(name: 'EduTrack School', phone: '', email: '');
  }

  static Future<int> requestPhoneOtp(String phoneE164) async {
    final res = await http
        .post(
          Uri.parse('${AppConfig.baseUrl}/auth/v1/otp'),
          headers: {
            'content-type': 'application/json',
            'apikey': AppConfig.anonKey,
          },
          body: jsonEncode({
            'phone': phoneE164,
            'deviceKey': _deviceLabel,
          }),
        )
        .timeout(const Duration(seconds: 12));

    final map = _tryJson(res.body);
    if (res.statusCode >= 400) {
      throw ParentApiException(
        (map['message'] as String?) ?? 'Could not send verification code.',
        map['code'] as String?,
      );
    }
    return (map['waitSeconds'] as num?)?.toInt() ?? 30;
  }

  static Future<ParentSession> verifyPhoneOtp(String phoneE164, String code) async {
    final res = await http
        .post(
          Uri.parse('${AppConfig.baseUrl}/auth/v1/verify-phone'),
          headers: {
            'content-type': 'application/json',
            'apikey': AppConfig.anonKey,
          },
          body: jsonEncode({
            'phone': phoneE164,
            'code': code,
            'deviceLabel': _deviceLabel,
          }),
        )
        .timeout(const Duration(seconds: 12));

    final map = _tryJson(res.body);
    if (res.statusCode >= 400 || (map['access_token'] as String?)?.isEmpty != false) {
      throw ParentApiException(
        (map['message'] as String?) ?? 'Verification failed.',
        map['code'] as String?,
      );
    }
    final sess = ParentSession.fromJson(map);
    await OfflineCache.saveSession(sess);
    return sess;
  }

  static Future<ParentSession?> refreshSessionIfNeeded() async {
    final cur = await OfflineCache.loadSession();
    if (cur == null) return null;
    final nowSec = DateTime.now().millisecondsSinceEpoch ~/ 1000;
    if (cur.expiresAt > 0 && cur.expiresAt - 60 > nowSec) return cur;
    if (cur.refreshToken.isEmpty) return cur;
    try {
      final res = await http
          .post(
            Uri.parse('${AppConfig.baseUrl}/auth/v1/token?grant_type=refresh_token'),
            headers: {
              'content-type': 'application/json',
              'apikey': AppConfig.anonKey,
            },
            body: jsonEncode({'refresh_token': cur.refreshToken}),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode >= 400) {
        await OfflineCache.saveSession(null);
        return null;
      }
      final next = ParentSession.fromJson(_tryJson(res.body));
      await OfflineCache.saveSession(next);
      return next;
    } catch (_) {
      return cur;
    }
  }

  static Future<void> signOut() async {
    final cur = await OfflineCache.loadSession();
    if (cur != null && cur.accessToken.isNotEmpty) {
      try {
        await http.post(
          Uri.parse('${AppConfig.baseUrl}/auth/v1/logout'),
          headers: {
            'apikey': AppConfig.anonKey,
            'authorization': 'Bearer ${cur.accessToken}',
          },
        );
      } catch (_) {}
    }
    await OfflineCache.saveSession(null);
  }

  static Future<dynamic> rpc(
    String name, {
    Map<String, dynamic> params = const {},
    bool anonAllowed = false,
  }) async {
    final sess = anonAllowed ? null : await refreshSessionIfNeeded();
    final headers = <String, String>{
      'content-type': 'application/json',
      'apikey': AppConfig.anonKey,
    };
    if (sess != null && sess.accessToken.isNotEmpty) {
      headers['authorization'] = 'Bearer ${sess.accessToken}';
    }

    final res = await http
        .post(
          Uri.parse('${AppConfig.baseUrl}/rest/v1/rpc/$name'),
          headers: headers,
          body: jsonEncode(params),
        )
        .timeout(const Duration(seconds: 15));

    dynamic decoded;
    try {
      decoded = jsonDecode(res.body);
    } catch (_) {
      decoded = {'message': res.body};
    }

    if (res.statusCode >= 400) {
      final msg = decoded is Map ? (decoded['message'] as String?) : null;
      throw ParentApiException(msg ?? 'Request failed.');
    }
    return decoded;
  }

  static Future<ParentFeed> fetchFeed({String? schoolId}) async {
    final raw = await rpc(
      'parent_workspace_feed',
      params: {'p_school': schoolId},
    ) as Map<String, dynamic>;
    await OfflineCache.saveFeed(raw, DateTime.now().toIso8601String());
    return ParentFeed.fromJson(raw);
  }

  static Future<int> flushOfflineDrafts() async {
    final drafts = await OfflineCache.loadDrafts();
    if (drafts.isEmpty) return 0;
    final remaining = <QueuedDraftMessage>[];
    int sent = 0;
    for (final d in drafts) {
      try {
        await rpc('parent_send_message', params: {
          'p_school': d.schoolId,
          'p_student_id': d.studentId,
          'p_subject': d.subject,
          'p_body': d.body,
        });
        sent++;
      } catch (_) {
        remaining.add(d);
      }
    }
    await OfflineCache.saveDrafts(remaining);
    return sent;
  }

  /// Cross-platform SSE realtime subscription (Android, iOS & Web via HTTP chunk stream)
  static Future<void Function()> subscribeRealtime(VoidCallback onEvent) async {
    final sess = await refreshSessionIfNeeded();
    if (sess == null || sess.accessToken.isEmpty) return () {};

    final client = http.Client();
    bool closed = false;

    Future<void> connect() async {
      while (!closed) {
        try {
          final uri = Uri.parse(
            '${AppConfig.baseUrl}/realtime/v1/events?token=${Uri.encodeComponent(sess.accessToken)}',
          );
          final req = http.Request('GET', uri);
          req.headers['Accept'] = 'text/event-stream';
          final resp = await client.send(req);
          await for (final chunk in resp.stream.transform(utf8.decoder)) {
            if (closed) break;
            if (chunk.contains('event: db_change') || chunk.contains('"table"')) {
              onEvent();
            }
          }
        } catch (_) {
          // reconnect with gentle backoff when offline or weak signal
        }
        if (!closed) {
          await Future<void>.delayed(const Duration(seconds: 6));
        }
      }
    }

    unawaited(connect());
    return () {
      closed = true;
      client.close();
    };
  }

  static Map<String, dynamic> _tryJson(String body) {
    try {
      final parsed = jsonDecode(body);
      if (parsed is Map) return parsed.cast<String, dynamic>();
    } catch (_) {}
    return {};
  }
}
