import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../config/app_config.dart';
import '../models/parent_models.dart';
import '../services/offline_cache.dart';
import '../services/parent_api.dart';
import '../services/pdf_export_service.dart';
import 'theme.dart';

class MoreScreen extends StatefulWidget {
  final ParentFeed feed;
  final String? selectedChildId;
  final bool masked;
  final bool offlinePreview;
  final VoidCallback onToggleMasked;
  final VoidCallback onToggleOfflinePreview;
  final VoidCallback onRefresh;
  final VoidCallback onSignedOut;
  final VoidCallback onLockNow;
  final VoidCallback onReplayIntro;

  const MoreScreen({
    super.key,
    required this.feed,
    required this.selectedChildId,
    required this.masked,
    required this.offlinePreview,
    required this.onToggleMasked,
    required this.onToggleOfflinePreview,
    required this.onRefresh,
    required this.onSignedOut,
    required this.onLockNow,
    required this.onReplayIntro,
  });

  @override
  State<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends State<MoreScreen> {
  String _section = 'menu'; // menu | letters | store | gate | notifications | security | help
  String _storeCategory = 'All';
  String _storeSearch = '';
  final Map<String, int> _basket = {};
  String _storePayMode = 'pay_on_pickup';
  final _storeNoteCtrl = TextEditingController();

  final _colNameCtrl = TextEditingController();
  final _colRelCtrl = TextEditingController();
  final _colPhoneCtrl = TextEditingController();
  final _colDatesCtrl = TextEditingController(text: 'Today only');
  final _colPhotoCtrl = TextEditingController();
  final _letterNoteCtrl = TextEditingController();
  final _pinCtrl = TextEditingController();
  final _urlCtrl = TextEditingController();
  String _letterType = 'enrolment_confirmation';
  String _status = '';
  int _cacheKb = 0;

  @override
  void initState() {
    super.initState();
    _loadInfo();
  }

  Future<void> _loadInfo() async {
    final bytes = await OfflineCache.estimateBytes();
    final url = await OfflineCache.loadServerUrl();
    if (mounted) {
      setState(() {
        _cacheKb = (bytes / 1024).round();
        _urlCtrl.text = url ?? AppConfig.baseUrl;
      });
    }
  }

  @override
  void dispose() {
    _storeNoteCtrl.dispose();
    _colNameCtrl.dispose();
    _colRelCtrl.dispose();
    _colPhoneCtrl.dispose();
    _colDatesCtrl.dispose();
    _colPhotoCtrl.dispose();
    _letterNoteCtrl.dispose();
    _pinCtrl.dispose();
    _urlCtrl.dispose();
    super.dispose();
  }

  String? get _schoolId =>
      widget.feed.profile.primarySchoolId ?? widget.feed.schools.firstOrNull?.id;
  String? get _childId =>
      widget.selectedChildId ?? widget.feed.children.firstOrNull?.id;

  Future<void> _savePrefs(ParentPreferences prefs) async {
    await ParentApi.rpc('parent_update_preferences', params: {
      'p_preferences': prefs.toJson(),
    });
    if (!mounted) return;
    setState(() => _status = 'Settings saved.');
    widget.onRefresh();
  }

  Widget _backHeader(String title, String subtitle) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            onTap: () => setState(() => _section = 'menu'),
            child: const Padding(
              padding: EdgeInsets.symmetric(vertical: 4),
              child: Text(
                '← Back to Account',
                style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: EduColors.cobalt),
              ),
            ),
          ),
          Text(title, style: Theme.of(context).textTheme.titleLarge),
          Text(subtitle,
              style: const TextStyle(fontSize: 12, color: EduColors.slate500)),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_section == 'letters') return _buildLetters(context);
    if (_section == 'store') return _buildStore(context);
    if (_section == 'gate') return _buildGate(context);
    if (_section == 'notifications') return _buildNotifications(context);
    if (_section == 'security') return _buildSecurity(context);
    if (_section == 'help') return _buildHelp(context);

    final prefs = widget.feed.preferences;
    final school = widget.feed.schools.firstOrNull;
    final schoolName = school?.name ?? 'EduTrack School';
    final initials = widget.feed.profile.fullName
        .split(RegExp(r'\s+'))
        .where((e) => e.isNotEmpty)
        .take(2)
        .map((e) => e[0].toUpperCase())
        .join();

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
      children: [
        // Flagship Obsidian Guardian Identity Card with ambient glows + Edit pill
        Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: EduColors.obsidian,
            borderRadius: BorderRadius.circular(26),
          ),
          child: Stack(
            children: [
              Positioned(
                top: -50,
                right: -40,
                child: Container(
                  width: 170,
                  height: 170,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(
                      colors: [
                        EduColors.cobalt.withValues(alpha: 0.34),
                        Colors.transparent,
                      ],
                    ),
                  ),
                ),
              ),
              Positioned(
                bottom: -55,
                left: -35,
                child: Container(
                  width: 130,
                  height: 130,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(
                      colors: [
                        EduColors.heritageGold.withValues(alpha: 0.16),
                        Colors.transparent,
                      ],
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Stack(
                          clipBehavior: Clip.none,
                          children: [
                            CircleAvatar(
                              radius: 28,
                              backgroundColor: EduColors.periwinkle,
                              child: Text(
                                initials.isEmpty ? 'PG' : initials,
                                style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 16,
                                    color: EduColors.obsidian),
                              ),
                            ),
                            Positioned(
                              bottom: -2,
                              right: -2,
                              child: Container(
                                width: 20,
                                height: 20,
                                decoration: BoxDecoration(
                                  color: EduColors.heritageGold,
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                      color: EduColors.obsidian, width: 2),
                                ),
                                child: const Icon(Icons.verified_rounded,
                                    size: 12, color: EduColors.obsidian),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('Verified Guardian',
                                  style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: EduColors.heritageGold)),
                              Text(widget.feed.profile.fullName,
                                  style: const TextStyle(
                                      fontSize: 17,
                                      fontWeight: FontWeight.w800,
                                      color: Colors.white)),
                              Text(schoolName,
                                  style: const TextStyle(
                                      fontSize: 12, color: Colors.white70)),
                            ],
                          ),
                        ),
                        InkWell(
                          onTap: () => _showEditDetailsModal(context),
                          borderRadius: BorderRadius.circular(999),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 12, vertical: 7),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(Icons.edit_rounded,
                                    size: 12, color: EduColors.heritageGold),
                                SizedBox(width: 5),
                                Text('Edit',
                                    style: TextStyle(
                                        color: Colors.white,
                                        fontWeight: FontWeight.w700,
                                        fontSize: 12)),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 14,
                      runSpacing: 4,
                      children: [
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.phone_outlined,
                                size: 12, color: Colors.white60),
                            const SizedBox(width: 5),
                            Text(widget.feed.profile.phone,
                                style: const TextStyle(
                                    fontSize: 11.5, color: Colors.white70)),
                          ],
                        ),
                        if (widget.feed.profile.email.isNotEmpty)
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.mail_outline_rounded,
                                  size: 12, color: Colors.white60),
                              const SizedBox(width: 5),
                              Text(widget.feed.profile.email,
                                  style: const TextStyle(
                                      fontSize: 11.5, color: Colors.white70)),
                            ],
                          ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    const Divider(color: Colors.white12, height: 1),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: _ProfileStatTile(
                              value: '${widget.feed.children.length}',
                              label: 'Children'),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _ProfileStatTile(
                              value: '${widget.feed.devices.length}',
                              label: 'Devices'),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _ProfileStatTile(
                            value: prefs.appLockEnabled ? 'On' : 'Off',
                            label: 'App Lock',
                            highlight: true,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        if (_status.isNotEmpty) ...[
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: EduColors.sageTint,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Text(_status,
                style: const TextStyle(
                    color: EduColors.sageInk,
                    fontSize: 12,
                    fontWeight: FontWeight.w700)),
          ),
        ],
        const SizedBox(height: 16),

        // Linked Children 2-Col Strip
        const Padding(
          padding: EdgeInsets.only(left: 4, bottom: 8),
          child: Text('LINKED CHILDREN',
              style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.7,
                  color: EduColors.slate500)),
        ),
        if (widget.feed.children.isEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Text(
                widget.feed.pendingLinks.isEmpty
                    ? 'No verified children linked yet.'
                    : '${widget.feed.pendingLinks.length} pending link verification request(s).',
                style: const TextStyle(fontSize: 12.5, color: EduColors.slate500),
              ),
            ),
          )
        else
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: 2.35,
            children: [
              for (final ch in widget.feed.children)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: EduColors.border),
                  ),
                  child: Row(
                    children: [
                      CircleAvatar(
                        radius: 17,
                        backgroundColor: EduColors.periwinkle,
                        child: Text(ch.initials,
                            style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: EduColors.obsidian)),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(ch.fullName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                    fontSize: 12, fontWeight: FontWeight.w800)),
                            Text('${ch.className} · Verified',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                    fontSize: 10.5, color: EduColors.slate500)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        const SizedBox(height: 16),

        // School Services Compact 3-Across Bento (Letters, Store, Gate Pass)
        const Padding(
          padding: EdgeInsets.only(left: 4, bottom: 8),
          child: Text('SCHOOL SERVICES',
              style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.7,
                  color: EduColors.slate500)),
        ),
        Row(
          children: [
            _bentoTile(
              icon: Icons.description_rounded,
              iconBg: EduColors.periwinkle,
              iconFg: const Color(0xFF1E3A8A),
              cardBg: Colors.white,
              borderColor: EduColors.border,
              title: 'Letters',
              sub: '${widget.feed.letterRequests.length} requests',
              onTap: () => setState(() => _section = 'letters'),
            ),
            if (widget.feed.schools.firstOrNull?.enableStore ?? true) ...[
              const SizedBox(width: 8),
              _bentoTile(
                icon: Icons.shopping_bag_rounded,
                iconBg: EduColors.heritageGold.withValues(alpha: 0.5),
                iconFg: EduColors.obsidian,
                cardBg: const Color(0xFFFEF9E7),
                borderColor: EduColors.heritageGold.withValues(alpha: 0.55),
                title: 'Store',
                sub: widget.feed.storeProducts.isNotEmpty
                    ? '${widget.feed.storeProducts.length} items'
                    : '${widget.feed.storeOrders.length} orders',
                onTap: () => setState(() => _section = 'store'),
              ),
            ],
            if (widget.feed.schools.firstOrNull?.enableGate ?? true) ...[
              const SizedBox(width: 8),
              _bentoTile(
                icon: Icons.verified_user_rounded,
                iconBg: EduColors.sageTint,
                iconFg: EduColors.sageInk,
                cardBg: Colors.white,
                borderColor: EduColors.border,
                title: 'Gate Pass',
                sub: '${widget.feed.collectors.length} listed',
                onTap: () => setState(() => _section = 'gate'),
              ),
            ],
          ],
        ),
        const SizedBox(height: 16),

        // Privacy & Data Switches
        const Padding(
          padding: EdgeInsets.only(left: 4, bottom: 8),
          child: Text('PRIVACY & DATA',
              style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.7,
                  color: EduColors.slate500)),
        ),
        Card(
          child: Column(
            children: [
              SwitchListTile(
                secondary: CircleAvatar(
                  radius: 18,
                  backgroundColor: const Color(0xFFEEF2FF),
                  child: Icon(
                      widget.masked ? Icons.visibility_off_rounded : Icons.visibility_rounded,
                      size: 18,
                      color: EduColors.cobalt),
                ),
                value: widget.masked,
                onChanged: (_) => widget.onToggleMasked(),
                title: const Text('Hide amounts & scores',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                subtitle: const Text('Privacy mask for shared phones',
                    style: TextStyle(fontSize: 11.5)),
              ),
              const Divider(height: 1),
              SwitchListTile(
                secondary: const CircleAvatar(
                  radius: 18,
                  backgroundColor: Color(0xFFF1F5F9),
                  child: Icon(Icons.smartphone_rounded,
                      size: 18, color: EduColors.obsidian),
                ),
                value: prefs.lowDataMode,
                onChanged: (v) => _savePrefs(prefs.copyWith(lowDataMode: v)),
                title: const Text('Low-data mode',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                subtitle: const Text('Monogram avatars & light downloads',
                    style: TextStyle(fontSize: 11.5)),
              ),
              const Divider(height: 1),
              SwitchListTile(
                secondary: CircleAvatar(
                  radius: 18,
                  backgroundColor: const Color(0xFFF1F5F9),
                  child: Icon(
                      widget.offlinePreview ? Icons.wifi_off_rounded : Icons.wifi_rounded,
                      size: 18,
                      color: widget.offlinePreview ? EduColors.amberInk : EduColors.obsidian),
                ),
                value: widget.offlinePreview,
                onChanged: (_) => widget.onToggleOfflinePreview(),
                title: const Text('Offline reading preview',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                subtitle: const Text('Test cached report cards & receipts',
                    style: TextStyle(fontSize: 11.5)),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const CircleAvatar(
                  radius: 18,
                  backgroundColor: Color(0xFFEEF2FF),
                  child: Icon(Icons.translate_rounded, size: 18, color: EduColors.cobalt),
                ),
                title: const Text('App language',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                subtitle: Text(
                  {'en': 'English (Ghana)', 'tw': 'Twi (Akan)', 'ga': 'Ga', 'ew': 'Ewe'}[prefs.language] ?? 'English (Ghana)',
                  style: const TextStyle(fontSize: 11.5),
                ),
                trailing: DropdownButton<String>(
                  value: ['en', 'tw', 'ga', 'ew'].contains(prefs.language) ? prefs.language : 'en',
                  underline: const SizedBox.shrink(),
                  items: const [
                    DropdownMenuItem(value: 'en', child: Text('English')),
                    DropdownMenuItem(value: 'tw', child: Text('Twi')),
                    DropdownMenuItem(value: 'ga', child: Text('Ga')),
                    DropdownMenuItem(value: 'ew', child: Text('Ewe')),
                  ],
                  onChanged: (v) {
                    if (v != null) _savePrefs(prefs.copyWith(language: v));
                  },
                ),
              ),
            ],
          ),
        ),
        if (kIsWeb) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: EduColors.periwinkle,
              borderRadius: BorderRadius.circular(20),
            ),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Install EduTrack on your phone',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: EduColors.obsidian)),
                SizedBox(height: 4),
                Text(
                  'Android Chrome: tap ⋮ Menu → Add to Home screen. iPhone Safari: tap Share → Add to Home Screen.',
                  style: TextStyle(fontSize: 11.5, color: EduColors.slate600),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 16),

        // Alerts & Security Subpage Navigation Rows
        const Padding(
          padding: EdgeInsets.only(left: 4, bottom: 8),
          child: Text('ALERTS & SECURITY',
              style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.7,
                  color: EduColors.slate500)),
        ),
        Card(
          child: Column(
            children: [
              _navRow(
                icon: Icons.notifications_none_rounded,
                title: 'Push alerts & quiet hours',
                sub: 'Quiet hours ${prefs.quietHoursStart} – ${prefs.quietHoursEnd}',
                onTap: () => setState(() => _section = 'notifications'),
              ),
              const Divider(height: 1),
              _navRow(
                icon: Icons.shield_outlined,
                title: 'App lock & signed-in devices',
                sub: '${prefs.appLockEnabled ? 'PIN Lock active' : 'App lock off'} · ${widget.feed.devices.length} devices',
                onTap: () => setState(() => _section = 'security'),
              ),
              const Divider(height: 1),
              _navRow(
                icon: Icons.help_outline_rounded,
                title: 'Help & school office',
                sub: school?.phone.isNotEmpty == true
                    ? school!.phone
                    : 'Contact school office',
                onTap: () => setState(() => _section = 'help'),
              ),
              const Divider(height: 1),
              _navRow(
                icon: Icons.explore_outlined,
                title: 'Replay welcome tour',
                sub: 'Preview splash, load & onboarding screens',
                onTap: widget.onReplayIntro,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),

        // Compact Lock & Sign Out Pair
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  backgroundColor: Colors.white,
                  minimumSize: const Size(0, 46),
                  shape: const StadiumBorder(),
                ),
                onPressed: widget.onLockNow,
                icon: const Icon(Icons.lock_rounded, size: 16),
                label: const Text('Lock app',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: EduColors.roseTint,
                  foregroundColor: EduColors.roseInk,
                  minimumSize: const Size(0, 46),
                ),
                onPressed: () async {
                  await ParentApi.signOut();
                  widget.onSignedOut();
                },
                icon: const Icon(Icons.logout_rounded, size: 16),
                label: const Text('Sign out',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        const Text(
          'EduTrack Parent · Mobile & Web Simulator · v1.0.0',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 11, color: EduColors.slate500),
        ),
      ],
    );
  }

  Widget _bentoTile({
    required IconData icon,
    required Color iconBg,
    required Color iconFg,
    required Color cardBg,
    required Color borderColor,
    required String title,
    required String sub,
    required VoidCallback onTap,
  }) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          padding: const EdgeInsets.all(13),
          decoration: BoxDecoration(
            color: cardBg,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: borderColor),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: iconBg,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(icon, size: 18, color: iconFg),
              ),
              const SizedBox(height: 10),
              Text(title,
                  style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                      color: EduColors.obsidian)),
              Text(sub,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 10.5, color: EduColors.slate500)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _navRow({
    required IconData icon,
    required String title,
    required String sub,
    required VoidCallback onTap,
  }) {
    return ListTile(
      onTap: onTap,
      leading: CircleAvatar(
        radius: 18,
        backgroundColor: const Color(0xFFF3F5FA),
        child: Icon(icon, size: 18, color: EduColors.obsidian),
      ),
      title: Text(title,
          style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
      subtitle: Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5)),
      trailing: const Icon(Icons.chevron_right_rounded, color: EduColors.slate500),
    );
  }

  Widget _buildLetters(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
      children: [
        _backHeader('Letters & documents', 'Request official school letters and track status'),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('Request a new letter',
                    style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _letterType,
                  decoration: const InputDecoration(labelText: 'Letter type'),
                  items: const [
                    DropdownMenuItem(
                        value: 'enrolment_confirmation',
                        child: Text('Confirmation of Enrolment')),
                    DropdownMenuItem(
                        value: 'introduction_letter',
                        child: Text('Introduction Letter')),
                    DropdownMenuItem(
                        value: 'attendance_letter',
                        child: Text('Attendance Letter')),
                  ],
                  onChanged: (v) =>
                      setState(() => _letterType = v ?? 'enrolment_confirmation'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _letterNoteCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Purpose / addressee (optional)',
                    hintText: 'e.g. Embassy visa or bank verification',
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: (_schoolId == null || _childId == null)
                      ? null
                      : () async {
                          await ParentApi.rpc('parent_request_letter', params: {
                            'p_school': _schoolId,
                            'p_student_id': _childId,
                            'p_letter_type': _letterType,
                            'p_note': _letterNoteCtrl.text.trim().isEmpty
                                ? null
                                : _letterNoteCtrl.text.trim(),
                          });
                          _letterNoteCtrl.clear();
                          setState(() => _status = 'Letter request sent to school office.');
                          widget.onRefresh();
                        },
                  child: const Text('Submit letter request'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        for (final lr in widget.feed.letterRequests)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(lr.letterType.replaceAll('_', ' ').toUpperCase(),
                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                        ),
                        statusPill(lr.status,
                            fg: lr.status == 'ready' ? EduColors.sageInk : EduColors.amberInk,
                            bg: lr.status == 'ready' ? EduColors.sageTint : EduColors.amberTint),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Requested ${formatShortDate(lr.createdAt)}'
                      '${lr.referenceNo.isNotEmpty ? ' · Ref: ${lr.referenceNo}' : ''}',
                      style: const TextStyle(fontSize: 11.5, color: EduColors.slate500),
                    ),
                    if (lr.status == 'ready') ...[
                      if (lr.bodyPreview.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Text(lr.bodyPreview,
                            maxLines: 3,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12.5, color: EduColors.slate600)),
                      ],
                      const SizedBox(height: 10),
                      OutlinedButton.icon(
                        onPressed: () {
                          final schoolName = widget.feed.schools.firstOrNull?.name ?? 'EduTrack School';
                          final childName = widget.feed.children
                                  .where((c) => c.id == lr.studentId)
                                  .firstOrNull
                                  ?.fullName ??
                              'Student';
                          PdfExportService.shareLetterPdf(
                            schoolName: schoolName,
                            childName: childName,
                            letter: lr,
                          );
                        },
                        icon: const Icon(Icons.picture_as_pdf_rounded, size: 16),
                        label: const Text('Download / Share PDF'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildStore(BuildContext context) {
    final products = widget.feed.storeProducts.where((p) {
      final matchesCat = _storeCategory == 'All' || p.category == _storeCategory;
      final matchesSearch = _storeSearch.trim().isEmpty ||
          p.name.toLowerCase().contains(_storeSearch.toLowerCase());
      return matchesCat && matchesSearch;
    }).toList();

    final basketLines = <(StoreProductItem, int)>[];
    int basketTotalPesewas = 0;
    for (final entry in _basket.entries) {
      if (entry.value <= 0) continue;
      final prod = widget.feed.storeProducts.where((p) => p.id == entry.key).firstOrNull;
      if (prod != null) {
        basketLines.add((prod, entry.value));
        basketTotalPesewas += prod.pricePesewas * entry.value;
      }
    }

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
      children: [
        _backHeader('School store', 'Order uniforms, books, and PE kits for campus pickup'),
        TextField(
          onChanged: (v) => setState(() => _storeSearch = v),
          decoration: const InputDecoration(
            hintText: 'Search school uniforms, workbooks, PE gear…',
            prefixIcon: Icon(Icons.search_rounded),
          ),
        ),
        const SizedBox(height: 10),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: ['All', 'Uniforms', 'Books', 'PE & Gear'].map((cat) {
              final active = _storeCategory == cat;
              return Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text(cat),
                  selected: active,
                  selectedColor: EduColors.obsidian,
                  labelStyle: TextStyle(
                      color: active ? Colors.white : EduColors.obsidian,
                      fontWeight: FontWeight.w700,
                      fontSize: 12),
                  onSelected: (_) => setState(() => _storeCategory = cat),
                ),
              );
            }).toList(),
          ),
        ),
        const SizedBox(height: 12),
        if (basketLines.isNotEmpty) ...[
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: EduColors.obsidian,
              borderRadius: BorderRadius.circular(24),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('YOUR BASKET',
                        style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: EduColors.heritageGold)),
                    Text(formatGhs(basketTotalPesewas, masked: widget.masked),
                        style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            color: Colors.white)),
                  ],
                ),
                const SizedBox(height: 8),
                for (final line in basketLines)
                  Text('${line.$2}× ${line.$1.name} · ${formatGhs(line.$1.pricePesewas * line.$2, masked: widget.masked)}',
                      style: const TextStyle(fontSize: 12, color: Colors.white70)),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  children: [
                    ('pay_on_pickup', 'Pay on Pickup'),
                    ('school_account', 'School Account Charge'),
                  ].map((m) {
                    final active = _storePayMode == m.$1;
                    return ChoiceChip(
                      label: Text(m.$2, style: const TextStyle(fontSize: 11.5)),
                      selected: active,
                      onSelected: (_) => setState(() => _storePayMode = m.$1),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Live MoMo / Card online checkout is on hold — choose Pay on Pickup or School Account.',
                  style: TextStyle(fontSize: 10.5, color: Colors.white60),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _storeNoteCtrl,
                  style: const TextStyle(color: Colors.white, fontSize: 13),
                  decoration: InputDecoration(
                    hintText: 'Size or pickup note (optional)',
                    hintStyle: const TextStyle(color: Colors.white54),
                    filled: true,
                    fillColor: Colors.white10,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: BorderSide.none,
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: EduColors.heritageGold,
                    foregroundColor: EduColors.obsidian,
                  ),
                  onPressed: (_schoolId == null || _childId == null)
                      ? null
                      : () async {
                          final itemsPayload = basketLines
                              .map((l) => {'productId': l.$1.id, 'qty': l.$2})
                              .toList();
                          final res = await ParentApi.rpc('parent_place_store_order', params: {
                            'p_school': _schoolId,
                            'p_student_id': _childId,
                            'p_items': itemsPayload,
                            'p_payment_mode': _storePayMode,
                            'p_note': _storeNoteCtrl.text.trim(),
                          }) as Map<String, dynamic>;
                          setState(() {
                            _basket.clear();
                            _storeNoteCtrl.clear();
                            _status = 'Store order ${res['orderNo']} placed for pickup.';
                          });
                          widget.onRefresh();
                        },
                  child: const Text('Place pickup order'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        if (products.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(18),
              child: Text('No store items match this filter.',
                  style: TextStyle(fontSize: 13, color: EduColors.slate500)),
            ),
          )
        else
          for (final p in products)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      const CircleAvatar(
                        backgroundColor: Color(0xFFFEF9E7),
                        child: Icon(Icons.shopping_bag_rounded, color: EduColors.obsidian, size: 18),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(p.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
                            Text('${p.category} · ${p.stockQty} in stock',
                                style: const TextStyle(fontSize: 11.5, color: EduColors.slate500)),
                            const SizedBox(height: 2),
                            Text(formatGhs(p.pricePesewas, masked: widget.masked),
                                style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    color: EduColors.cobalt,
                                    fontSize: 14)),
                          ],
                        ),
                      ),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton.filledTonal(
                            onPressed: (_basket[p.id] ?? 0) <= 0
                                ? null
                                : () => setState(() => _basket[p.id] = (_basket[p.id] ?? 1) - 1),
                            icon: const Icon(Icons.remove_rounded, size: 16),
                          ),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 6),
                            child: Text('${_basket[p.id] ?? 0}',
                                style: const TextStyle(fontWeight: FontWeight.w800)),
                          ),
                          IconButton.filledTonal(
                            onPressed: p.stockQty <= (_basket[p.id] ?? 0)
                                ? null
                                : () => setState(() => _basket[p.id] = (_basket[p.id] ?? 0) + 1),
                            icon: const Icon(Icons.add_rounded, size: 16),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
        if (widget.feed.storeOrders.isNotEmpty) ...[
          const SizedBox(height: 8),
          const Padding(
            padding: EdgeInsets.only(left: 4, bottom: 8),
            child: Text('MY STORE ORDERS',
                style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.7,
                    color: EduColors.slate500)),
          ),
          for (final ord in widget.feed.storeOrders)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text('${ord.orderNo} · ${ord.studentName}',
                              style: const TextStyle(fontWeight: FontWeight.w800)),
                          statusPill(ord.status,
                              fg: ord.status == 'ready' || ord.status == 'collected'
                                  ? EduColors.sageInk
                                  : EduColors.amberInk,
                              bg: ord.status == 'ready' || ord.status == 'collected'
                                  ? EduColors.sageTint
                                  : EduColors.amberTint),
                        ],
                      ),
                      const SizedBox(height: 4),
                      for (final li in ord.items)
                        Text('${li.qty}× ${li.productName}',
                            style: const TextStyle(fontSize: 12, color: EduColors.slate600)),
                      const SizedBox(height: 6),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            '${formatGhs(ord.totalPesewas, masked: widget.masked)} · ${ord.paymentMode.replaceAll('_', ' ')}',
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
                          ),
                          if (ord.status == 'placed')
                            TextButton(
                              onPressed: () async {
                                await ParentApi.rpc('parent_cancel_store_order', params: {
                                  'p_school': ord.schoolId,
                                  'p_order_id': ord.id,
                                });
                                setState(() => _status = 'Order ${ord.orderNo} cancelled.');
                                widget.onRefresh();
                              },
                              child: const Text('Cancel', style: TextStyle(color: EduColors.roseInk)),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ],
    );
  }

  Widget _buildGate(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
      children: [
        _backHeader('Gate & collector authorisation',
            'Collector approvals take effect only once approved by the school'),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('Authorise a collector',
                    style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 10),
                TextField(
                  controller: _colNameCtrl,
                  decoration: const InputDecoration(labelText: 'Collector full name'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _colRelCtrl,
                  decoration: const InputDecoration(labelText: 'Relationship (e.g. Aunt, Driver)'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _colPhoneCtrl,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: '+233 phone / ID note'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _colPhotoCtrl,
                  decoration: const InputDecoration(
                      labelText: 'Photo / Ghana Card ID description (optional)'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _colDatesCtrl,
                  decoration: const InputDecoration(labelText: 'Valid date(s)'),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: (_schoolId == null || _childId == null)
                      ? null
                      : () async {
                          if (_colNameCtrl.text.trim().isEmpty) return;
                          final today = DateTime.now().toIso8601String().substring(0, 10);
                          await ParentApi.rpc('parent_request_collector', params: {
                            'p_school': _schoolId,
                            'p_student_id': _childId,
                            'p_name': _colNameCtrl.text.trim(),
                            'p_relationship': _colRelCtrl.text.trim().isEmpty
                                ? 'Relative'
                                : _colRelCtrl.text.trim(),
                            'p_phone': _colPhoneCtrl.text.trim(),
                            'p_valid_from': today,
                            'p_valid_to': today,
                            'p_photo_note': _colPhotoCtrl.text.trim().isEmpty
                                ? null
                                : _colPhotoCtrl.text.trim(),
                          });
                          _colNameCtrl.clear();
                          _colRelCtrl.clear();
                          _colPhoneCtrl.clear();
                          _colPhotoCtrl.clear();
                          setState(() => _status = 'Collector sent for school gate approval.');
                          widget.onRefresh();
                        },
                  child: const Text('Send for school gate approval'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        for (final col in widget.feed.collectors)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Card(
              child: ListTile(
                contentPadding: const EdgeInsets.all(14),
                title: Text('${col.name} (${col.relationship})',
                    style: const TextStyle(fontWeight: FontWeight.w800)),
                subtitle: Text(
                  '${col.phone} · ${col.validFrom} to ${col.validTo}'
                  '${col.photoNote.isNotEmpty ? '\nID/Photo: ${col.photoNote}' : ''}',
                ),
                trailing: statusPill(col.status,
                    fg: col.status == 'approved' ? EduColors.sageInk : EduColors.amberInk,
                    bg: col.status == 'approved' ? EduColors.sageTint : EduColors.amberTint),
              ),
            ),
          ),
        if (widget.feed.pickupHistory.isNotEmpty) ...[
          const SizedBox(height: 6),
          const Padding(
            padding: EdgeInsets.only(left: 4, bottom: 8),
            child: Text('GATE PICKUP HISTORY',
                style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.7,
                    color: EduColors.slate500)),
          ),
          for (final pk in widget.feed.pickupHistory)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Card(
                child: ListTile(
                  contentPadding: const EdgeInsets.all(14),
                  leading: const CircleAvatar(
                    backgroundColor: EduColors.sageTint,
                    child: Icon(Icons.directions_walk_rounded, color: EduColors.sageInk),
                  ),
                  title: Text('${pk.studentName} · Collected by ${pk.collectorName}',
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                  subtitle: Text(
                    '${pk.relationship} · ${formatShortDate(pk.pickedUpAt)} · Verified by ${pk.verifiedBy}'
                    '${pk.gateNote.isNotEmpty ? '\n${pk.gateNote}' : ''}',
                    style: const TextStyle(fontSize: 11.5),
                  ),
                ),
              ),
            ),
        ],
      ],
    );
  }

  Widget _buildNotifications(BuildContext context) {
    final prefs = widget.feed.preferences;
    final items = <(String key, String label, String desc)>[
      ('absence', 'Child marked absent', 'Push alert + SMS fallback if push is off'),
      ('late', 'Child arrived late', 'Push alert when morning register closes'),
      ('results', 'Report card published', 'Push alert + SMS fallback'),
      ('fees_due', 'Fees due soon & overdue', 'Reminders before due date'),
      ('payment_success', 'Payment verified & receipt', 'Push + SMS confirmation'),
      ('notices', 'School & class notices', 'Non-urgent announcements'),
      ('messages', 'Replies from teachers & office', 'Push alert on staff reply'),
    ];
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
      children: [
        _backHeader('Notifications & quiet hours',
            'Lock screen summaries hide amounts and scores by default'),
        Card(
          child: Column(
            children: [
              for (final item in items) ...[
                SwitchListTile(
                  value: prefs.notifyPrefs[item.$1] ?? true,
                  onChanged: (v) {
                    final nextMap = Map<String, bool>.from(prefs.notifyPrefs);
                    nextMap[item.$1] = v;
                    _savePrefs(prefs.copyWith(notifyPrefs: nextMap));
                  },
                  title: Text(item.$2,
                      style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                  subtitle: Text(item.$3, style: const TextStyle(fontSize: 11.5)),
                ),
                const Divider(height: 1),
              ],
              SwitchListTile(
                value: prefs.hideAmountsWhenLocked,
                onChanged: (v) => _savePrefs(prefs.copyWith(hideAmountsWhenLocked: v)),
                title: const Text('Hide amounts & scores on lock screen',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                subtitle: const Text('Recommended for shared phones',
                    style: TextStyle(fontSize: 11.5)),
              ),
              const Divider(height: 1),
              ListTile(
                title: const Text('Quiet hours schedule',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                subtitle: Text('${prefs.quietHoursStart} – ${prefs.quietHoursEnd} (urgent safety notices break through)',
                    style: const TextStyle(fontSize: 11.5)),
                trailing: OutlinedButton(
                  onPressed: () async {
                    final start = await showTimePicker(
                      context: context,
                      initialTime: const TimeOfDay(hour: 21, minute: 0),
                      helpText: 'Quiet hours start',
                    );
                    if (start == null || !context.mounted) return;
                    final end = await showTimePicker(
                      context: context,
                      initialTime: const TimeOfDay(hour: 6, minute: 0),
                      helpText: 'Quiet hours end',
                    );
                    if (end == null) return;
                    String fmt(TimeOfDay t) =>
                        '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
                    await _savePrefs(prefs.copyWith(
                      quietHoursStart: fmt(start),
                      quietHoursEnd: fmt(end),
                    ));
                  },
                  child: const Text('Edit'),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: const Color(0xFFEFF2F7),
            borderRadius: BorderRadius.circular(18),
          ),
          child: const Text(
            'Required alerts (always on): SMS sign-in codes, new device sign-in alerts, and urgent school safety notices always deliver immediately even during quiet hours.',
            style: TextStyle(fontSize: 12, color: EduColors.slate600, height: 1.4),
          ),
        ),
      ],
    );
  }

  Widget _buildSecurity(BuildContext context) {
    final prefs = widget.feed.preferences;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
      children: [
        _backHeader('App lock, devices & privacy',
            'Protect your family’s school data on shared phones'),
        Card(
          child: Column(
            children: [
              SwitchListTile(
                value: prefs.appLockEnabled,
                onChanged: (v) => _savePrefs(prefs.copyWith(appLockEnabled: v)),
                title: const Text('App PIN & biometric lock',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                subtitle: Text('Locks after ${prefs.inactivityMinutes} mins of inactivity',
                    style: const TextStyle(fontSize: 11.5)),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                child: Wrap(
                  spacing: 8,
                  children: [1, 5, 15, 30].map((m) {
                    final selected = prefs.inactivityMinutes == m;
                    return ChoiceChip(
                      label: Text('${m}m', style: const TextStyle(fontSize: 11.5)),
                      selected: selected,
                      onSelected: (_) =>
                          _savePrefs(prefs.copyWith(inactivityMinutes: m)),
                    );
                  }).toList(),
                ),
              ),
              const Divider(height: 1),
              Padding(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _pinCtrl,
                        maxLength: 4,
                        obscureText: true,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                            hintText: 'Set 4-digit PIN', counterText: ''),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton(
                      onPressed: () async {
                        final clean = _pinCtrl.text.replaceAll(RegExp(r'\D'), '');
                        if (clean.length != 4) return;
                        await OfflineCache.saveAppPin(clean);
                        _pinCtrl.clear();
                        await _savePrefs(prefs.copyWith(appLockEnabled: true));
                      },
                      child: const Text('Save PIN'),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1),
              ListTile(
                title: const Text('Phone number changes',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                subtitle: Text(
                  '${widget.feed.profile.phone} · Contact the school office for an identity-checked number change.',
                  style: const TextStyle(fontSize: 11.5),
                ),
              ),
              const Divider(height: 1),
              ListTile(
                title: Text('Saved offline cache ($_cacheKb KB)',
                    style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                trailing: OutlinedButton(
                  onPressed: () async {
                    await OfflineCache.clearCachedFeed();
                    await _loadInfo();
                    setState(() => _status = 'Offline cache cleared.');
                  },
                  child: const Text('Clear cache'),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Signed-in devices',
                        style: Theme.of(context).textTheme.titleMedium),
                    if (widget.feed.devices.length > 1)
                      TextButton(
                        onPressed: () async {
                          await ParentApi.rpc('parent_signout_device',
                              params: {'p_device_id': null});
                          await ParentApi.signOut();
                          widget.onSignedOut();
                        },
                        child: const Text('Sign out all',
                            style: TextStyle(color: EduColors.roseInk)),
                      ),
                  ],
                ),
                for (final d in widget.feed.devices)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(d.deviceLabel,
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                    subtitle: Text('Active ${formatShortDate(d.lastActiveAt)}'),
                    trailing: TextButton(
                      onPressed: () async {
                        await ParentApi.rpc('parent_signout_device',
                            params: {'p_device_id': d.id});
                        widget.onRefresh();
                      },
                      child: const Text('Revoke',
                          style: TextStyle(color: EduColors.roseInk)),
                    ),
                  ),
                const Divider(height: 18),
                TextField(
                  controller: _urlCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Server URL (Wi-Fi LAN override)',
                  ),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: () async {
                    AppConfig.runtimeUrlOverride = _urlCtrl.text.trim();
                    await OfflineCache.saveServerUrl(_urlCtrl.text.trim());
                    setState(() => _status = 'Server URL updated to ${AppConfig.baseUrl}');
                  },
                  child: const Text('Save server URL'),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildHelp(BuildContext context) {
    final school = widget.feed.schools.firstOrNull;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
      children: [
        _backHeader('Help & contact school', school?.name ?? 'EduTrack School'),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('School office contact',
                    style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                Text('Office hours: ${school?.officeHours ?? 'Mon–Fri · 8:00 AM – 4:00 PM'}',
                    style: const TextStyle(fontSize: 12, color: EduColors.cobalt, fontWeight: FontWeight.w700)),
                if (school?.address.isNotEmpty == true)
                  Text(school!.address, style: const TextStyle(fontSize: 12.5)),
                if (school?.phone.isNotEmpty == true)
                  InkWell(
                    onTap: () {
                      final phone = school?.phone ?? '';
                      Clipboard.setData(ClipboardData(text: phone));
                      setState(() => _status = 'Office phone copied: $phone');
                    },
                    child: Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text('Phone: ${school?.phone ?? ''} (tap to copy)',
                          style: const TextStyle(
                              fontSize: 13, fontWeight: FontWeight.w700)),
                    ),
                  ),
                if (school?.email.isNotEmpty == true)
                  Text('Email: ${school!.email}',
                      style: const TextStyle(fontSize: 12.5)),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: () => _showReportModal(context),
                  child: const Text('Report a problem in the app'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: const Padding(
            padding: EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Quick guides', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                SizedBox(height: 8),
                Text('Why did my fee balance not change after paying?',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                Text(
                  'A payment stays marked Pending until Mobile Money or your bank confirms to the school. Tap “Check verification status” in Fees — never pay twice for a pending transaction.',
                  style: TextStyle(fontSize: 12, color: EduColors.slate600),
                ),
                SizedBox(height: 10),
                Text('What if I lose my phone or change my SIM?',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                Text(
                  'Call or visit the school office. After an identity check, the school updates your provisioned +233 number and revokes the old device at once.',
                  style: TextStyle(fontSize: 12, color: EduColors.slate600),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  void _showEditDetailsModal(BuildContext context) {
    String field = 'Email address';
    final valCtrl = TextEditingController();
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Request profile update',
                style: Theme.of(ctx).textTheme.titleLarge),
            const SizedBox(height: 4),
            const Text(
              'Phone number changes require an identity check at the school office.',
              style: TextStyle(fontSize: 12, color: EduColors.slate500),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: field,
              items: const [
                DropdownMenuItem(value: 'Email address', child: Text('Email address')),
                DropdownMenuItem(value: 'Home address', child: Text('Home address')),
                DropdownMenuItem(
                    value: 'Guardian name spelling',
                    child: Text('Guardian name spelling')),
              ],
              onChanged: (v) => field = v ?? 'Email address',
            ),
            const SizedBox(height: 8),
            TextField(
              controller: valCtrl,
              decoration: const InputDecoration(hintText: 'Enter updated detail…'),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () async {
                if (valCtrl.text.trim().isEmpty || _schoolId == null) return;
                await ParentApi.rpc('parent_send_message', params: {
                  'p_school': _schoolId,
                  'p_student_id': _childId,
                  'p_subject': 'Profile Update Request: $field',
                  'p_body': 'Please update $field to: ${valCtrl.text.trim()}',
                });
                if (ctx.mounted) Navigator.pop(ctx);
                setState(() => _status = 'Update request sent to school office.');
                widget.onRefresh();
              },
              child: const Text('Submit update request'),
            ),
          ],
        ),
      ),
    );
  }

  void _showReportModal(BuildContext context) {
    String screen = 'Fees & Payments';
    final noteCtrl = TextEditingController();
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Report a problem', style: Theme.of(ctx).textTheme.titleLarge),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: screen,
              items: const [
                DropdownMenuItem(value: 'Fees & Payments', child: Text('Fees & Payments')),
                DropdownMenuItem(
                    value: 'Results & Report Cards',
                    child: Text('Results & Report Cards')),
                DropdownMenuItem(value: 'Attendance', child: Text('Attendance')),
                DropdownMenuItem(
                    value: 'Notices & Messages', child: Text('Notices & Messages')),
              ],
              onChanged: (v) => screen = v ?? 'Fees & Payments',
            ),
            const SizedBox(height: 8),
            TextField(
              controller: noteCtrl,
              maxLines: 3,
              decoration: const InputDecoration(hintText: 'Describe the issue…'),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () async {
                if (noteCtrl.text.trim().isEmpty || _schoolId == null) return;
                await ParentApi.rpc('parent_send_message', params: {
                  'p_school': _schoolId,
                  'p_student_id': _childId,
                  'p_subject': 'App Issue Report: $screen',
                  'p_body': noteCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                setState(() => _status = 'Issue report sent to school support.');
                widget.onRefresh();
              },
              child: const Text('Send report'),
            ),
          ],
        ),
      ),
    );
  }
}

class _ProfileStatTile extends StatelessWidget {
  final String value;
  final String label;
  final bool highlight;

  const _ProfileStatTile({
    required this.value,
    required this.label,
    this.highlight = false,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 8),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w800,
              color: highlight ? EduColors.heritageGold : Colors.white,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
          const SizedBox(height: 2),
          Text(label, style: const TextStyle(fontSize: 10.5, color: Colors.white70)),
        ],
      ),
    );
  }
}
