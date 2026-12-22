import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:local_auth/local_auth.dart';
import '../models/parent_models.dart';
import '../services/offline_cache.dart';
import '../services/parent_api.dart';
import 'theme.dart';

class AuthOnboardingScreen extends StatefulWidget {
  final void Function(ParentSession session) onAuthenticated;
  final VoidCallback? onReplayTour;

  const AuthOnboardingScreen({
    super.key,
    required this.onAuthenticated,
    this.onReplayTour,
  });

  @override
  State<AuthOnboardingScreen> createState() => _AuthOnboardingScreenState();
}

enum _AuthStep { welcome, phone, otp, unrecognized }

class _AuthOnboardingScreenState extends State<AuthOnboardingScreen> {
  _AuthStep _step = _AuthStep.welcome;
  SchoolBrand _brand = const SchoolBrand(name: 'EduTrack School', phone: '', email: '');
  String _lang = 'en';

  final _phoneCtrl = TextEditingController();
  final _codeCtrl = TextEditingController();
  final _inqNameCtrl = TextEditingController();
  final _inqChildCtrl = TextEditingController();
  final _inqClassCtrl = TextEditingController();

  int _cooldown = 0;
  Timer? _timer;
  bool _busy = false;
  String _error = '';
  bool _inqSent = false;

  @override
  void initState() {
    super.initState();
    ParentApi.fetchSchoolBrand().then((b) {
      if (mounted) setState(() => _brand = b);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _phoneCtrl.dispose();
    _codeCtrl.dispose();
    _inqNameCtrl.dispose();
    _inqChildCtrl.dispose();
    _inqClassCtrl.dispose();
    super.dispose();
  }

  String _formatGhana9(String raw) {
    var clean = raw.replaceAll(RegExp(r'\D'), '');
    if (clean.startsWith('233')) clean = clean.substring(3);
    if (clean.startsWith('0')) clean = clean.substring(1);
    return clean.length > 9 ? clean.substring(0, 9) : clean;
  }

  String get _digits9 => _formatGhana9(_phoneCtrl.text);
  String get _fullE164 => '+233$_digits9';
  bool get _validPhone => RegExp(r'^[235]\d{8}$').hasMatch(_digits9);

  void _startCooldown(int seconds) {
    _timer?.cancel();
    setState(() => _cooldown = seconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted || _cooldown <= 1) {
        t.cancel();
        if (mounted) setState(() => _cooldown = 0);
      } else {
        setState(() => _cooldown -= 1);
      }
    });
  }

