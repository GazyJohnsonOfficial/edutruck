import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/parent_models.dart';

class QueuedDraftMessage {
  final String id;
  final String schoolId;
  final String? studentId;
  final String subject;
  final String body;
  final String createdAt;

  const QueuedDraftMessage({
    required this.id,
    required this.schoolId,
    this.studentId,
    required this.subject,
    required this.body,
    required this.createdAt,
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'schoolId': schoolId,
        'studentId': studentId,
        'subject': subject,
        'body': body,
        'createdAt': createdAt,
      };

  factory QueuedDraftMessage.fromJson(Map<String, dynamic> j) =>
      QueuedDraftMessage(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        studentId: j['studentId'] as String?,
        subject: (j['subject'] as String?) ?? '',
        body: (j['body'] as String?) ?? '',
        createdAt: (j['createdAt'] as String?) ?? '',
      );
}

class OfflineCache {
  static const _sessionKey = 'edutrack:parent:session:v1';
  static const _feedKey = 'edutrack:parent:feed:v1';
  static const _feedUpdatedKey = 'edutrack:parent:feed_ts:v1';
  static const _onboardedKey = 'edutrack:parent:onboarded:v1';
  static const _pinKey = 'edutrack:parent:pin:v1';
  static const _draftsKey = 'edutrack:parent:msg_drafts:v1';
  static const _selectedChildKey = 'edutrack:parent:child_id:v1';
  static const _serverUrlKey = 'edutrack:parent:server_url:v1';

  static Future<String?> loadServerUrl() async {
    final sp = await SharedPreferences.getInstance();
    return sp.getString(_serverUrlKey);
  }

  static Future<void> saveServerUrl(String? url) async {
    final sp = await SharedPreferences.getInstance();
    if (url == null || url.trim().isEmpty) {
      await sp.remove(_serverUrlKey);
    } else {
      await sp.setString(_serverUrlKey, url.trim());
    }
  }

  static Future<ParentSession?> loadSession() async {
    final sp = await SharedPreferences.getInstance();
    final raw = sp.getString(_sessionKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final parsed = jsonDecode(raw) as Map<String, dynamic>;
      final s = ParentSession.fromJson(parsed);
      return s.accessToken.isNotEmpty ? s : null;
    } catch (_) {
      return null;
    }
  }

  static Future<void> saveSession(ParentSession? session) async {
    final sp = await SharedPreferences.getInstance();
    if (session == null) {
      await sp.remove(_sessionKey);
    } else {
      await sp.setString(_sessionKey, jsonEncode(session.toJson()));
    }
  }

  static Future<(ParentFeed?, String?)> loadFeed() async {
    final sp = await SharedPreferences.getInstance();
    final raw = sp.getString(_feedKey);
    final ts = sp.getString(_feedUpdatedKey);
    if (raw == null || raw.isEmpty) return (null, ts);
    try {
      return (ParentFeed.fromJson(jsonDecode(raw) as Map<String, dynamic>), ts);
    } catch (_) {
      return (null, ts);
    }
  }

  static Future<void> saveFeed(Map<String, dynamic> rawJson, String tsIso) async {
    final sp = await SharedPreferences.getInstance();
    await sp.setString(_feedKey, jsonEncode(rawJson));
    await sp.setString(_feedUpdatedKey, tsIso);
  }

  static Future<void> clearCachedFeed() async {
    final sp = await SharedPreferences.getInstance();
    await sp.remove(_feedKey);
    await sp.remove(_feedUpdatedKey);
  }

  static Future<int> estimateBytes() async {
    final sp = await SharedPreferences.getInstance();
    int total = 0;
    for (final k in [_feedKey, _draftsKey, _feedUpdatedKey]) {
      total += (sp.getString(k)?.length ?? 0);
    }
    return total;
  }

  static Future<bool> isOnboarded() async {
    final sp = await SharedPreferences.getInstance();
    return sp.getBool(_onboardedKey) ?? false;
  }

  static Future<void> markOnboarded() async {
    final sp = await SharedPreferences.getInstance();
    await sp.setBool(_onboardedKey, true);
  }

  static Future<String?> loadAppPin() async {
    final sp = await SharedPreferences.getInstance();
    return sp.getString(_pinKey);
  }

  static Future<void> saveAppPin(String? pin) async {
    final sp = await SharedPreferences.getInstance();
    if (pin == null || pin.isEmpty) {
      await sp.remove(_pinKey);
    } else {
      await sp.setString(_pinKey, pin);
    }
  }

  static Future<String?> loadSelectedChild() async {
    final sp = await SharedPreferences.getInstance();
    return sp.getString(_selectedChildKey);
  }

  static Future<void> saveSelectedChild(String? childId) async {
    final sp = await SharedPreferences.getInstance();
    if (childId == null || childId.isEmpty) {
      await sp.remove(_selectedChildKey);
    } else {
      await sp.setString(_selectedChildKey, childId);
    }
  }

  static Future<List<QueuedDraftMessage>> loadDrafts() async {
    final sp = await SharedPreferences.getInstance();
    final raw = sp.getString(_draftsKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List;
      return list
          .map((e) => QueuedDraftMessage.fromJson((e as Map).cast<String, dynamic>()))
          .toList();
    } catch (_) {
      return [];
    }
  }

  static Future<void> saveDrafts(List<QueuedDraftMessage> list) async {
    final sp = await SharedPreferences.getInstance();
    await sp.setString(_draftsKey, jsonEncode(list.map((e) => e.toJson()).toList()));
  }
}
