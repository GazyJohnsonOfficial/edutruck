import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'src/config/app_config.dart';
import 'src/models/parent_models.dart';
import 'src/services/offline_cache.dart';
import 'src/ui/auth_onboarding_screen.dart';
import 'src/ui/parent_shell.dart';
import 'src/ui/splash_onboarding_screen.dart';
import 'src/ui/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  AppConfig.runtimeUrlOverride = await OfflineCache.loadServerUrl();
  final existingSession = await OfflineCache.loadSession();
  final doneOnboarded = await OfflineCache.isOnboarded();
  runApp(EduTrackParentApp(
    initialSession: existingSession,
    showLaunchInitially: !doneOnboarded || existingSession == null,
  ));
}

enum _SimDevice {
  iphone('iPhone 15', 390, 844, true),
  android('Android Pixel', 412, 892, false),
  compact('Compact 360', 360, 740, false);

  final String label;
  final double width;
  final double height;
  final bool hasNotchPill;
  const _SimDevice(this.label, this.width, this.height, this.hasNotchPill);
}

class EduTrackParentApp extends StatefulWidget {
  final ParentSession? initialSession;
  final bool showLaunchInitially;

  const EduTrackParentApp({
    super.key,
    this.initialSession,
    this.showLaunchInitially = true,
  });

  @override
  State<EduTrackParentApp> createState() => _EduTrackParentAppState();
}

class _EduTrackParentAppState extends State<EduTrackParentApp> {
  ParentSession? _session;
  late bool _showLaunchFlow;
  bool _darkChrome = true;
  _SimDevice _device = _SimDevice.iphone;
  int _launchKey = 0;

  @override
  void initState() {
    super.initState();
    _session = widget.initialSession;
    _showLaunchFlow = widget.showLaunchInitially;
    _darkChrome = widget.showLaunchInitially;
  }

  void _replayLaunch() {
    setState(() {
      _launchKey++;
      _showLaunchFlow = true;
      _darkChrome = true;
    });
  }