  Future<void> _sendOtp() async {
    if (!_validPhone) {
      setState(() => _error = 'Enter 9 digits after +233 (for example 24 000 0100).');
      return;
    }
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      final wait = await ParentApi.requestPhoneOtp(_fullE164);
      _startCooldown(wait);
      setState(() => _step = _AuthStep.otp);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyOtp() async {
    final cleaned = _codeCtrl.text.replaceAll(RegExp(r'\D'), '');
    if (cleaned.length != 6) {
      setState(() => _error = 'Enter the 6-digit verification code from your SMS.');
      return;
    }
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      final sess = await ParentApi.verifyPhoneOtp(_fullE164, cleaned);
      await OfflineCache.markOnboarded();
      widget.onAuthenticated(sess);
    } on ParentApiException catch (e) {
      if (e.code == 'number_not_recognised') {
        setState(() {
          _error = '';
          _step = _AuthStep.unrecognized;
        });
      } else {
        setState(() => _error = e.message);
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submitInquiry() async {
    if (_inqNameCtrl.text.trim().length < 2 || _inqChildCtrl.text.trim().length < 2) {
      setState(() => _error = 'Enter both your full name and your child\'s full name.');
      return;
    }
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      await ParentApi.rpc(
        'parent_submit_unrecognized_inquiry',
        params: {
          'p_phone': _fullE164,
          'p_guardian_name': _inqNameCtrl.text.trim(),
          'p_child_name': _inqChildCtrl.text.trim(),
          'p_class_name': _inqClassCtrl.text.trim().isEmpty
              ? null
              : _inqClassCtrl.text.trim(),
        },
        anonAllowed: true,
      );
      setState(() => _inqSent = true);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: LuminousBackdrop(
        child: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const SizedBox(height: 16),
                Center(
                  child: CircleAvatar(
                    radius: 30,
                    backgroundColor: EduColors.obsidian,
                    child: const Icon(Icons.school_rounded,
                        color: EduColors.heritageGold, size: 30),
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  _brand.name,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
                const SizedBox(height: 4),
                const Text(
                  'EduTrack Parent · Android & iOS',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 12.5, color: EduColors.slate500),
                ),
                const SizedBox(height: 24),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: _buildStepBody(context),
                  ),
                ),
                if (widget.onReplayTour != null) ...[
                  const SizedBox(height: 12),
                  TextButton(
                    onPressed: widget.onReplayTour,
                    child: const Text('View welcome tour',
                        style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: EduColors.cobalt)),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildStepBody(BuildContext context) {
    switch (_step) {
      case _AuthStep.welcome:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Follow school life & pay fees safely',
                style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 8),
            const Text(
              'No passwords to remember. Sign in using the Ghana (+233) phone number registered with the school office.',
              style: TextStyle(fontSize: 13, color: EduColors.slate600, height: 1.45),
            ),
            const SizedBox(height: 14),
            DropdownButtonFormField<String>(
              initialValue: _lang,
              decoration: const InputDecoration(labelText: 'Language / Kasahorow'),
              items: const [
                DropdownMenuItem(value: 'en', child: Text('English (Ghana)')),
                DropdownMenuItem(value: 'tw', child: Text('Twi (Akan)')),
                DropdownMenuItem(value: 'ga', child: Text('Ga')),
                DropdownMenuItem(value: 'ew', child: Text('Ewe')),
              ],
              onChanged: (v) => setState(() => _lang = v ?? 'en'),
            ),
            const SizedBox(height: 18),
            FilledButton(
              onPressed: () => setState(() => _step = _AuthStep.phone),
              child: const Text('Continue with Ghana number'),
            ),
            TextButton(
              onPressed: () => showDialog<void>(
                context: context,
                builder: (ctx) => AlertDialog(
                  title: Text('Help · ${_brand.name}'),
                  content: Text(
                    'Only Ghana (+233) numbers provisioned by the school office can sign in.\n\n'
                    '${_brand.phone.isNotEmpty ? 'Office phone: ${_brand.phone}\n' : ''}'
                    '${_brand.email.isNotEmpty ? 'Office email: ${_brand.email}\n\n' : ''}'
                    'If your phone number recently changed, tap "Number changed or not recognised?" on the next screen.',
                  ),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.pop(ctx),
                      child: const Text('Close'),
                    ),
                  ],
                ),
              ),
              child: const Text('Need help signing in?'),
            ),
          ],
        );

      case _AuthStep.phone:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextButton.icon(
              style: TextButton.styleFrom(alignment: Alignment.centerLeft),
              onPressed: () => setState(() {
                _error = '';
                _step = _AuthStep.welcome;
              }),
              icon: const Icon(Icons.arrow_back_rounded, size: 16),
              label: const Text('Back'),
            ),
            Text('Enter your phone number',
                style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 6),
            Text(
              'Must be the +233 number provisioned by ${_brand.name}.',
              style: const TextStyle(fontSize: 12.5, color: EduColors.slate500),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _phoneCtrl,
              keyboardType: TextInputType.phone,
              onChanged: (v) {
                final formatted = _formatGhana9(v);
                if (formatted != v) {
                  _phoneCtrl.value = TextEditingValue(
                    text: formatted,
                    selection: TextSelection.collapsed(offset: formatted.length),
                  );
                }
                setState(() => _error = '');
              },
              decoration: InputDecoration(
                prefixText: '+233 ',
                hintText: '24 000 0100',
                errorText: _error.isEmpty ? null : _error,
              ),
            ),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: _busy || !_validPhone ? null : _sendOtp,
              child: Text(_busy ? 'Sending SMS code…' : 'Send SMS code'),
            ),
            TextButton(
              onPressed: () => setState(() {
                _error = '';
                _step = _AuthStep.unrecognized;
              }),
              child: const Text('Number changed or not recognised?'),
            ),
          ],
        );

      case _AuthStep.otp:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextButton.icon(
              style: TextButton.styleFrom(alignment: Alignment.centerLeft),
              onPressed: () => setState(() {
                _codeCtrl.clear();
                _error = '';
                _step = _AuthStep.phone;
              }),
              icon: const Icon(Icons.arrow_back_rounded, size: 16),
              label: Text('Change number ($_fullE164)'),
            ),
            Text('Enter 6-digit SMS code',
                style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 6),
            Text(
              'If your number is on file with ${_brand.name}, a code has been sent to $_fullE164.',
              style: const TextStyle(fontSize: 12.5, color: EduColors.slate500),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _codeCtrl,
              keyboardType: TextInputType.number,
              autofillHints: const [AutofillHints.oneTimeCode],
              textInputAction: TextInputAction.done,
              onSubmitted: (_) {
                if (!_busy) _verifyOtp();
              },
              maxLength: 6,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontFamily: 'monospace',
                fontSize: 24,
                fontWeight: FontWeight.w800,
                letterSpacing: 6,
              ),
              onChanged: (_) => setState(() => _error = ''),
              decoration: InputDecoration(
                hintText: '000000',
                counterText: '',
                errorText: _error.isEmpty ? null : _error,
              ),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: _busy ? null : _verifyOtp,
              child: Text(_busy ? 'Verifying…' : 'Verify & sign in'),
            ),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                TextButton(
                  onPressed: _cooldown > 0 || _busy ? null : _sendOtp,
                  child: Text(_cooldown > 0
                      ? 'Resend in ${_cooldown}s'
                      : 'Resend code'),
                ),
                TextButton(
                  onPressed: () => setState(() {
                    _error = '';
                    _step = _AuthStep.unrecognized;
                  }),
                  child: const Text('Office help'),
                ),
              ],
            ),
          ],
        );

      case _AuthStep.unrecognized:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextButton.icon(
              style: TextButton.styleFrom(alignment: Alignment.centerLeft),
              onPressed: () => setState(() {
                _error = '';
                _codeCtrl.clear();
                _inqSent = false;
                _step = _AuthStep.phone;
              }),
              icon: const Icon(Icons.arrow_back_rounded, size: 16),
              label: const Text('Try another number'),
            ),
            Text('Number not recognised',
                style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 8),
            Text(
              'We could not confirm this number on ${_brand.name} records yet. Contact the school office ${_brand.phone.isNotEmpty ? '(${_brand.phone}) ' : ''}or leave details below.',
              style: const TextStyle(fontSize: 12.5, color: EduColors.slate600, height: 1.45),
            ),
            const SizedBox(height: 12),
            if (_inqSent)
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: EduColors.sageTint,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: const Text(
                  'Inquiry sent to school office. An administrator will verify and provision your number.',
                  style: TextStyle(
                      fontSize: 12.5,
                      color: EduColors.sageInk,
                      fontWeight: FontWeight.w700),
                ),
              )
            else ...[
              TextField(
                controller: _inqNameCtrl,
                decoration: const InputDecoration(hintText: 'Your full name'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _inqChildCtrl,
                decoration: const InputDecoration(hintText: "Child's full name"),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _inqClassCtrl,
                decoration: const InputDecoration(hintText: 'Class (optional)'),
              ),
              if (_error.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(_error,
                    style: const TextStyle(fontSize: 12, color: EduColors.roseInk)),
              ],
              const SizedBox(height: 12),
              FilledButton(
                onPressed: _busy || !_validPhone ? null : _submitInquiry,
                child: Text(_busy ? 'Sending…' : 'Send to School Office'),
              ),
            ],
          ],
        );
    }
  }
}

