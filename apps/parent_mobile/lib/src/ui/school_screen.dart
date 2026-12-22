import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/parent_models.dart';
import '../services/parent_api.dart';
import '../services/pdf_export_service.dart';
import '../widgets/child_switcher.dart';
import 'theme.dart';

class SchoolScreen extends StatefulWidget {
  final ParentFeed feed;
  final String? selectedChildId;
  final String initialSubTab;
  final bool masked;
  final ValueChanged<String?> onSelectChild;
  final VoidCallback onRefresh;
  final void Function(int tabIndex, [String? subTab]) onNavigate;

  const SchoolScreen({
    super.key,
    required this.feed,
    required this.selectedChildId,
    required this.initialSubTab,
    required this.masked,
    required this.onSelectChild,
    required this.onRefresh,
    required this.onNavigate,
  });

  @override
  State<SchoolScreen> createState() => _SchoolScreenState();
}

class _SchoolScreenState extends State<SchoolScreen> {
  int _segment = 0; // 0: Attendance, 1: Results, 2: Children, 3: Calendar
  int _selectedDayIdx = 0;
  bool _monthView = false;
  DateTime _calendarMonth = DateTime(DateTime.now().year, DateTime.now().month, 1);
  final _linkNameCtrl = TextEditingController();
  final _linkClassCtrl = TextEditingController();
  final _meetDateCtrl = TextEditingController();
  final _meetReasonCtrl = TextEditingController();
  String _feedback = '';

  @override
  void initState() {
    super.initState();
    _syncSubTab(widget.initialSubTab);
  }