  @override
  Widget build(BuildContext context) {
    Widget activePage;
    if (_showLaunchFlow) {
      activePage = SplashOnboardingFlow(
        key: ValueKey('launch-$_launchKey'),
        onDarkSurfaceChange: (isDark) {
          if (_darkChrome != isDark && mounted) {
            setState(() => _darkChrome = isDark);
          }
        },
        onComplete: () => setState(() {
          _showLaunchFlow = false;
          _darkChrome = false;
        }),
        onSignIn: () => setState(() {
          _showLaunchFlow = false;
          _darkChrome = false;
        }),
      );
    } else if (_session == null) {
      activePage = AuthOnboardingScreen(
        key: const ValueKey('auth'),
        onAuthenticated: (sess) => setState(() {
          _session = sess;
          _darkChrome = false;
        }),
        onReplayTour: _replayLaunch,
      );
    } else {
      activePage = ParentShell(
        key: const ValueKey('shell'),
        onSignedOut: () => setState(() {
          _session = null;
          _darkChrome = false;
        }),
        onReplayIntro: _replayLaunch,
      );
    }

    final barBg = _darkChrome
        ? EduColors.obsidian
        : (_showLaunchFlow ? Colors.white : EduColors.canvas);
    final barFg = _darkChrome ? Colors.white : EduColors.obsidian;

    return MaterialApp(
      title: 'EduTrack Parent',
      debugShowCheckedModeBanner: false,
      theme: EduTheme.light(),
      builder: (context, child) {
        if (!kIsWeb || child == null) return child ?? const SizedBox.shrink();
        return LayoutBuilder(
          builder: (context, constraints) {
            if (constraints.maxWidth < 560) return child;

            final frameW = _device.width;
            final frameH = _device.height;
            final availH = (constraints.maxHeight - 92).clamp(400.0, 1200.0);
            final scale = availH < (frameH + 26) ? availH / (frameH + 26) : 1.0;

            return Container(
              decoration: const BoxDecoration(
                gradient: RadialGradient(
                  center: Alignment.topCenter,
                  radius: 1.4,
                  colors: [Color(0xFF1E293B), Color(0xFF090D16)],
                ),
              ),
              child: Column(
                children: [
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    alignment: WrapAlignment.center,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      const Padding(
                        padding: EdgeInsets.only(right: 6),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.smartphone, color: EduColors.heritageGold, size: 16),
                            SizedBox(width: 6),
                            Text(
                              'EduTrack Mobile Simulator',
                              style: TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                                fontSize: 13,
                                decoration: TextDecoration.none,
                              ),
                            ),
                          ],
                        ),
                      ),
                      for (final d in _SimDevice.values)
                        GestureDetector(
                          onTap: () => setState(() => _device = d),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                            decoration: BoxDecoration(
                              color: _device == d
                                  ? EduColors.heritageGold
                                  : const Color(0xFF1E293B),
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(
                                color: _device == d
                                    ? EduColors.heritageGold
                                    : const Color(0xFF334155),
                              ),
                            ),
                            child: Text(
                              d.label,
                              style: TextStyle(
                                color: _device == d
                                    ? EduColors.obsidian
                                    : const Color(0xFFCBD5E1),
                                fontWeight: FontWeight.w700,
                                fontSize: 11,
                                decoration: TextDecoration.none,
                              ),
                            ),
                          ),
                        ),
                      GestureDetector(
                        onTap: _replayLaunch,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(
                            color: EduColors.cobalt,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Text(
                            'Replay Intro',
                            style: TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.w700,
                              fontSize: 11,
                              decoration: TextDecoration.none,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Expanded(
                    child: Center(
                      child: Transform.scale(
                        scale: scale,
                        alignment: Alignment.center,
                        child: Container(
                          width: frameW + 24,
                          height: frameH + 24,
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: EduColors.obsidian,
                            borderRadius: BorderRadius.circular(48),
                            border: Border.all(color: const Color(0xFF475569), width: 3),
                            boxShadow: const [
                              BoxShadow(
                                color: Color(0x99000000),
                                blurRadius: 48,
                                offset: Offset(0, 22),
                              ),
                            ],
                          ),
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(36),
                            child: Container(
                              color: barBg,
                              child: Column(
                                children: [
                                  AnimatedContainer(
                                    duration: const Duration(milliseconds: 240),
                                    height: 36,
                                    padding: const EdgeInsets.symmetric(horizontal: 22),
                                    color: barBg,
                                    child: Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        Text(
                                          '9:41',
                                          style: TextStyle(
                                            color: barFg,
                                            fontWeight: FontWeight.w700,
                                            fontSize: 12,
                                            decoration: TextDecoration.none,
                                          ),
                                        ),
                                        if (_device.hasNotchPill)
                                          Container(
                                            width: 90,
                                            height: 22,
                                            decoration: BoxDecoration(
                                              color: const Color(0xFF0B0C10),
                                              borderRadius: BorderRadius.circular(999),
                                              border: _darkChrome
                                                  ? Border.all(color: Colors.white12)
                                                  : null,
                                            ),
                                          )
                                        else
                                          Container(
                                            width: 13,
                                            height: 13,
                                            decoration: BoxDecoration(
                                              color: const Color(0xFF0B0C10),
                                              shape: BoxShape.circle,
                                              border: Border.all(
                                                  color: Colors.white24, width: 1.5),
                                            ),
                                          ),
                                        Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            if (!_device.hasNotchPill)
                                              Padding(
                                                padding: const EdgeInsets.only(right: 4),
                                                child: Text(
                                                  '5G',
                                                  style: TextStyle(
                                                    color: barFg,
                                                    fontWeight: FontWeight.w800,
                                                    fontSize: 10,
                                                    decoration: TextDecoration.none,
                                                  ),
                                                ),
                                              ),
                                            Icon(Icons.signal_cellular_alt,
                                                size: 13, color: barFg),
                                            const SizedBox(width: 4),
                                            Icon(Icons.wifi, size: 13, color: barFg),
                                            const SizedBox(width: 4),
                                            Icon(Icons.battery_full,
                                                size: 14, color: barFg),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                  Expanded(
                                    child: MediaQuery(
                                      data: MediaQuery.of(context).copyWith(
                                        size: Size(frameW, frameH - 52),
                                        padding: EdgeInsets.zero,
                                        viewPadding: EdgeInsets.zero,
                                      ),
                                      child: child,
                                    ),
                                  ),
                                  AnimatedContainer(
                                    duration: const Duration(milliseconds: 240),
                                    height: 16,
                                    color: barBg,
                                    alignment: Alignment.center,
                                    child: Container(
                                      width: 112,
                                      height: 4,
                                      decoration: BoxDecoration(
                                        color: _darkChrome
                                            ? Colors.white30
                                            : const Color(0xFFCBD5E1),
                                        borderRadius: BorderRadius.circular(999),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Test Guardian Sign-In: +233 240000100 · Sandbox OTP shown in dev-stack log',
                    style: TextStyle(
                      color: Color(0xFF94A3B8),
                      fontSize: 11,
                      decoration: TextDecoration.none,
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
              ),
            );
          },
        );
      },
      home: AnimatedSwitcher(
        duration: const Duration(milliseconds: 280),
        child: activePage,
      ),
    );
  }
}