class AppLockScreen extends StatefulWidget {
  final String expectedPin;
  final VoidCallback onUnlocked;
  final VoidCallback onSignOut;

  const AppLockScreen({
    super.key,
    required this.expectedPin,
    required this.onUnlocked,
    required this.onSignOut,
  });

  @override
  State<AppLockScreen> createState() => _AppLockScreenState();
}

class _AppLockScreenState extends State<AppLockScreen> {
  final _pinCtrl = TextEditingController();
  final _localAuth = LocalAuthentication();
  bool _biometricAvailable = false;
  bool _authenticatingBio = false;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _checkBiometrics();
  }

  Future<void> _checkBiometrics() async {
    if (kIsWeb) return;
    try {
      final supported = await _localAuth.isDeviceSupported();
      final canCheck = await _localAuth.canCheckBiometrics;
      if (mounted && (supported || canCheck)) {
        setState(() => _biometricAvailable = true);
      }
    } catch (_) {
      // Ignore platforms without biometrics
    }
  }

  Future<void> _unlockWithBiometric() async {
    if (_authenticatingBio) return;
    setState(() {
      _authenticatingBio = true;
      _error = '';
    });
    try {
      final ok = await _localAuth.authenticate(
        localizedReason: 'Unlock EduTrack Parent to view fees and report cards',
        persistAcrossBackgrounding: true,
      );
      if (ok && mounted) {
        widget.onUnlocked();
        return;
      }
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Biometric check cancelled. Enter your 4-digit PIN.');
      }
    } finally {
      if (mounted) setState(() => _authenticatingBio = false);
    }
  }

  @override
  void dispose() {
    _pinCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: LuminousBackdrop(
        child: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(22),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const CircleAvatar(
                        radius: 26,
                        backgroundColor: EduColors.obsidian,
                        child: Icon(Icons.lock_rounded, color: EduColors.heritageGold),
                      ),
                      const SizedBox(height: 14),
                      Text('EduTrack Locked',
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 6),
                      const Text(
                        'Balances and report cards are hidden until unlocked with biometrics or your 4-digit PIN.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12.5, color: EduColors.slate500),
                      ),
                      const SizedBox(height: 16),
                      TextField(
                        controller: _pinCtrl,
                        obscureText: true,
                        maxLength: 4,
                        keyboardType: TextInputType.number,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                            fontSize: 24, fontWeight: FontWeight.w800, letterSpacing: 10),
                        onChanged: (v) {
                          if (v == widget.expectedPin) widget.onUnlocked();
                        },
                        decoration: InputDecoration(
                          hintText: '••••',
                          counterText: '',
                          errorText: _error.isEmpty ? null : _error,
                        ),
                      ),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: () {
                          if (_pinCtrl.text == widget.expectedPin) {
                            widget.onUnlocked();
                          } else {
                            setState(() => _error = 'Incorrect PIN.');
                          }
                        },
                        child: const Text('Unlock with PIN'),
                      ),
                      if (_biometricAvailable) ...[
                        const SizedBox(height: 8),
                        OutlinedButton.icon(
                          onPressed: _authenticatingBio ? null : _unlockWithBiometric,
                          icon: const Icon(Icons.fingerprint_rounded, size: 20),
                          label: Text(_authenticatingBio
                              ? 'Checking biometric…'
                              : 'Use Fingerprint / Face ID'),
                        ),
                      ],
                      TextButton(
                        onPressed: widget.onSignOut,
                        child: const Text('Sign out instead'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