  @override
  void didUpdateWidget(covariant SchoolScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialSubTab != oldWidget.initialSubTab) {
      _syncSubTab(widget.initialSubTab);
    }
  }

  void _syncSubTab(String sub) {
    if (sub == 'attendance') _segment = 0;
    if (sub == 'results') _segment = 1;
    if (sub == 'children') _segment = 2;
    if (sub == 'calendar') _segment = 3;
  }

  @override
  void dispose() {
    _linkNameCtrl.dispose();
    _linkClassCtrl.dispose();
    _meetDateCtrl.dispose();
    _meetReasonCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final children = widget.feed.children;
    final focusChild = widget.selectedChildId == null
        ? children.firstOrNull
        : children.where((c) => c.id == widget.selectedChildId).firstOrNull ?? children.firstOrNull;
    final schoolName =
        widget.feed.schools.isNotEmpty ? widget.feed.schools.first.name : 'EduTrack School';
    final schoolId =
        widget.feed.profile.primarySchoolId ?? widget.feed.schools.firstOrNull?.id;

    final attList = focusChild == null
        ? <AttendanceRecordItem>[]
        : widget.feed.attendance.where((a) => a.studentId == focusChild.id).toList();
    final presentDays = attList.where((a) => a.status == 'present').length;
    final lateDays = attList.where((a) => a.status == 'late').length;
    final absentDays = attList.where((a) => a.status == 'absent').length;
    final excusedDays = attList.where((a) => a.status == 'excused').length;
    final totalDays = presentDays + lateDays + absentDays + excusedDays;
    final rate = totalDays == 0
        ? 100.0
        : double.parse((((presentDays + lateDays) / totalDays) * 100).toStringAsFixed(1));

    final dayIdx = attList.isEmpty ? 0 : _selectedDayIdx.clamp(0, attList.length - 1);
    final activeDay = attList.isEmpty ? null : attList[dayIdx];
    final cards = focusChild == null
        ? <ReportCardItem>[]
        : widget.feed.reportCards.where((c) => c.studentId == focusChild.id).toList();

    return RefreshIndicator(
      onRefresh: () async => widget.onRefresh(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
        children: [
          if (children.isNotEmpty) ...[
            ChildSwitcherBar(
              children: children,
              selectedId: focusChild?.id,
              allowAll: false,
              onSelect: (id) {
                widget.onSelectChild(id);
                setState(() => _selectedDayIdx = 0);
              },
            ),
            const SizedBox(height: 12),
          ],

          // Pill Segmented Control
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: EduColors.border),
            ),
            child: Row(
              children: ['Attendance', 'Results', 'Children', 'Calendar']
                  .asMap()
                  .entries
                  .map((entry) {
                final active = _segment == entry.key;
                return Expanded(
                  child: InkWell(
                    borderRadius: BorderRadius.circular(999),
                    onTap: () => setState(() => _segment = entry.key),
                    child: Container(
                      height: 38,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: active ? EduColors.obsidian : Colors.transparent,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        entry.value,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: active ? Colors.white : EduColors.slate600,
                        ),
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 14),

          if (_feedback.isNotEmpty) ...[
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: EduColors.sageTint,
                borderRadius: BorderRadius.circular(16),
              ),
              child: Text(_feedback,
                  style: const TextStyle(
                      fontSize: 12.5, color: EduColors.sageInk, fontWeight: FontWeight.w700)),
            ),
          ],

          if (_segment == 0 && widget.feed.schools.firstOrNull?.enableAttendance == false)
            _emptyCard('Attendance tracking is currently turned off by your school.')
          else if (_segment == 0) ...[
            if (focusChild == null)
              _emptyCard('Attendance records appear once your child link is verified.')
            else ...[
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: EduColors.periwinkle,
                  borderRadius: BorderRadius.circular(24),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            widget.feed.schools.firstOrNull?.currentTerm.isNotEmpty == true
                                ? widget.feed.schools.first.currentTerm
                                : 'Current Term',
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '$rate%',
                            style: const TextStyle(
                              fontSize: 28,
                              fontWeight: FontWeight.w800,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),
                          ),
                          Text(
                            'Present $presentDays · Late $lateDays · Absent $absentDays',
                            style: const TextStyle(fontSize: 12, color: EduColors.slate600),
                          ),
                          if (attList.length >= 4) ...[
                            const SizedBox(height: 2),
                            Builder(builder: (_) {
                              final half = attList.length ~/ 2;
                              final recent = attList.take(half).toList();
                              final prev = attList.skip(half).toList();
                              double calc(List<AttendanceRecordItem> xs) => xs.isEmpty
                                  ? 100
                                  : (xs.where((e) => e.status == 'present' || e.status == 'late').length / xs.length) * 100;
                              final diff = calc(recent) - calc(prev);
                              final sign = diff >= 0 ? '+' : '';
                              return Text(
                                'Trend vs earlier term days: $sign${diff.toStringAsFixed(1)}%',
                                style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: EduColors.cobalt),
                              );
                            }),
                          ],
                        ],
                      ),
                    ),
                    SizedBox(
                      width: 72,
                      height: 72,
                      child: CustomPaint(
                        painter: _DonutRingPainter(progress: rate / 100),
                        child: Center(
                          child: Text(
                            '${rate.round()}%',
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text('Daily attendance register',
                              style: Theme.of(context).textTheme.titleMedium),
                          SegmentedButton<bool>(
                            segments: const [
                              ButtonSegment(value: false, label: Text('Strip')),
                              ButtonSegment(value: true, label: Text('Month')),
                            ],
                            selected: {_monthView},
                            onSelectionChanged: (s) =>
                                setState(() => _monthView = s.first),
                            showSelectedIcon: false,
                            style: const ButtonStyle(
                              visualDensity: VisualDensity.compact,
                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      if (attList.isEmpty)
                        const Text('No attendance entries recorded yet.',
                            style: TextStyle(fontSize: 12.5, color: EduColors.slate500))
                      else ...[
                        if (_monthView) ...[
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              IconButton(
                                onPressed: () => setState(() => _calendarMonth =
                                    DateTime(_calendarMonth.year, _calendarMonth.month - 1, 1)),
                                icon: const Icon(Icons.chevron_left_rounded),
                              ),
                              Text(
                                '${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][_calendarMonth.month - 1]} ${_calendarMonth.year}',
                                style: const TextStyle(fontWeight: FontWeight.w800),
                              ),
                              IconButton(
                                onPressed: () => setState(() => _calendarMonth =
                                    DateTime(_calendarMonth.year, _calendarMonth.month + 1, 1)),
                                icon: const Icon(Icons.chevron_right_rounded),
                              ),
                            ],
                          ),
                          const Row(
                            mainAxisAlignment: MainAxisAlignment.spaceAround,
                            children: [
                              Text('M', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: EduColors.slate500)),
                              Text('T', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: EduColors.slate500)),
                              Text('W', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: EduColors.slate500)),
                              Text('T', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: EduColors.slate500)),
                              Text('F', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: EduColors.slate500)),
                              Text('S', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: EduColors.slate500)),
                              Text('S', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: EduColors.slate500)),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Builder(builder: (_) {
                            final daysInMonth = DateTime(_calendarMonth.year, _calendarMonth.month + 1, 0).day;
                            final offset = _calendarMonth.weekday - 1;
                            final totalCells = offset + daysInMonth;
                            final Map<int, int> dayToAttIdx = {};
                            for (var i = 0; i < attList.length; i++) {
                              final dt = DateTime.tryParse(attList[i].date);
                              if (dt != null &&
                                  dt.year == _calendarMonth.year &&
                                  dt.month == _calendarMonth.month) {
                                dayToAttIdx[dt.day] = i;
                              }
                            }
                            return GridView.builder(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: totalCells,
                              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 7,
                                mainAxisSpacing: 6,
                                crossAxisSpacing: 6,
                              ),
                              itemBuilder: (ctx, idx) {
                                if (idx < offset) return const SizedBox.shrink();
                                final day = idx - offset + 1;
                                final attIdx = dayToAttIdx[day];
                                final rec = attIdx != null ? attList[attIdx] : null;
                                final selected = attIdx != null && attIdx == dayIdx;
                                final bg = selected
                                    ? EduColors.cobalt
                                    : rec == null
                                        ? EduColors.canvas
                                        : rec.status == 'absent'
                                            ? EduColors.roseTint
                                            : rec.status == 'late'
                                                ? EduColors.amberTint
                                                : rec.status == 'excused'
                                                    ? EduColors.periwinkle
                                                    : EduColors.sageTint;
                                return InkWell(
                                  onTap: attIdx == null
                                      ? null
                                      : () => setState(() => _selectedDayIdx = attIdx),
                                  borderRadius: BorderRadius.circular(10),
                                  child: Container(
                                    alignment: Alignment.center,
                                    decoration: BoxDecoration(
                                      color: bg,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Text(
                                      '$day',
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w800,
                                        color: selected
                                            ? Colors.white
                                            : rec == null
                                                ? EduColors.slate500
                                                : EduColors.obsidian,
                                      ),
                                    ),
                                  ),
                                );
                              },
                            );
                          }),
                        ] else
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: attList.take(21).toList().asMap().entries.map((entry) {
                              final selected = entry.key == dayIdx;
                              final d = entry.value;
                              final dt = DateTime.tryParse(d.date);
                              final dayLabel = dt == null ? '' : ['M','T','W','T','F','S','S'][dt.weekday - 1];
                              final dayNum = dt?.day.toString() ?? d.date;
                              return Padding(
                                padding: const EdgeInsets.only(right: 10),
                                child: InkWell(
                                  onTap: () => setState(() => _selectedDayIdx = entry.key),
                                  borderRadius: BorderRadius.circular(999),
                                  child: Column(
                                    children: [
                                      Text(dayLabel,
                                          style: const TextStyle(
                                              fontSize: 11, color: EduColors.slate500)),
                                      const SizedBox(height: 6),
                                      CircleAvatar(
                                        radius: 20,
                                        backgroundColor: selected
                                            ? EduColors.cobalt
                                            : d.status == 'absent'
                                                ? EduColors.roseTint
                                                : d.status == 'late'
                                                    ? EduColors.amberTint
                                                    : EduColors.sageTint,
                                        child: Text(
                                          dayNum,
                                          style: TextStyle(
                                            fontWeight: FontWeight.w800,
                                            color: selected ? Colors.white : EduColors.obsidian,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                        ),
                        if (activeDay != null) ...[
                          const Divider(height: 24),
                          Text(
                            '${formatShortDate(activeDay.date)} · ${activeDay.status.toUpperCase()}',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          Text('Recorded by ${activeDay.recordedBy}',
                              style: const TextStyle(fontSize: 12, color: EduColors.slate500)),
                          if (activeDay.reason.isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(top: 4),
                              child: Text(activeDay.reason,
                                  style: const TextStyle(fontSize: 12, color: EduColors.slate600)),
                            ),
                          if (activeDay.status == 'absent' || activeDay.status == 'late')
                            Padding(
                              padding: const EdgeInsets.only(top: 10),
                              child: FilledButton(
                                onPressed: () => _showExplainSheet(context, focusChild, activeDay),
                                child: const Text('Explain absence'),
                              ),
                            ),
                        ],
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ],

          if (_segment == 1 && widget.feed.schools.firstOrNull?.enableResults == false)
            _emptyCard('Results & report cards are currently turned off by your school.')
          else if (_segment == 1) ...[
            if (cards.isEmpty)
              _emptyCard('No published report cards yet.')
            else ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Term-on-term average comparison',
                          style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: 10),
                      for (final rc in cards.where((c) => !c.isHeldForFees))
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text('${rc.termName} (${rc.academicYearName})',
                                      style: const TextStyle(
                                          fontSize: 12, fontWeight: FontWeight.w700)),
                                  Text(
                                    widget.masked ? '••.••%' : '${rc.averageScore}%',
                                    style: const TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w800,
                                        color: EduColors.cobalt),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              LinearProgressIndicator(
                                value: ((double.tryParse(rc.averageScore) ?? 0) / 100)
                                    .clamp(0.05, 1.0),
                                minHeight: 8,
                                borderRadius: BorderRadius.circular(99),
                                backgroundColor: EduColors.canvas,
                                valueColor: const AlwaysStoppedAnimation(EduColors.cobalt),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              for (final card in cards)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text('${card.termName} · ${card.academicYearName}',
                                  style: Theme.of(context).textTheme.titleMedium),
                              statusPill('${card.status} v${card.version}',
                                  fg: card.status == 'superseded'
                                      ? EduColors.amberInk
                                      : EduColors.sageInk,
                                  bg: card.status == 'superseded'
                                      ? EduColors.amberTint
                                      : EduColors.sageTint),
                            ],
                          ),
                          if (card.status == 'superseded') ...[
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: EduColors.amberTint,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Text(
                                'Superseded version: A corrected report card has been published for this term.',
                                style: TextStyle(
                                    fontSize: 11.5,
                                    color: EduColors.amberInk,
                                    fontWeight: FontWeight.w700),
                              ),
                            ),
                          ],
                          const SizedBox(height: 8),
                          if (card.isHeldForFees)
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: EduColors.amberTint,
                                borderRadius: BorderRadius.circular(16),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Report card is on fee hold. Settle remaining balance to view subjects.',
                                    style: TextStyle(fontSize: 12.5, color: EduColors.amberInk),
                                  ),
                                  TextButton(
                                    onPressed: () => widget.onNavigate(2, 'pay'),
                                    child: const Text('Pay fees now →'),
                                  ),
                                ],
                              ),
                            )
                          else ...[
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  widget.masked ? 'Avg: ••.••%' : 'Average: ${card.averageScore}%',
                                  style: const TextStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w800,
                                    fontFeatures: [FontFeature.tabularFigures()],
                                  ),
                                ),
                                if (card.classRank != null)
                                  Text('Position: #${card.classRank}',
                                      style: const TextStyle(
                                          fontWeight: FontWeight.w800,
                                          color: EduColors.cobalt)),
                              ],
                            ),
                            const SizedBox(height: 10),
                            for (final s in card.subjects)
                              Padding(
                                padding: const EdgeInsets.symmetric(vertical: 4),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Expanded(child: Text(s.subjectName, style: const TextStyle(fontSize: 13))),
                                    Text(
                                      widget.masked ? '••.••' : '${s.score} · ${s.grade}',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontFeatures: [FontFeature.tabularFigures()],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            if (card.classTeacherRemark.isNotEmpty || card.headteacherRemark.isNotEmpty) ...[
                              const Divider(height: 20),
                              if (card.classTeacherRemark.isNotEmpty)
                                Text('Teacher: ${card.classTeacherRemark}',
                                    style: const TextStyle(fontSize: 12, color: EduColors.slate600)),
                              if (card.headteacherRemark.isNotEmpty)
                                Text('Headteacher: ${card.headteacherRemark}',
                                    style: const TextStyle(fontSize: 12, color: EduColors.slate600)),
                            ],
                            const SizedBox(height: 12),
                            Row(
                              children: [
                                Expanded(
                                  child: FilledButton.icon(
                                    onPressed: () => PdfExportService.shareReportCardPdf(
                                      schoolName: schoolName,
                                      child: focusChild,
                                      card: card,
                                    ),
                                    icon: const Icon(Icons.picture_as_pdf_rounded, size: 16),
                                    label: const Text('Save / Share PDF'),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                OutlinedButton.icon(
                                  onPressed: () {
                                    final txt =
                                        '$schoolName — ${focusChild?.fullName ?? ''} ${card.termName} Average: ${card.averageScore}% (Ref: ${card.referenceCode})';
                                    Clipboard.setData(ClipboardData(text: txt));
                                    setState(() => _feedback = 'Report card summary copied.');
                                  },
                                  icon: const Icon(Icons.copy_rounded, size: 16),
                                  label: const Text('Copy'),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ],

          if (_segment == 2) ...[
            if (children.length > 1)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: EduColors.periwinkle,
                    borderRadius: BorderRadius.circular(22),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('COMBINED SIBLINGS FEE SUMMARY',
                          style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              color: EduColors.cobalt)),
                      const SizedBox(height: 4),
                      Text(
                        formatGhs(
                          children.fold<int>(0, (s, c) => s + c.balancePesewas),
                          masked: widget.masked,
                        ),
                        style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                            color: EduColors.obsidian),
                      ),
                      const SizedBox(height: 6),
                      for (final ch in children)
                        Text(
                          '${ch.fullName} (${ch.className}): ${formatGhs(ch.balancePesewas, masked: widget.masked)}',
                          style: const TextStyle(fontSize: 12, color: EduColors.slate600),
                        ),
                    ],
                  ),
                ),
              ),
            for (final ch in children)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            CircleAvatar(
                              radius: 26,
                              backgroundColor: EduColors.obsidian,
                              child: Text(ch.initials,
                                  style: const TextStyle(
                                      color: Colors.white, fontWeight: FontWeight.w800)),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(ch.fullName,
                                      style: const TextStyle(
                                          fontWeight: FontWeight.w800, fontSize: 15)),
                                  Text(
                                    '${ch.className} · Adm ${ch.admissionNo}'
                                    '${ch.house.isNotEmpty ? ' · ${ch.house}' : ''}',
                                    style: const TextStyle(
                                        fontSize: 12, color: EduColors.slate600),
                                  ),
                                  Text(
                                    'Teacher: ${ch.classTeacherName}'
                                    '${ch.coGuardians.isNotEmpty ? ' · Guardians: ${ch.coGuardians.map((g) => g.name).join(', ')}' : ''}',
                                    style: const TextStyle(
                                        fontSize: 11.5, color: EduColors.slate500),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: FilledButton.tonalIcon(
                                onPressed: () {
                                  widget.onSelectChild(ch.id);
                                  widget.onNavigate(3, 'messages');
                                },
                                icon: const Icon(Icons.chat_bubble_outline_rounded, size: 15),
                                label: const Text('Message teacher',
                                    style: TextStyle(fontSize: 12)),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: () => _showWrongDetailSheet(context, ch),
                                icon: const Icon(Icons.flag_outlined, size: 15),
                                label: const Text('Wrong detail?',
                                    style: TextStyle(fontSize: 12)),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            for (final pl in widget.feed.pendingLinks)
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: EduColors.amberTint,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  '${pl.studentName} — Pending school verification (${pl.status}).',
                  style: const TextStyle(
                      fontSize: 12, color: EduColors.amberInk, fontWeight: FontWeight.w600),
                ),
              ),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text('Request to link another child',
                        style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _linkNameCtrl,
                      decoration: const InputDecoration(hintText: "Child's full name"),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _linkClassCtrl,
                      decoration: const InputDecoration(hintText: 'Class (optional)'),
                    ),
                    const SizedBox(height: 12),
                    FilledButton(
                      onPressed: () async {
                        if (schoolId == null || _linkNameCtrl.text.trim().length < 2) return;
                        await ParentApi.rpc('parent_request_child_link', params: {
                          'p_school': schoolId,
                          'p_student_name': _linkNameCtrl.text.trim(),
                          'p_class_name': _linkClassCtrl.text.trim(),
                          'p_relationship': 'parent',
                        });
                        _linkNameCtrl.clear();
                        _linkClassCtrl.clear();
                        setState(() => _feedback = 'Link request sent to school office.');
                        widget.onRefresh();
                      },
                      child: const Text('Submit link request'),
                    ),
                  ],
                ),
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
                        Text('Sibling Admissions',
                            style: Theme.of(context).textTheme.titleMedium),
                        statusPill('Apply Now',
                            fg: EduColors.cobalt, bg: EduColors.periwinkle),
                      ],
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Apply for a place for another child or track submitted admissions applications.',
                      style: TextStyle(fontSize: 12, color: EduColors.slate500),
                    ),
                    if (widget.feed.admissions.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      for (final ad in widget.feed.admissions)
                        Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          decoration: BoxDecoration(
                            color: EduColors.canvas,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text('${ad.childName} · ${ad.targetClass}',
                                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                              ),
                              statusPill(ad.status,
                                  fg: ad.status == 'admitted' ? EduColors.sageInk : EduColors.amberInk,
                                  bg: ad.status == 'admitted' ? EduColors.sageTint : EduColors.amberTint),
                            ],
                          ),
                        ),
                    ],
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed: schoolId == null ? null : () => _showAdmissionsSheet(context, schoolId),
                      icon: const Icon(Icons.person_add_alt_1_rounded, size: 17),
                      label: const Text('Apply for a new sibling place'),
                    ),
                  ],
                ),
              ),
            ),
          ],

          if (_segment == 3 && widget.feed.schools.firstOrNull?.enableCalendar == false)
            _emptyCard('School calendar is currently turned off by your school.')
          else if (_segment == 3) ...[
            if (widget.feed.events.isEmpty)
              _emptyCard('No upcoming school events scheduled yet.')
            else
              for (final ev in widget.feed.events)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: ListTile(
                      leading: const CircleAvatar(
                        backgroundColor: EduColors.periwinkle,
                        child: Icon(Icons.event_rounded, color: EduColors.cobalt),
                      ),
                      title: Text(ev.title, style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text('${formatShortDate(ev.eventDate)} · ${ev.description}'),
                      trailing: IconButton(
                        tooltip: 'Copy calendar event',
                        onPressed: () {
                          Clipboard.setData(ClipboardData(
                              text: '${ev.title} (${ev.eventDate}) — $schoolName\n${ev.description}'));
                          setState(() => _feedback = 'Event details copied for your calendar.');
                        },
                        icon: const Icon(Icons.calendar_month_rounded, size: 19),
                      ),
                    ),
                  ),
                ),
            if (widget.feed.meetingRequests.isNotEmpty) ...[
              const SizedBox(height: 6),
              for (final mr in widget.feed.meetingRequests)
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
                              Text(
                                'Meeting (${mr.withRole.replaceAll('_', ' ')})',
                                style: const TextStyle(fontWeight: FontWeight.w800),
                              ),
                              statusPill(mr.status,
                                  fg: mr.status == 'confirmed'
                                      ? EduColors.sageInk
                                      : EduColors.amberInk,
                                  bg: mr.status == 'confirmed'
                                      ? EduColors.sageTint
                                      : EduColors.amberTint),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text('${formatShortDate(mr.preferredDate)} · ${mr.preferredTime} — ${mr.reason}',
                              style: const TextStyle(fontSize: 12.5, color: EduColors.slate600)),
                          if (mr.proposedSlot.isNotEmpty) ...[
                            const SizedBox(height: 6),
                            Text('Proposed slot: ${mr.proposedSlot}',
                                style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                    color: EduColors.cobalt)),
                          ],
                          if (mr.status == 'proposed' && schoolId != null)
                            Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: FilledButton(
                                onPressed: () async {
                                  await ParentApi.rpc('parent_confirm_meeting_slot', params: {
                                    'p_school': schoolId,
                                    'p_meeting_id': mr.id,
                                  });
                                  setState(() => _feedback = 'Meeting slot confirmed.');
                                  widget.onRefresh();
                                },
                                child: const Text('Confirm proposed slot'),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
            if (focusChild != null && schoolId != null)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text('Request a meeting',
                          style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: 8),
                      TextField(
                        controller: _meetDateCtrl,
                        decoration:
                            const InputDecoration(hintText: 'Preferred date (YYYY-MM-DD)'),
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        controller: _meetReasonCtrl,
                        decoration: const InputDecoration(hintText: 'Meeting topic'),
                      ),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: () async {
                          await ParentApi.rpc('parent_request_meeting', params: {
                            'p_school': schoolId,
                            'p_student_id': focusChild.id,
                            'p_with_role': 'headteacher',
                            'p_preferred_date': _meetDateCtrl.text.trim().isEmpty
                                ? DateTime.now()
                                    .add(const Duration(days: 2))
                                    .toIso8601String()
                                    .substring(0, 10)
                                : _meetDateCtrl.text.trim(),
                            'p_preferred_time': '09:30',
                            'p_reason': _meetReasonCtrl.text.trim().isEmpty
                                ? 'Academic progress follow-up'
                                : _meetReasonCtrl.text.trim(),
                          });
                          _meetReasonCtrl.clear();
                          setState(() => _feedback = 'Meeting request sent to school.');
                          widget.onRefresh();
                        },
                        child: const Text('Request meeting'),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }

  Widget _emptyCard(String msg) => Card(
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Text(msg, style: const TextStyle(fontSize: 13, color: EduColors.slate500)),
        ),
      );

  void _showAdmissionsSheet(BuildContext context, String schoolId) {
    final nameCtrl = TextEditingController();
    final dobCtrl = TextEditingController(text: '2018-05-14');
    final classCtrl = TextEditingController(text: 'Primary 1A');
    final prevCtrl = TextEditingController();
    final certCtrl = TextEditingController();
    String gender = 'Female';

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('New Child Admission Application',
                  style: Theme.of(ctx).textTheme.titleLarge),
              const SizedBox(height: 6),
              const Text(
                'Submitted directly to the school registrar office for review.',
                style: TextStyle(fontSize: 12, color: EduColors.slate500),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: "Child's full name"),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: dobCtrl,
                      decoration: const InputDecoration(labelText: 'Date of birth (YYYY-MM-DD)'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: gender,
                      decoration: const InputDecoration(labelText: 'Gender'),
                      items: const [
                        DropdownMenuItem(value: 'Female', child: Text('Female')),
                        DropdownMenuItem(value: 'Male', child: Text('Male')),
                      ],
                      onChanged: (v) => gender = v ?? 'Female',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              TextField(
                controller: classCtrl,
                decoration: const InputDecoration(labelText: 'Target class (e.g. KG 2, Primary 1A)'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: prevCtrl,
                decoration: const InputDecoration(labelText: 'Previous school (optional)'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: certCtrl,
                decoration: const InputDecoration(labelText: 'Birth certificate ref (optional)'),
              ),
              const SizedBox(height: 14),
              FilledButton(
                onPressed: () async {
                  if (nameCtrl.text.trim().length < 2) return;
                  await ParentApi.rpc('parent_submit_admission', params: {
                    'p_school': schoolId,
                    'p_child_name': nameCtrl.text.trim(),
                    'p_dob': dobCtrl.text.trim(),
                    'p_gender': gender,
                    'p_target_class': classCtrl.text.trim(),
                    'p_prev_school': prevCtrl.text.trim().isEmpty ? null : prevCtrl.text.trim(),
                    'p_birth_cert_ref': certCtrl.text.trim().isEmpty ? null : certCtrl.text.trim(),
                  });
                  if (ctx.mounted) Navigator.pop(ctx);
                  setState(() => _feedback = 'Admission application submitted to school office.');
                  widget.onRefresh();
                },
                child: const Text('Submit Admission Application'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showWrongDetailSheet(BuildContext context, ParentChild child) {
    String field = 'Name spelling';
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
            Text('Report wrong detail · ${child.fullName.split(' ').first}',
                style: Theme.of(ctx).textTheme.titleLarge),
            const SizedBox(height: 6),
            const Text(
              'No direct editing in the app. The school administrator verifies supporting documents before updating records.',
              style: TextStyle(fontSize: 12, color: EduColors.slate500),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: field,
              items: const [
                DropdownMenuItem(value: 'Name spelling', child: Text('Name spelling')),
                DropdownMenuItem(value: 'Class or stream', child: Text('Class or stream')),
                DropdownMenuItem(value: 'Date of birth / Admission', child: Text('Date of birth / Admission')),
                DropdownMenuItem(value: 'Guardian link', child: Text('Guardian link')),
              ],
              onChanged: (v) => field = v ?? 'Name spelling',
            ),
            const SizedBox(height: 8),
            TextField(
              controller: noteCtrl,
              maxLines: 3,
              decoration: const InputDecoration(hintText: 'Describe the correct detail…'),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () async {
                if (noteCtrl.text.trim().length < 2) return;
                await ParentApi.rpc('parent_report_wrong_detail', params: {
                  'p_school': child.schoolId,
                  'p_student_id': child.id,
                  'p_field': field,
                  'p_detail': noteCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                setState(() => _feedback = 'Correction request sent to school office.');
                widget.onRefresh();
              },
              child: const Text('Submit to school office'),
            ),
          ],
        ),
      ),
    );
  }

  void _showExplainSheet(BuildContext context, ParentChild child, AttendanceRecordItem day) {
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
            Text('Explain absence · ${child.fullName.split(' ').first}',
                style: Theme.of(ctx).textTheme.titleLarge),
            const SizedBox(height: 6),
            const Text(
              'Sent directly to the class teacher for review. Does not alter the official register automatically.',
              style: TextStyle(fontSize: 12, color: EduColors.slate500),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: noteCtrl,
              maxLines: 3,
              decoration: const InputDecoration(hintText: 'Reason for absence…'),
            ),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: () async {
                if (noteCtrl.text.trim().isEmpty) return;
                await ParentApi.rpc('parent_submit_absence_explanation', params: {
                  'p_school': day.schoolId,
                  'p_student_id': day.studentId,
                  'p_date': day.date,
                  'p_reason': noteCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                widget.onRefresh();
              },
              child: const Text('Send explanation'),
            ),
          ],
        ),
      ),
    );
  }
}

class _DonutRingPainter extends CustomPainter {
  final double progress;
  const _DonutRingPainter({required this.progress});

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = (size.width / 2) - 6;
    final bg = Paint()
      ..color = Colors.white.withValues(alpha: 0.7)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 7;
    final fg = Paint()
      ..color = EduColors.cobalt
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 7;
    canvas.drawCircle(center, radius, bg);
    canvas.drawArc(
      Rect.fromCircle(center: center, radius: radius),
      -math.pi / 2,
      2 * math.pi * progress.clamp(0.0, 1.0),
      false,
      fg,
    );
  }

  @override
  bool shouldRepaint(covariant _DonutRingPainter oldDelegate) =>
      oldDelegate.progress != progress;
}
