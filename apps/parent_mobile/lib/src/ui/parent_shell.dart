import 'dart:async';
import 'package:flutter/material.dart';
import '../models/parent_models.dart';
import '../services/app_strings.dart';
import '../services/offline_cache.dart';
import '../services/parent_api.dart';
import '../widgets/floating_dock.dart';
import 'auth_onboarding_screen.dart';
import 'fees_screen.dart';
import 'home_screen.dart';
import 'inbox_screen.dart';
import 'more_screen.dart';
import 'school_screen.dart';
import 'theme.dart';

class ParentShell extends StatefulWidget {
  final VoidCallback onSignedOut;
  final VoidCallback onReplayIntro;

  const ParentShell({
    super.key,
    required this.onSignedOut,
    required this.onReplayIntro,
  });

  @override
  State<ParentShell> createState() => _ParentShellState();
}

class _ParentShellState extends State<ParentShell> with WidgetsBindingObserver {
  ParentFeed? _feed;
  String? _lastUpdated;
  bool _loading = true;
  bool _offline = false;
  int _tab = 0; // 0: Home, 1: School, 2: Fees, 3: Inbox, 4: More
  String _subTab = '';
  String? _selectedChildId;
  bool _masked = false;
  bool _offlinePreview = false;
  bool _locked = false;
  String? _savedPin;
  VoidCallback? _unsubRealtime;
  Timer? _inactivityTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    _savedPin = await OfflineCache.loadAppPin();
    _selectedChildId = await OfflineCache.loadSelectedChild();
    final (cached, ts) = await OfflineCache.loadFeed();
    if (cached != null && mounted) {
      final validChildId =
          _selectedChildId != null && cached.children.any((c) => c.id == _selectedChildId)
              ? _selectedChildId
              : null;
      if (validChildId != _selectedChildId) {
        OfflineCache.saveSelectedChild(null);
      }
      setState(() {
        _feed = cached;
        _lastUpdated = ts;
        _selectedChildId = validChildId;
        _loading = false;
      });
    }
    await _loadLive();
    _unsubRealtime = await ParentApi.subscribeRealtime(_loadLive);
  }

  Future<void> _loadLive() async {
    try {
      await ParentApi.flushOfflineDrafts();
      final live = await ParentApi.fetchFeed();
      if (!mounted) return;
      final validChildId =
          _selectedChildId != null && live.children.any((c) => c.id == _selectedChildId)
              ? _selectedChildId
              : null;
      if (validChildId != _selectedChildId) {
        OfflineCache.saveSelectedChild(null);
      }
      setState(() {
        _feed = live;
        _lastUpdated = DateTime.now().toIso8601String();
        _selectedChildId = validChildId;
        _offline = false;
        _loading = false;
      });
      _resetInactivityTimer();
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _offline = true;
        _loading = false;
      });
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused || state == AppLifecycleState.hidden) {
      final shouldMask = _feed?.preferences.hideAmountsWhenLocked == true;
      final hasPin = _savedPin != null && _savedPin!.isNotEmpty;
      if (shouldMask || hasPin) {
        setState(() {
          if (shouldMask) _masked = true;
          if (hasPin) _locked = true;
        });
      }
    }
  }

  void _resetInactivityTimer() {
    _inactivityTimer?.cancel();
    final enabled = _feed?.preferences.appLockEnabled == true;
    final hasPin = _savedPin != null && _savedPin!.isNotEmpty;
    if (!enabled || !hasPin || _locked) return;
    final mins = (_feed?.preferences.inactivityMinutes ?? 5).clamp(1, 60);
    _inactivityTimer = Timer(Duration(minutes: mins), () {
      if (!mounted) return;
      setState(() {
        if (_feed?.preferences.hideAmountsWhenLocked == true) _masked = true;
        _locked = true;
      });
    });
  }

  @override
  void dispose() {
    _inactivityTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    _unsubRealtime?.call();
    super.dispose();
  }

  String _pageTitle(AppStrings s) {
    switch (_tab) {
      case 0:
        return s.home;
      case 1:
        return s.school;
      case 2:
        return s.fees;
      case 3:
        return s.inbox;
      default:
        return s.account;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_locked && _savedPin != null && _savedPin!.isNotEmpty) {
      return AppLockScreen(
        expectedPin: _savedPin!,
        onUnlocked: () => setState(() => _locked = false),
        onSignOut: () async {
          await ParentApi.signOut();
          widget.onSignedOut();
        },
      );
    }

    if (_loading && _feed == null) {
      return const Scaffold(
        body: LuminousBackdrop(
          child: Center(child: CircularProgressIndicator()),
        ),
      );
    }

    final feed = _feed;
    if (feed == null) {
      return Scaffold(
        body: LuminousBackdrop(
          child: Center(
            child: FilledButton(
              onPressed: _loadLive,
              child: const Text('Retry connection'),
            ),
          ),
        ),
      );
    }

    final strings = AppStrings.of(feed.preferences.language);
    final activeSchool = feed.schools.isNotEmpty ? feed.schools.first : null;
    final schoolName = activeSchool?.name ?? 'EduTrack School';
    final platformBanner = feed.platformControls.globalPaused
        ? (feed.platformControls.pauseMessage.isNotEmpty
            ? feed.platformControls.pauseMessage
            : 'EduTrack mobile access is temporarily paused for scheduled maintenance.')
        : (activeSchool != null &&
                (activeSchool.paused ||
                    activeSchool.schoolStatus == 'suspended' ||
                    activeSchool.schoolStatus == 'read_only'))
            ? (activeSchool.pauseBanner.isNotEmpty
                ? activeSchool.pauseBanner
                : '${activeSchool.name} portal is currently in ${activeSchool.schoolStatus.replaceAll('_', '-')} mode.')
            : null;
    final firstName = feed.profile.fullName.split(' ').first;
    final initials = feed.profile.fullName
        .split(RegExp(r'\s+'))
        .where((e) => e.isNotEmpty)
        .take(2)
        .map((e) => e[0].toUpperCase())
        .join();
    final unreadCount = feed.notices.where((n) => !n.acknowledged).length;

    return Listener(
      behavior: HitTestBehavior.translucent,
      onPointerDown: (_) => _resetInactivityTimer(),
      child: Scaffold(
        extendBody: true,
      body: LuminousBackdrop(
        child: SafeArea(
          bottom: false,
          child: Column(
            children: [
              // Compact native header
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 20,
                      backgroundColor: EduColors.periwinkle,
                      child: Text(
                        initials.isEmpty ? 'PG' : initials,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          color: EduColors.obsidian,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: _tab == 0
                            ? [
                                Text(
                                  '${strings.home} · $schoolName',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    color: EduColors.slate500,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                Text(
                                  firstName,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 17,
                                    fontWeight: FontWeight.w800,
                                    color: EduColors.obsidian,
                                  ),
                                ),
                              ]
                            : [
                                Text(
                                  _pageTitle(strings),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w800,
                                    color: EduColors.obsidian,
                                  ),
                                ),
                              ],
                      ),
                    ),
                    IconButton.filledTonal(
                      style: IconButton.styleFrom(
                        backgroundColor: Colors.white.withValues(alpha: 0.9),
                      ),
                      tooltip: _masked ? 'Show figures' : 'Hide figures',
                      onPressed: () => setState(() => _masked = !_masked),
                      icon: Icon(
                        _masked ? Icons.visibility_off_rounded : Icons.visibility_rounded,
                        size: 20,
                        color: EduColors.obsidian,
                      ),
                    ),
                    const SizedBox(width: 6),
                    IconButton.filledTonal(
                      style: IconButton.styleFrom(
                        backgroundColor: Colors.white.withValues(alpha: 0.9),
                      ),
                      tooltip: 'Inbox notifications',
                      onPressed: () => setState(() {
                        _tab = 3;
                        _subTab = 'notices';
                      }),
                      icon: Badge(
                        isLabelVisible: unreadCount > 0,
                        label: Text('$unreadCount'),
                        child: const Icon(
                          Icons.notifications_none_rounded,
                          size: 21,
                          color: EduColors.obsidian,
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              if (platformBanner != null)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.fromLTRB(16, 4, 16, 4),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: EduColors.roseTint,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: EduColors.roseInk.withValues(alpha: 0.3)),
                  ),
                  child: Text(
                    platformBanner,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: EduColors.roseInk,
                    ),
                  ),
                ),

              if (_offline || _offlinePreview)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.fromLTRB(16, 4, 16, 4),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                  decoration: BoxDecoration(
                    color: EduColors.amberTint,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Text(
                    'Offline · Showing cached report cards, receipts & schedules (${formatTimeShort(_lastUpdated ?? '')})',
                    style: const TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                      color: EduColors.amberInk,
                    ),
                  ),
                ),

              Expanded(
                child: IndexedStack(
                  index: _tab,
                  children: [
                    HomeScreen(
                      feed: feed,
                      selectedChildId: _selectedChildId,
                      masked: _masked,
                      isRefreshing: _loading,
                      lastUpdatedIso: _lastUpdated,
                      onSelectChild: (id) {
                        OfflineCache.saveSelectedChild(id);
                        setState(() => _selectedChildId = id);
                      },
                      onNavigate: (t, [s]) => setState(() {
                        _tab = t;
                        if (s != null) _subTab = s;
                      }),
                      onRefresh: _loadLive,
                    ),
                    SchoolScreen(
                      feed: feed,
                      selectedChildId: _selectedChildId,
                      initialSubTab: _subTab,
                      masked: _masked,
                      onSelectChild: (id) {
                        OfflineCache.saveSelectedChild(id);
                        setState(() => _selectedChildId = id);
                      },
                      onRefresh: _loadLive,
                      onNavigate: (t, [s]) => setState(() {
                        _tab = t;
                        if (s != null) _subTab = s;
                      }),
                    ),
                    FeesScreen(
                      feed: feed,
                      selectedChildId: _selectedChildId,
                      initialSubTab: _subTab,
                      masked: _masked,
                      onSelectChild: (id) {
                        OfflineCache.saveSelectedChild(id);
                        setState(() => _selectedChildId = id);
                      },
                      onRefresh: _loadLive,
                      onAskAccountant: () => setState(() {
                        _tab = 3;
                        _subTab = 'messages';
                      }),
                    ),
                    InboxScreen(
                      feed: feed,
                      selectedChildId: _selectedChildId,
                      initialSubTab: _subTab,
                      onRefresh: _loadLive,
                    ),
                    MoreScreen(
                      feed: feed,
                      selectedChildId: _selectedChildId,
                      masked: _masked,
                      offlinePreview: _offlinePreview,
                      onToggleMasked: () => setState(() => _masked = !_masked),
                      onToggleOfflinePreview: () =>
                          setState(() => _offlinePreview = !_offlinePreview),
                      onRefresh: _loadLive,
                      onSignedOut: widget.onSignedOut,
                      onLockNow: () async {
                        _savedPin = await OfflineCache.loadAppPin();
                        if (!context.mounted) return;
                        if (_savedPin == null || _savedPin!.isEmpty) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Set a 4-digit App Lock PIN first.')),
                          );
                        } else {
                          setState(() => _locked = true);
                        }
                      },
                      onReplayIntro: widget.onReplayIntro,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
      bottomNavigationBar: FloatingObsidianDock(
        activeIndex: _tab,
        unreadInbox: unreadCount,
        labels: [strings.home, strings.school, strings.fees, strings.inbox, strings.account],
        onSelect: (idx) => setState(() => _tab = idx),
      ),
      ),
    );
  }
}
