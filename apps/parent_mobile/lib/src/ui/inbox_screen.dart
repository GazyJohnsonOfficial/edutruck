import 'package:flutter/material.dart';
import '../models/parent_models.dart';
import '../services/offline_cache.dart';
import '../services/parent_api.dart';
import 'theme.dart';

class InboxScreen extends StatefulWidget {
  final ParentFeed feed;
  final String? selectedChildId;
  final String initialSubTab;
  final VoidCallback onRefresh;

  const InboxScreen({
    super.key,
    required this.feed,
    required this.selectedChildId,
    required this.initialSubTab,
    required this.onRefresh,
  });

  @override
  State<InboxScreen> createState() => _InboxScreenState();
}

class _InboxScreenState extends State<InboxScreen> {
  int _segment = 0; // 0: Notices, 1: Messages, 2: Forms
  String _search = '';
  String _noticeFilter = 'All';
  String _recipient = 'School Office';
  String? _attachmentTag;
  final _subjCtrl = TextEditingController();
  final _bodyCtrl = TextEditingController();
  List<QueuedDraftMessage> _drafts = [];
  String _feedback = '';

  @override
  void initState() {
    super.initState();
    _syncSubTab(widget.initialSubTab);
    _loadDrafts();
  }

  @override
  void didUpdateWidget(covariant InboxScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialSubTab != oldWidget.initialSubTab) {
      _syncSubTab(widget.initialSubTab);
    }
  }

  void _syncSubTab(String sub) {
    if (sub == 'notices') _segment = 0;
    if (sub == 'messages') _segment = 1;
    if (sub == 'forms') _segment = 2;
    if (sub == 'polls') _segment = 3;
  }

  Future<void> _loadDrafts() async {
    final list = await OfflineCache.loadDrafts();
    if (mounted) setState(() => _drafts = list);
  }

  @override
  void dispose() {
    _subjCtrl.dispose();
    _bodyCtrl.dispose();
    super.dispose();
  }

  String? get _schoolId =>
      widget.feed.profile.primarySchoolId ?? widget.feed.schools.firstOrNull?.id;
  String? get _childId =>
      widget.selectedChildId ?? widget.feed.children.firstOrNull?.id;

  Future<void> _sendMessage() async {
    final sid = _schoolId;
    if (sid == null || _bodyCtrl.text.trim().length < 2) return;
    final subj = _subjCtrl.text.trim().isEmpty ? '$_recipient Inquiry' : _subjCtrl.text.trim();
    final body = _bodyCtrl.text.trim();
    try {
      await ParentApi.rpc('parent_send_message', params: {
        'p_school': sid,
        'p_student_id': _childId,
        'p_subject': subj,
        'p_body': body,
        'p_attachment_name': _attachmentTag,
      });
      _subjCtrl.clear();
      _bodyCtrl.clear();
      setState(() {
        _attachmentTag = null;
        _feedback = 'Message sent to $_recipient.';
      });
      widget.onRefresh();
    } catch (_) {
      final list = await OfflineCache.loadDrafts();
      list.add(QueuedDraftMessage(
        id: 'dr-${DateTime.now().millisecondsSinceEpoch}',
        schoolId: sid,
        studentId: _childId,
        subject: subj,
        body: body,
        createdAt: DateTime.now().toIso8601String(),
      ));
      await OfflineCache.saveDrafts(list);
      _subjCtrl.clear();
      _bodyCtrl.clear();
      await _loadDrafts();
      setState(() => _feedback = 'Saved offline — sends automatically when reconnected.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final filteredNotices = widget.feed.notices.where((n) {
      final matchesSearch = _search.trim().isEmpty ||
          n.subject.toLowerCase().contains(_search.toLowerCase()) ||
          n.body.toLowerCase().contains(_search.toLowerCase());
      if (!matchesSearch) return false;
      if (_noticeFilter == 'Unread') return !n.acknowledged;
      if (_noticeFilter == 'Fees') {
        return n.subject.toLowerCase().contains('fee') ||
            n.body.toLowerCase().contains('fee');
      }
      if (_noticeFilter == 'Events') {
        return n.subject.toLowerCase().contains('event') ||
            n.subject.toLowerCase().contains('term') ||
            n.subject.toLowerCase().contains('pt') ||
            n.subject.toLowerCase().contains('resump');
      }
      return true;
    }).toList();

    return RefreshIndicator(
      onRefresh: () async => widget.onRefresh(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
        children: [
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: EduColors.border),
            ),
            child: Row(
              children: ['Notices', 'Messages', 'Forms', 'Polls'].asMap().entries.map((entry) {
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

          if (_segment == 0 && widget.feed.schools.firstOrNull?.enableNotices == false)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(20),
                child: Text(
                  'School notices are currently turned off in platform settings.',
                  textAlign: TextAlign.center,
                ),
              ),
            )
          else if (_segment == 0) ...[
            TextField(
              onChanged: (v) => setState(() => _search = v),
              decoration: const InputDecoration(
                hintText: 'Search school notices…',
                prefixIcon: Icon(Icons.search_rounded),
              ),
            ),
            const SizedBox(height: 10),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: ['All', 'Unread', 'Fees', 'Events'].map((f) {
                  final active = _noticeFilter == f;
                  return Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(f),
                      selected: active,
                      selectedColor: EduColors.obsidian,
                      labelStyle: TextStyle(
                        color: active ? Colors.white : EduColors.obsidian,
                        fontWeight: FontWeight.w700,
                        fontSize: 12,
                      ),
                      onSelected: (_) => setState(() => _noticeFilter = f),
                    ),
                  );
                }).toList(),
              ),
            ),
            const SizedBox(height: 12),
            if (filteredNotices.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('No school notices published yet.',
                      style: TextStyle(fontSize: 13, color: EduColors.slate500)),
                ),
              )
            else
              for (final n in filteredNotices)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: InkWell(
                      borderRadius: BorderRadius.circular(24),
                      onTap: () => _showNoticeModal(context, n),
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(n.senderName,
                                    style: const TextStyle(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w700,
                                        color: EduColors.cobalt)),
                                Text(formatShortDate(n.sentAt),
                                    style: const TextStyle(
                                        fontSize: 11, color: EduColors.slate500)),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text(n.subject,
                                style: const TextStyle(
                                    fontSize: 15, fontWeight: FontWeight.w800)),
                            const SizedBox(height: 4),
                            Text(n.body,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                    fontSize: 12.5, color: EduColors.slate600)),
                            const SizedBox(height: 8),
                            Text(
                              n.acknowledged ? 'Acknowledged' : 'Tap to read & acknowledge',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: n.acknowledged
                                    ? EduColors.sageInk
                                    : EduColors.amberInk,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
          ],

          if (_segment == 1) ...[
            if (_drafts.isNotEmpty)
              Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: EduColors.amberTint,
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Text(
                  '${_drafts.length} offline draft(s) queued — will send automatically once connected.',
                  style: const TextStyle(fontSize: 12, color: EduColors.amberInk),
                ),
              ),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text('New message', style: Theme.of(context).textTheme.titleMedium),
                    Text(
                      'Office hours 8:00 AM–4:00 PM · Quiet hours ${widget.feed.preferences.quietHoursStart}–${widget.feed.preferences.quietHoursEnd}',
                      style: const TextStyle(fontSize: 11.5, color: EduColors.slate500),
                    ),
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String>(
                      initialValue: _recipient,
                      items: const [
                        DropdownMenuItem(value: 'School Office', child: Text('School Office')),
                        DropdownMenuItem(value: 'Class Teacher', child: Text('Class Teacher')),
                        DropdownMenuItem(
                            value: 'Bursar / Accountant', child: Text('Bursar / Accountant')),
                      ],
                      onChanged: (v) => setState(() => _recipient = v ?? 'School Office'),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _subjCtrl,
                      decoration: const InputDecoration(hintText: 'Subject'),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _bodyCtrl,
                      maxLines: 3,
                      decoration: const InputDecoration(hintText: 'Write message…'),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        'MoMo Receipt Reference',
                        'Medical / Excuse Note',
                        'Fee Bill Screenshot',
                      ].map((tag) {
                        final selected = _attachmentTag == tag;
                        return FilterChip(
                          avatar: const Icon(Icons.attach_file_rounded, size: 14),
                          label: Text(tag, style: const TextStyle(fontSize: 11.5)),
                          selected: selected,
                          onSelected: (on) =>
                              setState(() => _attachmentTag = on ? tag : null),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 12),
                    FilledButton(onPressed: _sendMessage, child: const Text('Send message')),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            for (final m in widget.feed.messages)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Card(
                  child: ListTile(
                    contentPadding: const EdgeInsets.all(14),
                    leading: const CircleAvatar(
                      backgroundColor: EduColors.periwinkle,
                      child: Icon(Icons.chat_bubble_rounded,
                          size: 18, color: EduColors.cobalt),
                    ),
                    title: Text(m.subject, style: const TextStyle(fontWeight: FontWeight.w800)),
                    subtitle: Text(m.body, maxLines: 2, overflow: TextOverflow.ellipsis),
                    trailing: statusPill(m.status,
                        fg: EduColors.obsidian, bg: EduColors.canvas),
                    onTap: () => _showThreadModal(context, m),
                  ),
                ),
              ),
          ],

          if (_segment == 2) ...[
            if (widget.feed.consentForms.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('No consent forms pending signature.',
                      style: TextStyle(fontSize: 13, color: EduColors.slate500)),
                ),
              )
            else
              for (final f in widget.feed.consentForms)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(f.title, style: Theme.of(context).textTheme.titleMedium),
                          if (f.dueOn != null)
                            Text('Sign by ${formatShortDate(f.dueOn!)}',
                                style: const TextStyle(
                                    fontSize: 12, color: EduColors.slate500)),
                          const SizedBox(height: 8),
                          Text(f.description, style: const TextStyle(fontSize: 13)),
                          const SizedBox(height: 12),
                          if (_childId != null && f.signedStudents.contains(_childId))
                            const Text('Signed and verified',
                                style: TextStyle(
                                    fontWeight: FontWeight.w700,
                                    color: EduColors.sageInk))
                          else if (_childId != null && _schoolId != null)
                            FilledButton.icon(
                              onPressed: () async {
                                await ParentApi.rpc('parent_sign_consent_form', params: {
                                  'p_school': _schoolId,
                                  'p_form_id': f.id,
                                  'p_student_id': _childId,
                                  'p_confirm_code': 'SMS-VERIFIED',
                                });
                                setState(() => _feedback = 'Consent form signed.');
                                widget.onRefresh();
                              },
                              icon: const Icon(Icons.verified_user_rounded, size: 17),
                              label: const Text('Sign consent form'),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
          ],

          if (_segment == 3) ...[
            if (widget.feed.polls.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('No active school polls right now.',
                      style: TextStyle(fontSize: 13, color: EduColors.slate500)),
                ),
              )
            else
              for (final poll in widget.feed.polls)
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
                              statusPill(
                                poll.status.toUpperCase(),
                                fg: poll.status == 'open' ? EduColors.cobalt : EduColors.slate600,
                                bg: poll.status == 'open' ? EduColors.periwinkle : EduColors.canvas,
                              ),
                              if (poll.closesOn != null)
                                Text('Closes ${formatShortDate(poll.closesOn!)}',
                                    style: const TextStyle(fontSize: 11.5, color: EduColors.slate500)),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(poll.question, style: Theme.of(context).textTheme.titleMedium),
                          if (poll.description.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(poll.description,
                                style: const TextStyle(fontSize: 12.5, color: EduColors.slate600)),
                          ],
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: poll.options.map((opt) {
                              final picked = poll.myVote == opt;
                              return ChoiceChip(
                                label: Text(opt),
                                selected: picked,
                                selectedColor: EduColors.obsidian,
                                labelStyle: TextStyle(
                                  color: picked ? Colors.white : EduColors.obsidian,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 12.5,
                                ),
                                onSelected: poll.status != 'open'
                                    ? null
                                    : (_) async {
                                        await ParentApi.rpc('parent_vote_poll', params: {
                                          'p_school': poll.schoolId,
                                          'p_poll_id': poll.id,
                                          'p_option': opt,
                                        });
                                        setState(() => _feedback = 'Vote recorded: $opt');
                                        widget.onRefresh();
                                      },
                              );
                            }).toList(),
                          ),
                          if (poll.myVote != null) ...[
                            const SizedBox(height: 8),
                            Text('Your response: ${poll.myVote}',
                                style: const TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: EduColors.sageInk)),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
          ],
        ],
      ),
    );
  }

  void _showNoticeModal(BuildContext context, NoticeItem n) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('${n.senderName} · ${formatShortDate(n.sentAt)}',
                style: const TextStyle(
                    fontSize: 12, fontWeight: FontWeight.w700, color: EduColors.cobalt)),
            const SizedBox(height: 6),
            Text(n.subject, style: Theme.of(ctx).textTheme.titleLarge),
            const SizedBox(height: 10),
            Text(n.body, style: const TextStyle(fontSize: 14, height: 1.45)),
            if (!n.acknowledged) ...[
              const SizedBox(height: 18),
              FilledButton(
                onPressed: () async {
                  await ParentApi.rpc('parent_acknowledge_notice', params: {
                    'p_school': n.schoolId,
                    'p_notice_id': n.id,
                  });
                  if (ctx.mounted) Navigator.pop(ctx);
                  widget.onRefresh();
                },
                child: const Text('Acknowledge notice'),
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _showThreadModal(BuildContext context, MessageItem m) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(m.subject, style: Theme.of(ctx).textTheme.titleLarge),
            const Divider(height: 20),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: EduColors.obsidian,
                borderRadius: BorderRadius.circular(16),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(m.body, style: const TextStyle(color: Colors.white, fontSize: 13)),
                  if (m.attachmentName.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: Colors.white12,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        'Attachment: ${m.attachmentName}',
                        style: const TextStyle(
                            color: EduColors.heritageGold,
                            fontSize: 11,
                            fontWeight: FontWeight.w700),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            for (final r in m.replies)
              Container(
                margin: const EdgeInsets.only(top: 8),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: EduColors.canvas,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(r.senderName,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                    Text(r.body, style: const TextStyle(fontSize: 13)),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
