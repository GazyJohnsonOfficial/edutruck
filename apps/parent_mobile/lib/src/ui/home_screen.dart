import 'package:flutter/material.dart';
import '../models/parent_models.dart';
import '../widgets/child_switcher.dart';
import 'theme.dart';

class HomeScreen extends StatelessWidget {
  final ParentFeed feed;
  final String? selectedChildId;
  final bool masked;
  final bool isRefreshing;
  final String? lastUpdatedIso;
  final ValueChanged<String?> onSelectChild;
  final void Function(int tabIndex, [String? subTab]) onNavigate;
  final Future<void> Function() onRefresh;

  const HomeScreen({
    super.key,
    required this.feed,
    required this.selectedChildId,
    required this.masked,
    required this.isRefreshing,
    this.lastUpdatedIso,
    required this.onSelectChild,
    required this.onNavigate,
    required this.onRefresh,
  });

  @override
  Widget build(BuildContext context) {
    if (feed.children.isEmpty) {
      return RefreshIndicator(
        onRefresh: onRefresh,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 110),
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    statusPill('Verification Pending',
                        fg: EduColors.amberInk, bg: EduColors.amberTint),
                    const SizedBox(height: 14),
                    Text(
                      'Welcome, ${feed.profile.fullName.split(' ').first}',
                      style: Theme.of(context).textTheme.headlineMedium,
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Your Ghana mobile number is signed in. Once the school office verifies your link to your child, balances, daily attendance, report cards, and notices unlock automatically.',
                      style: TextStyle(fontSize: 13.5, color: EduColors.slate600, height: 1.45),
                    ),
                    if (feed.pendingLinks.isNotEmpty) ...[
                      const SizedBox(height: 16),
                      const Text('PENDING LINK REQUESTS',
                          style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: EduColors.slate500)),
                      const SizedBox(height: 8),
                      for (final pl in feed.pendingLinks)
                        Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          decoration: BoxDecoration(
                            color: EduColors.canvas,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text(pl.studentName,
                                    style: const TextStyle(fontWeight: FontWeight.w700)),
                              ),
                              statusPill(pl.status,
                                  fg: EduColors.amberInk, bg: EduColors.amberTint),
                            ],
                          ),
                        ),
                    ],
                    const SizedBox(height: 16),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: () => onNavigate(1, 'children'),
                        child: const Text('Request link to a child'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
    }

    final matchingChildren = selectedChildId == null
        ? feed.children
        : feed.children.where((c) => c.id == selectedChildId).toList();
    final visibleChildren =
        matchingChildren.isEmpty ? feed.children : matchingChildren;
    final focusChild = visibleChildren.first;
    final childIds = visibleChildren.map((c) => c.id).toSet();

    final balanceDue = visibleChildren.fold<int>(0, (s, c) => s + c.balancePesewas);
    final childBills = feed.bills.where((b) => childIds.contains(b.studentId)).toList();
    final openBillsCount = childBills.length;
    final dueDates = childBills.map((b) => b.dueOn).where((d) => d.isNotEmpty).toList()..sort();
    final nextDueOn = dueDates.isNotEmpty ? dueDates.first : '';
    final schoolCfg = feed.schools.firstOrNull;
    final showFees = schoolCfg?.enableFees ?? true;
    final showAttendance = schoolCfg?.enableAttendance ?? true;
    final showResults = schoolCfg?.enableResults ?? true;
    final showNotices = schoolCfg?.enableNotices ?? true;
    final showMessages = schoolCfg?.enableMessages ?? true;
    final showCalendar = schoolCfg?.enableCalendar ?? true;
    final pendingPayments = feed.payments
        .where((p) => childIds.contains(p.studentId) && p.status == 'pending')
        .toList();
    final pendingAmt = pendingPayments.fold<int>(0, (s, p) => s + p.amountPesewas);

    final todayStr = DateTime.now().toIso8601String().substring(0, 10);
    final todayAtt = feed.attendance
        .where((a) => childIds.contains(a.studentId) && a.date == todayStr)
        .firstOrNull;
    final latestCard =
        feed.reportCards.where((rc) => childIds.contains(rc.studentId)).firstOrNull;
    final unreadNotices = feed.notices.where((n) => !n.acknowledged).toList();
    final unsignedForm = feed.consentForms
        .where((f) => !visibleChildren.every((c) => f.signedStudents.contains(c.id)))
        .firstOrNull;
    final unreadMsgs =
        feed.messages.where((m) => m.status != 'closed' && m.replies.isNotEmpty).length;

    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
        children: [
          // Compact Child Switcher + Sync Icon Row
          Row(
            children: [
              Expanded(
                child: ChildSwitcherBar(
                  children: feed.children,
                  selectedId: selectedChildId,
                  onSelect: onSelectChild,
                ),
              ),
              const SizedBox(width: 8),
              InkWell(
                onTap: onRefresh,
                borderRadius: BorderRadius.circular(999),
                child: Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    shape: BoxShape.circle,
                    border: Border.all(color: EduColors.border),
                  ),
                  child: isRefreshing
                      ? const Padding(
                          padding: EdgeInsets.all(10),
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.refresh_rounded,
                          size: 18, color: EduColors.slate600),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),

          // Urgent Notice Banner
          if (showNotices && unreadNotices.isNotEmpty) ...[
            InkWell(
              onTap: () => onNavigate(3, 'notices'),
              borderRadius: BorderRadius.circular(20),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                decoration: BoxDecoration(
                  color: EduColors.roseTint,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: const Color(0x99FCA5A5)),
                ),
                child: Row(
                  children: [
                    const CircleAvatar(
                      radius: 18,
                      backgroundColor: Color(0x22B91C1C),
                      child: Icon(Icons.campaign_rounded,
                          size: 18, color: EduColors.roseInk),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'School notice · ${formatShortDate(unreadNotices.first.sentAt)}',
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: EduColors.roseInk,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            unreadNotices.first.subject,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: EduColors.obsidian,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right_rounded, color: EduColors.roseInk),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
          ],

          // Primary Hero Anchor: Obsidian School Fees Balance Card with Cobalt glow
          if (showFees) ...[
            Container(
              clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: EduColors.obsidian,
              borderRadius: BorderRadius.circular(26),
            ),
            child: Stack(
              children: [
                Positioned(
                  top: -45,
                  right: -35,
                  child: Container(
                    width: 165,
                    height: 165,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: RadialGradient(
                        colors: [
                          EduColors.cobalt.withValues(alpha: 0.38),
                          Colors.transparent,
                        ],
                      ),
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  selectedChildId == null && feed.children.length > 1
                                      ? 'Combined fees balance'
                                      : '${focusChild.fullName.split(' ').first}’s fees balance',
                                  style: const TextStyle(fontSize: 12, color: Colors.white70),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  formatGhs(balanceDue, masked: masked),
                                  style: const TextStyle(
                                    fontSize: 31,
                                    fontWeight: FontWeight.w800,
                                    color: Colors.white,
                                    fontFeatures: [FontFeature.tabularFigures()],
                                  ),
                                ),
                              ],
                            ),
                          ),
                          IconButton.filled(
                            style: IconButton.styleFrom(backgroundColor: Colors.white12),
                            onPressed: () => onNavigate(2, 'bills'),
                            icon: const Icon(Icons.north_east_rounded, color: Colors.white),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '$openBillsCount ${openBillsCount == 1 ? 'open bill' : 'open bills'}'
                        '${nextDueOn.isNotEmpty ? ' · Due ${formatShortDate(nextDueOn)}' : ''}'
                        ' · ${lastUpdatedIso != null ? 'Updated ${formatTimeShort(lastUpdatedIso!)}' : 'Live'}',
                        style: const TextStyle(fontSize: 11.5, color: Colors.white70),
                      ),
                      const SizedBox(height: 14),
                      const Divider(color: Colors.white12, height: 1),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              pendingAmt > 0
                                  ? 'Pending: ${formatGhs(pendingAmt, masked: masked)}'
                                  : 'MTN MoMo · Telecel · Card',
                              style: const TextStyle(fontSize: 11.5, color: Colors.white70),
                            ),
                          ),
                          FilledButton.icon(
                            style: FilledButton.styleFrom(
                              backgroundColor: EduColors.heritageGold,
                              foregroundColor: EduColors.obsidian,
                              minimumSize: const Size(0, 42),
                            ),
                            onPressed: () => onNavigate(2, 'pay'),
                            icon: const Icon(Icons.credit_card_rounded, size: 16),
                            label: const Text('Pay now'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
            ),
            const SizedBox(height: 14),
          ],

          // True 2-Column Glance Bento: Periwinkle Attendance + Unread Messages
          if (showAttendance || showMessages) ...[
            Row(
              children: [
                if (showAttendance)
                  Expanded(
                    child: InkWell(
                  onTap: () => onNavigate(1, 'attendance'),
                  borderRadius: BorderRadius.circular(22),
                  child: Container(
                    padding: const EdgeInsets.all(15),
                    constraints: const BoxConstraints(minHeight: 122),
                    decoration: BoxDecoration(
                      color: EduColors.periwinkle,
                      borderRadius: BorderRadius.circular(22),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '${focusChild.fullName.split(' ').first} · Today',
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w800,
                                  color: Color(0xFF1E3A8A),
                                ),
                              ),
                            ),
                            CircleAvatar(
                              radius: 15,
                              backgroundColor: Colors.white.withValues(alpha: 0.9),
                              child: Icon(
                                todayAtt?.status == 'absent'
                                    ? Icons.shield_outlined
                                    : todayAtt?.status == 'late'
                                        ? Icons.schedule_rounded
                                        : Icons.check_circle_outline_rounded,
                                size: 16,
                                color: EduColors.cobalt,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              todayAtt == null
                                  ? 'Pending'
                                  : todayAtt.status == 'late'
                                      ? 'Arrived late'
                                      : todayAtt.status == 'absent'
                                          ? 'Absent'
                                          : 'Present',
                              style: const TextStyle(
                                  fontSize: 18, fontWeight: FontWeight.w800),
                            ),
                            Text(
                              todayAtt != null ? todayAtt.recordedBy : 'Register pending',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  fontSize: 11, color: Color(0xCC1E3A8A)),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
                if (showAttendance && showMessages) const SizedBox(width: 12),
                if (showMessages)
                  Expanded(
                    child: InkWell(
                  onTap: () => onNavigate(3, 'messages'),
                  borderRadius: BorderRadius.circular(22),
                  child: Container(
                    padding: const EdgeInsets.all(15),
                    constraints: const BoxConstraints(minHeight: 122),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: EduColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text('Messages',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: EduColors.slate500,
                                )),
                            CircleAvatar(
                              radius: 15,
                              backgroundColor: const Color(0xFFEEF2FF),
                              child: const Icon(Icons.chat_bubble_outline_rounded,
                                  size: 15, color: EduColors.cobalt),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '$unreadMsgs unread',
                              style: const TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                            const Text('Teacher & office',
                                style:
                                    TextStyle(fontSize: 11, color: EduColors.slate500)),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
            const SizedBox(height: 14),
          ],

          // Published Report Card Highlight (Warm Heritage Gold Card)
          if (showResults) ...[
            Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: EduColors.heritageGold,
              borderRadius: BorderRadius.circular(24),
            ),
            child: latestCard != null
                ? Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const Icon(Icons.school_rounded,
                                    size: 15, color: EduColors.obsidian),
                                const SizedBox(width: 6),
                                Flexible(
                                  child: Text(
                                    '${latestCard.termName} Report Card · ${focusChild.fullName.split(' ').first}',
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w700,
                                      color: Color(0xBF111318),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.baseline,
                              textBaseline: TextBaseline.alphabetic,
                              children: [
                                Text(
                                  latestCard.isHeldForFees
                                      ? 'Fee Hold'
                                      : masked
                                          ? '••.••%'
                                          : '${latestCard.averageScore}%',
                                  style: const TextStyle(
                                    fontSize: 24,
                                    fontWeight: FontWeight.w800,
                                    color: EduColors.obsidian,
                                    fontFeatures: [FontFeature.tabularFigures()],
                                  ),
                                ),
                                if (latestCard.classRank != null &&
                                    !latestCard.isHeldForFees) ...[
                                  const SizedBox(width: 8),
                                  Text(
                                    'Rank #${latestCard.classRank}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: Color(0xCC111318),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ],
                        ),
                      ),
                      FilledButton.icon(
                        style: FilledButton.styleFrom(
                          backgroundColor: EduColors.obsidian,
                          foregroundColor: Colors.white,
                          minimumSize: const Size(0, 40),
                        ),
                        onPressed: () => onNavigate(1, 'results'),
                        icon: const Icon(Icons.north_east_rounded, size: 15),
                        label: const Text('View card'),
                      ),
                    ],
                  )
                : Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Report cards',
                                style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: Color(0xBF111318))),
                            Text('No published card for this term yet.',
                                style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w800,
                                    color: EduColors.obsidian)),
                          ],
                        ),
                      ),
                      FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: EduColors.obsidian,
                          minimumSize: const Size(0, 38),
                        ),
                        onPressed: () => onNavigate(1, 'results'),
                        child: const Text('Past terms'),
                      ),
                    ],
                  ),
            ),
            const SizedBox(height: 14),
          ],

          // Quick One-Thumb Actions (Always 4-Across)
          Row(
            children: [
              _quickTile('Pay', Icons.credit_card_rounded, const Color(0xFFEEF2FF),
                  EduColors.cobalt, () => onNavigate(2, 'pay')),
              const SizedBox(width: 8),
              _quickTile('Results', Icons.description_rounded, EduColors.amberTint,
                  EduColors.amberInk, () => onNavigate(1, 'results')),
              const SizedBox(width: 8),
              _quickTile('Register', Icons.verified_user_rounded, EduColors.sageTint,
                  EduColors.sageInk, () => onNavigate(1, 'attendance')),
              const SizedBox(width: 8),
              _quickTile('Message', Icons.chat_bubble_rounded, const Color(0xFFF3F5FA),
                  EduColors.obsidian, () => onNavigate(3, 'messages')),
            ],
          ),
          const SizedBox(height: 14),

          // Action Needed Strip
          if (unsignedForm != null || pendingPayments.isNotEmpty) ...[
            const Padding(
              padding: EdgeInsets.only(left: 4, bottom: 8),
              child: Text('ACTION NEEDED',
                  style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.7,
                      color: EduColors.slate500)),
            ),
            if (unsignedForm != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: EduColors.amberTint,
                      child: Icon(Icons.edit_document, color: EduColors.amberInk, size: 18),
                    ),
                    title: Text(unsignedForm.title,
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                    subtitle: const Text('Consent form signature needed'),
                    trailing: FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFFEEF2FF),
                        foregroundColor: EduColors.cobalt,
                        minimumSize: const Size(0, 34),
                      ),
                      onPressed: () => onNavigate(3, 'forms'),
                      child: const Text('Sign'),
                    ),
                  ),
                ),
              ),
            if (pendingPayments.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: Color(0xFFEEF2FF),
                      child: Icon(Icons.schedule_rounded, color: EduColors.cobalt, size: 18),
                    ),
                    title: Text('${formatGhs(pendingAmt, masked: masked)} pending',
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                    subtitle: const Text('Payment waiting school confirmation'),
                    trailing: TextButton(
                      onPressed: () => onNavigate(2, 'bills'),
                      child: const Text('Status'),
                    ),
                  ),
                ),
              ),
            const SizedBox(height: 6),
          ],

          // Latest Notices List
          if (showNotices) ...[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Padding(
                  padding: EdgeInsets.only(left: 4),
                  child: Text('Latest notices',
                      style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                ),
                TextButton(
                  onPressed: () => onNavigate(3, 'notices'),
                  child: const Text('See all'),
                ),
              ],
            ),
            Card(
              child: feed.notices.isEmpty
                  ? const Padding(
                      padding: EdgeInsets.all(16),
                      child: Text('No school notices published yet.',
                          style: TextStyle(fontSize: 12.5, color: EduColors.slate500)),
                    )
                  : Column(
                      children: [
                        for (final n in feed.notices.take(3))
                          ListTile(
                            onTap: () => onNavigate(3, 'notices'),
                            leading: CircleAvatar(
                              backgroundColor: const Color(0xFFF3F5FA),
                              child: Icon(Icons.notifications_none_rounded,
                                  size: 18,
                                  color: !n.acknowledged
                                      ? EduColors.cobalt
                                      : EduColors.obsidian),
                            ),
                            title: Text(n.subject,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                    fontWeight: FontWeight.w700, fontSize: 13.5)),
                            subtitle: Text('${n.senderName} · ${formatShortDate(n.sentAt)}',
                                style: const TextStyle(fontSize: 11.5)),
                            trailing: const Icon(Icons.chevron_right_rounded,
                                size: 18, color: EduColors.slate500),
                          ),
                      ],
                    ),
            ),
            const SizedBox(height: 12),
          ],

          // Upcoming Events List
          if (showCalendar && feed.events.isNotEmpty) ...[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Padding(
                  padding: EdgeInsets.only(left: 4),
                  child: Text('Upcoming events',
                      style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                ),
                TextButton(
                  onPressed: () => onNavigate(1, 'calendar'),
                  child: const Text('Calendar'),
                ),
              ],
            ),
            Card(
              child: Column(
                children: [
                  for (final ev in feed.events.take(3))
                    ListTile(
                      onTap: () => onNavigate(1, 'calendar'),
                      leading: const CircleAvatar(
                        backgroundColor: Color(0xFFEEF2FF),
                        child: Icon(Icons.calendar_today_rounded,
                            size: 17, color: EduColors.cobalt),
                      ),
                      title: Text(ev.title,
                          style: const TextStyle(
                              fontWeight: FontWeight.w700, fontSize: 13.5)),
                      subtitle: Text(formatShortDate(ev.eventDate),
                          style: const TextStyle(fontSize: 11.5)),
                      trailing: const Icon(Icons.chevron_right_rounded,
                          size: 18, color: EduColors.slate500),
                    ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _quickTile(
      String label, IconData icon, Color bg, Color fg, VoidCallback onTap) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          height: 70,
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: EduColors.border),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              CircleAvatar(
                radius: 16,
                backgroundColor: bg,
                child: Icon(icon, size: 16, color: fg),
              ),
              const SizedBox(height: 5),
              Text(label,
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
            ],
          ),
        ),
      ),
    );
  }
}
