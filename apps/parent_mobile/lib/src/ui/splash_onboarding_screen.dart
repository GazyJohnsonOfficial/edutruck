import 'dart:async';
import 'package:flutter/material.dart';
import '../models/parent_models.dart';
import '../services/parent_api.dart';
import 'theme.dart';

enum LaunchPhase { splash, loading, onboarding }

class SplashOnboardingFlow extends StatefulWidget {
  final VoidCallback onComplete;
  final VoidCallback onSignIn;
  final ValueChanged<bool>? onDarkSurfaceChange;

  const SplashOnboardingFlow({
    super.key,
    required this.onComplete,
    required this.onSignIn,
    this.onDarkSurfaceChange,
  });

  @override
  State<SplashOnboardingFlow> createState() => _SplashOnboardingFlowState();
}

class _SplashOnboardingFlowState extends State<SplashOnboardingFlow> {
  LaunchPhase _phase = LaunchPhase.splash;
  double _loadProgress = 0.16;
  int _slideIndex = 0;
  String _schoolName = 'EduTrack School';
  final PageController _pageController = PageController();
  Timer? _splashTimer;
  Timer? _loadTimer;

  static const _loadCaptions = [
    'Verifying guardian access…',
    'Syncing school & class register…',
    'Preparing balances & report cards…',
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      widget.onDarkSurfaceChange?.call(true);
    });
    ParentApi.fetchSchoolBrand().then((SchoolBrand b) {
      if (mounted && b.name.isNotEmpty) setState(() => _schoolName = b.name);
    });
    _splashTimer = Timer(const Duration(milliseconds: 1600), _startLoadingPhase);
  }

  void _startLoadingPhase() {
    if (!mounted || _phase != LaunchPhase.splash) return;
    widget.onDarkSurfaceChange?.call(false);
    setState(() {
      _phase = LaunchPhase.loading;
      _loadProgress = 0.16;
    });

    _loadTimer = Timer.periodic(const Duration(milliseconds: 95), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      setState(() {
        _loadProgress = (_loadProgress + 0.11).clamp(0.0, 1.0);
      });
      if (_loadProgress >= 1.0) {
        timer.cancel();
        Future<void>.delayed(const Duration(milliseconds: 260), () {
          if (mounted) {
            widget.onDarkSurfaceChange?.call(false);
            setState(() => _phase = LaunchPhase.onboarding);
          }
        });
      }
    });
  }

  @override
  void dispose() {
    _splashTimer?.cancel();
    _loadTimer?.cancel();
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 300),
      switchInCurve: Curves.easeOutCubic,
      switchOutCurve: Curves.easeInCubic,
      child: switch (_phase) {
        LaunchPhase.splash => _buildSplash(context),
        LaunchPhase.loading => _buildLoadScreen(context),
        LaunchPhase.onboarding => _buildOnboarding(context),
      },
    );
  }

  Widget _buildTopBar({
    required bool dark,
    String? trailingLabel,
    required VoidCallback onDotTap,
  }) {
    final fg = dark ? Colors.white : EduColors.obsidian;
    final barAccent = dark ? EduColors.heritageGold : EduColors.cobalt;

    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Row(
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'e',
                  style: TextStyle(
                    fontSize: 22,
                    height: 0.9,
                    fontWeight: FontWeight.w900,
                    color: fg,
                  ),
                ),
                const SizedBox(height: 2),
                Container(
                  width: 12,
                  height: 2.5,
                  decoration: BoxDecoration(
                    color: barAccent,
                    borderRadius: BorderRadius.circular(99),
                  ),
                ),
              ],
            ),
            const SizedBox(width: 8),
            Text(
              'EduTrack',
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: fg.withValues(alpha: 0.92),
              ),
            ),
          ],
        ),
        Row(
          children: [
            if (trailingLabel != null)
              TextButton(
                onPressed: onDotTap,
                child: Text(
                  trailingLabel,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: dark ? Colors.white70 : EduColors.slate500,
                  ),
                ),
              ),
            IconButton(
              onPressed: onDotTap,
              tooltip: 'Continue',
              icon: SizedBox(
                width: 16,
                height: 16,
                child: Wrap(
                  spacing: 4,
                  runSpacing: 4,
                  children: List.generate(
                    4,
                    (_) => Container(
                      width: 5.5,
                      height: 5.5,
                      decoration: BoxDecoration(
                        color: fg,
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildReferencePager({
    required int activeIndex,
    required bool dark,
    required double fillFactor,
    ValueChanged<int>? onSelect,
  }) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: List.generate(3, (idx) {
        final active = idx == activeIndex;
        return GestureDetector(
          onTap: onSelect != null ? () => onSelect(idx) : null,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 260),
            margin: const EdgeInsets.symmetric(horizontal: 5),
            width: active ? 54 : 8,
            height: 8.5,
            decoration: BoxDecoration(
              color: active
                  ? (dark ? Colors.white24 : EduColors.obsidian)
                  : (dark ? Colors.white70 : EduColors.obsidian),
              borderRadius: BorderRadius.circular(999),
            ),
            child: active
                ? Align(
                    alignment: Alignment.centerLeft,
                    child: FractionallySizedBox(
                      widthFactor: fillFactor.clamp(0.15, 1.0),
                      child: Container(
                        decoration: BoxDecoration(
                          color: dark ? EduColors.heritageGold : EduColors.cobalt,
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                    ),
                  )
                : null,
          ),
        );
      }),
    );
  }

  Widget _buildSplash(BuildContext context) {
    return Scaffold(
      key: const ValueKey('splash'),
      backgroundColor: EduColors.obsidian,
      body: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _startLoadingPhase,
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 16, 24, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _buildTopBar(dark: true, onDotTap: _startLoadingPhase),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _schoolName.toUpperCase(),
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 1.4,
                        color: EduColors.heritageGold,
                      ),
                    ),
                    const SizedBox(height: 10),
                    const Text(
                      'Your child’s school life, clearly in your hands.',
                      style: TextStyle(
                        fontSize: 32,
                        fontWeight: FontWeight.w800,
                        color: Colors.white,
                        height: 1.08,
                        letterSpacing: -0.6,
                      ),
                    ),
                    const SizedBox(height: 26),
                    SizedBox(
                      height: 160,
                      width: double.infinity,
                      child: CustomPaint(
                        painter: _DarkPuzzleGridPainter(highlightColor: EduColors.heritageGold),
                      ),
                    ),
                  ],
                ),
                Column(
                  children: [
                    _buildReferencePager(activeIndex: 0, dark: true, fillFactor: 0.72),
                    const SizedBox(height: 10),
                    const Text(
                      'Starting EduTrack securely…',
                      style: TextStyle(fontSize: 11.5, color: Colors.white54),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildLoadScreen(BuildContext context) {
    final stepIdx = _loadProgress < 0.38
        ? 0
        : _loadProgress < 0.76
            ? 1
            : 2;

    return Scaffold(
      key: const ValueKey('loading'),
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 16, 24, 24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _buildTopBar(
                dark: false,
                onDotTap: () => setState(() => _phase = LaunchPhase.onboarding),
              ),
              Column(
                children: [
                  SizedBox(
                    height: 160,
                    width: 240,
                    child: CustomPaint(
                      painter: _EditorialSchoolBoxPainter(progress: _loadProgress),
                    ),
                  ),
                  const SizedBox(height: 20),
                  Text(
                    'Connecting your school',
                    style: Theme.of(context).textTheme.headlineMedium,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _loadCaptions[stepIdx],
                    style: const TextStyle(fontSize: 13, color: EduColors.slate500),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 20),
                  SizedBox(
                    width: 240,
                    child: Column(
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Flexible(
                              child: Text(
                                _schoolName,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: EduColors.slate500,
                                ),
                              ),
                            ),
                            Text(
                              '${(_loadProgress * 100).round()}%',
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                                color: EduColors.cobalt,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(999),
                          child: LinearProgressIndicator(
                            value: _loadProgress,
                            minHeight: 9,
                            backgroundColor: EduColors.obsidian,
                            valueColor: const AlwaysStoppedAnimation(EduColors.cobalt),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              Column(
                children: [
                  _buildReferencePager(
                    activeIndex: 1,
                    dark: false,
                    fillFactor: _loadProgress,
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'Verified guardian sync · Offline cache ready',
                    style: TextStyle(fontSize: 11, color: EduColors.slate500),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildOnboarding(BuildContext context) {
    final isDark = _slideIndex == 2;

    return AnimatedContainer(
      key: const ValueKey('onboarding'),
      duration: const Duration(milliseconds: 300),
      color: isDark ? EduColors.obsidian : Colors.white,
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 16, 24, 20),
            child: Column(
              children: [
                _buildTopBar(
                  dark: isDark,
                  trailingLabel: 'Skip',
                  onDotTap: widget.onComplete,
                ),
                Expanded(
                  child: PageView(
                    controller: _pageController,
                    onPageChanged: (idx) {
                      setState(() => _slideIndex = idx);
                      widget.onDarkSurfaceChange?.call(idx == 2);
                    },
                    children: [
                      Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          SizedBox(
                            height: 190,
                            width: 260,
                            child: CustomPaint(
                              painter: _EditorialSchoolBoxPainter(progress: 1.0),
                            ),
                          ),
                          const SizedBox(height: 22),
                          const Text(
                            'Attendance & Results',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w800,
                              color: EduColors.obsidian,
                            ),
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'Follow daily morning check-ins, open published term report cards, and switch between verified children in one tap.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 13,
                              color: EduColors.slate600,
                              height: 1.5,
                            ),
                          ),
                        ],
                      ),
                      Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          SizedBox(
                            height: 190,
                            width: 260,
                            child: CustomPaint(
                              painter: _EditorialFeeShieldPainter(),
                            ),
                          ),
                          const SizedBox(height: 22),
                          const Text(
                            'Fees & Instant Receipts',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w800,
                              color: EduColors.obsidian,
                            ),
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'Check balances in GH₵, pay securely with MTN MoMo, Telecel Cash or card, and keep verified QR receipts ready offline.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 13,
                              color: EduColors.slate600,
                              height: 1.5,
                            ),
                          ),
                        ],
                      ),
                      Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Stay close to every school moment!',
                            style: TextStyle(
                              fontSize: 30,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                              height: 1.08,
                              letterSpacing: -0.6,
                            ),
                          ),
                          const SizedBox(height: 22),
                          SizedBox(
                            height: 155,
                            width: double.infinity,
                            child: CustomPaint(
                              painter: _DarkPuzzleGridPainter(highlightColor: EduColors.cobalt),
                            ),
                          ),
                          const SizedBox(height: 16),
                          Text(
                            'Instant safety alerts, direct teacher messages, and private lock-screen figures for $_schoolName.',
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: Colors.white70,
                              height: 1.45,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                _buildReferencePager(
                  activeIndex: _slideIndex,
                  dark: isDark,
                  fillFactor: _slideIndex == 0
                      ? 0.5
                      : _slideIndex == 1
                          ? 0.65
                          : 1.0,
                  onSelect: (idx) {
                    _pageController.animateToPage(
                      idx,
                      duration: const Duration(milliseconds: 300),
                      curve: Curves.easeOutCubic,
                    );
                  },
                ),
                const SizedBox(height: 14),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: isDark ? EduColors.heritageGold : EduColors.obsidian,
                      foregroundColor: isDark ? EduColors.obsidian : Colors.white,
                    ),
                    onPressed: () {
                      if (isDark) {
                        widget.onComplete();
                      } else {
                        _pageController.nextPage(
                          duration: const Duration(milliseconds: 300),
                          curve: Curves.easeOutCubic,
                        );
                      }
                    },
                    child: Text(isDark ? 'Get Started' : 'Continue'),
                  ),
                ),
                const SizedBox(height: 6),
                TextButton(
                  onPressed: widget.onSignIn,
                  child: Text(
                    'Sign in with verified +233 number',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: isDark ? Colors.white70 : EduColors.cobalt,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _EditorialSchoolBoxPainter extends CustomPainter {
  final double progress;
  _EditorialSchoolBoxPainter({required this.progress});

  @override
  void paint(Canvas canvas, Size size) {
    final stroke = Paint()
      ..color = EduColors.obsidian
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final fillBlack = Paint()..color = EduColors.obsidian;
    final fillCobalt = Paint()..color = EduColors.cobalt;
    final fillGold = Paint()..color = EduColors.heritageGold;

    final baseY = size.height * 0.76;
    final tri = Path()
      ..moveTo(size.width * 0.56, baseY)
      ..lineTo(size.width * 0.80, baseY)
      ..lineTo(size.width * 0.68, baseY + 30)
      ..close();
    canvas.drawPath(tri, fillCobalt);
    canvas.drawLine(Offset(14, baseY), Offset(size.width - 6, baseY), stroke);

    final lift = (1.0 - progress) * 14;
    final tileRect = Rect.fromLTWH(size.width * 0.36, baseY - 104 + lift, 84, 62);
    canvas.drawRRect(
      RRect.fromRectAndRadius(tileRect, const Radius.circular(8)),
      Paint()..color = Colors.white,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(tileRect, const Radius.circular(8)),
      stroke,
    );
    final checkPaint = Paint()
      ..color = EduColors.cobalt
      ..style = PaintingStyle.stroke
      ..strokeWidth = 5.5
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(
      Path()
        ..moveTo(tileRect.left + 22, tileRect.top + 32)
        ..lineTo(tileRect.left + 35, tileRect.top + 45)
        ..lineTo(tileRect.left + 62, tileRect.top + 18),
      checkPaint,
    );

    final boxRect = Rect.fromLTWH(size.width * 0.14, baseY - 58, size.width * 0.56, 58);
    canvas.drawRect(boxRect, Paint()..color = Colors.white);
    canvas.drawRect(boxRect, stroke);

    final sidePath = Path()
      ..moveTo(boxRect.right, boxRect.top)
      ..lineTo(boxRect.right + 20, boxRect.top - 12)
      ..lineTo(boxRect.right + 20, boxRect.bottom - 12)
      ..lineTo(boxRect.right, boxRect.bottom)
      ..close();
    canvas.drawPath(sidePath, fillBlack);

    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(boxRect.left + 16, boxRect.top + 16, 26, 26),
        const Radius.circular(6),
      ),
      fillCobalt,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(boxRect.left + 52, boxRect.top + 18, 62, 5),
        const Radius.circular(3),
      ),
      fillBlack,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(boxRect.left + 52, boxRect.top + 31, 44, 5),
        const Radius.circular(3),
      ),
      fillGold,
    );
  }

  @override
  bool shouldRepaint(covariant _EditorialSchoolBoxPainter oldDelegate) =>
      oldDelegate.progress != progress;
}

class _EditorialFeeShieldPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final stroke = Paint()
      ..color = EduColors.obsidian
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2
      ..strokeCap = StrokeCap.round;

    final baseY = size.height * 0.80;
    canvas.drawPath(
      Path()
        ..moveTo(size.width * 0.22, baseY)
        ..lineTo(size.width * 0.46, baseY)
        ..lineTo(size.width * 0.34, baseY + 30)
        ..close(),
      Paint()..color = EduColors.heritageGold,
    );
    canvas.drawLine(Offset(20, baseY), Offset(size.width - 20, baseY), stroke);

    final pieceRect = Rect.fromLTWH(size.width * 0.32, size.height * 0.14, 110, 96);
    canvas.drawRRect(
      RRect.fromRectAndRadius(pieceRect, const Radius.circular(14)),
      Paint()..color = EduColors.cobalt,
    );
    canvas.drawCircle(
      Offset(pieceRect.center.dx, pieceRect.center.dy),
      26,
      Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3,
    );
    canvas.drawCircle(
      Offset(pieceRect.right - 16, pieceRect.top + 18),
      9,
      Paint()..color = EduColors.heritageGold,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _DarkPuzzleGridPainter extends CustomPainter {
  final Color highlightColor;
  _DarkPuzzleGridPainter({required this.highlightColor});

  @override
  void paint(Canvas canvas, Size size) {
    const cols = 3;
    const rows = 2;
    final cellW = (size.width - 16) / cols;
    final cellH = (size.height - 16) / rows;
    const originX = 8.0;
    const originY = 8.0;

    final whiteStroke = Paint()
      ..color = Colors.white70
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;

    final cobaltStroke = Paint()
      ..color = EduColors.cobalt
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.7;

    for (int r = 0; r < rows; r++) {
      for (int c = 0; c < cols; c++) {
        final rect = Rect.fromLTWH(
          originX + c * cellW,
          originY + r * cellH,
          cellW,
          cellH,
        );
        if (r == 0 && c == 2) {
          canvas.drawRect(rect, Paint()..color = highlightColor);
        } else {
          canvas.drawRect(
            rect,
            (r == 0 && c == 1) || (r == 1 && c == 2) ? cobaltStroke : whiteStroke,
          );
        }
      }
    }

    final wavePaint = Paint()
      ..color = EduColors.cobalt
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(
      Path()
        ..moveTo(originX + 10, originY + cellH * 0.5)
        ..lineTo(originX + 20, originY + cellH * 0.72)
        ..lineTo(originX + 30, originY + cellH * 0.5)
        ..lineTo(originX + 40, originY + cellH * 0.72)
        ..lineTo(originX + 50, originY + cellH * 0.5),
      wavePaint,
    );
  }

  @override
  bool shouldRepaint(covariant _DarkPuzzleGridPainter oldDelegate) =>
      oldDelegate.highlightColor != highlightColor;
}
