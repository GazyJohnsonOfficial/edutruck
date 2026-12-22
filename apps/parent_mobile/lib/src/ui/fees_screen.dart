import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../models/parent_models.dart';
import '../services/parent_api.dart';
import '../services/pdf_export_service.dart';
import '../widgets/child_switcher.dart';
import 'theme.dart';

class FeesScreen extends StatefulWidget {
  final ParentFeed feed;
  final String? selectedChildId;
  final String initialSubTab;
  final bool masked;
  final ValueChanged<String?> onSelectChild;
  final VoidCallback onRefresh;
  final VoidCallback onAskAccountant;

  const FeesScreen({
    super.key,
    required this.feed,
    required this.selectedChildId,
    required this.initialSubTab,
    required this.masked,
    required this.onSelectChild,
    required this.onRefresh,
    required this.onAskAccountant,
  });

  @override
  State<FeesScreen> createState() => _FeesScreenState();
}

class _FeesScreenState extends State<FeesScreen> {
  int _segment = 0; // 0: Bills, 1: Pay Now, 2: Receipts
  String _method = 'mobile_money';
  String _network = 'MTN MoMo';
  String? _payChildId;
  final _phoneCtrl = TextEditingController();
  final _amountCtrl = TextEditingController();
  final _verifyCtrl = TextEditingController();
  String _statusMsg = '';
  String? _lookupResult;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _phoneCtrl.text = widget.feed.profile.phone;
    _payChildId = widget.selectedChildId ?? widget.feed.children.firstOrNull?.id;
    _syncSubTab(widget.initialSubTab);
  }

  @override
  void didUpdateWidget(covariant FeesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialSubTab != oldWidget.initialSubTab) {
      _syncSubTab(widget.initialSubTab);
    }
  }

  void _syncSubTab(String sub) {
    if (sub == 'bills') _segment = 0;
    if (sub == 'pay') _segment = 1;
    if (sub == 'receipts') _segment = 2;
    if (sub == 'statement') _segment = 3;
  }

  @override
  void dispose() {
    _phoneCtrl.dispose();
    _amountCtrl.dispose();
    _verifyCtrl.dispose();
    super.dispose();
  }

  Future<void> _initiatePayment() async {
    final child = widget.feed.children.where((c) => c.id == _payChildId).firstOrNull ??
        widget.feed.children.firstOrNull;
    if (child == null) return;
    final cleanVal = double.tryParse(_amountCtrl.text.trim()) ?? 0;
    final pesewas = (cleanVal * 100).round();
    if (pesewas <= 0) {
      setState(() => _statusMsg = 'Enter a valid Ghana cedi amount above GH₵ 0.00.');
      return;
    }
    setState(() {
      _busy = true;
      _statusMsg = '';
    });
    try {
      final idemKey =
          'mob-${child.id}-$pesewas-${DateTime.now().millisecondsSinceEpoch ~/ 15000}';
      final res = await ParentApi.rpc('parent_initiate_payment', params: {
        'p_school': child.schoolId,
        'p_student_id': child.id,
        'p_amount_pesewas': pesewas,
        'p_method': _method,
        'p_network': _method == 'mobile_money' ? _network : 'Card Checkout',
        'p_payer_phone': _phoneCtrl.text.trim(),
        'p_idempotency_key': idemKey,
      }) as Map<String, dynamic>;
      _amountCtrl.clear();
      setState(() => _statusMsg =
          'Payment started (${res['providerRef']}). Approve the Mobile Money prompt — balance updates once verified by school.');
      widget.onRefresh();
    } catch (e) {
      setState(() => _statusMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final matchingChildren = widget.selectedChildId == null
        ? widget.feed.children
        : widget.feed.children.where((c) => c.id == widget.selectedChildId).toList();
    final children = matchingChildren.isEmpty ? widget.feed.children : matchingChildren;
    final childIds = children.map((c) => c.id).toSet();
    final bills = widget.feed.bills.where((b) => childIds.contains(b.studentId)).toList();
    final payments = widget.feed.payments.where((p) => childIds.contains(p.studentId)).toList();
    final pendingPayments = payments.where((p) => p.status == 'pending').toList();
    final verifiedReceipts =
        payments.where((p) => p.status == 'verified' && p.receiptNo != null).toList();

    final balanceDue = children.fold<int>(0, (s, c) => s + c.balancePesewas);
    final pendingAmt = pendingPayments.fold<int>(0, (s, p) => s + p.amountPesewas);
    final schoolCfg = widget.feed.schools.firstOrNull;
    final schoolName = schoolCfg?.name ?? 'EduTrack School';
    final feesEnabled = schoolCfg?.enableFees ?? true;
    final readOnlyMode = widget.feed.platformControls.globalPaused ||
        (schoolCfg?.paused ?? false) ||
        schoolCfg?.schoolStatus == 'read_only' ||
        schoolCfg?.schoolStatus == 'suspended';

    if (!feesEnabled) {
      return ListView(
        padding: const EdgeInsets.fromLTRB(16, 24, 16, 110),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Text(
                'Fees & payments are currently turned off for $schoolName.',
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 13.5, color: EduColors.slate600),
              ),
            ),
          ),
        ],
      );
    }

    return RefreshIndicator(
      onRefresh: () async => widget.onRefresh(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
        children: [
          if (widget.feed.children.isNotEmpty) ...[
            ChildSwitcherBar(
              children: widget.feed.children,
              selectedId: widget.selectedChildId,
              onSelect: widget.onSelectChild,
            ),
            const SizedBox(height: 12),
          ],

          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: EduColors.border),
            ),
            child: Row(
              children: ['Bills', 'Pay now', 'Receipts', 'Statement']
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

          if (_segment == 0) ...[
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: EduColors.obsidian,
                borderRadius: BorderRadius.circular(24),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Verified balance remaining',
                      style: TextStyle(fontSize: 12, color: Colors.white70)),
                  const SizedBox(height: 4),
                  Text(
                    formatGhs(balanceDue, masked: widget.masked),
                    style: const TextStyle(
                      fontSize: 28,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                  if (pendingAmt > 0) ...[
                    const SizedBox(height: 8),
                    Text(
                      'Pending approval: ${formatGhs(pendingAmt, masked: widget.masked)} — deducted only after verification.',
                      style: const TextStyle(fontSize: 11.5, color: EduColors.heritageGold),
                    ),
                  ],
                  const SizedBox(height: 14),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: EduColors.heritageGold,
                      foregroundColor: EduColors.obsidian,
                    ),
                    onPressed: widget.feed.children.isEmpty ? null : () => setState(() => _segment = 1),
                    icon: const Icon(Icons.payments_rounded, size: 18),
                    label: const Text('Pay fees with MoMo or Card'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            for (final p in pendingPayments)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Container(
                  padding: const EdgeInsets.all(15),
                  decoration: BoxDecoration(
                    color: EduColors.amberTint,
                    borderRadius: BorderRadius.circular(22),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text('Pending · ${p.provider.isEmpty ? p.method : p.provider}',
                              style: const TextStyle(
                                  fontWeight: FontWeight.w800, color: EduColors.amberInk)),
                          Text(formatGhs(p.amountPesewas, masked: widget.masked),
                              style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontFeatures: [FontFeature.tabularFigures()])),
                        ],
                      ),
                      Text('Ref: ${p.providerRef} · ${formatShortDate(p.createdAt)}',
                          style: const TextStyle(fontSize: 11.5, color: EduColors.amberInk)),
                      const SizedBox(height: 8),
                      FilledButton(
                        onPressed: () async {
                          final res = await ParentApi.rpc('parent_check_payment_status', params: {
                            'p_school': p.schoolId,
                            'p_payment_id': p.id,
                          }) as Map<String, dynamic>;
                          if (context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(content: Text('Payment status: ${res['status']}')),
                            );
                          }
                          widget.onRefresh();
                        },
                        child: const Text('Check verification status'),
                      ),
                    ],
                  ),
                ),
              ),

            if (bills.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(18),
                  child: Text('No term bills issued yet.',
                      style: TextStyle(fontSize: 13, color: EduColors.slate500)),
                ),
              )
            else
              for (final b in bills)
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
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text('${b.studentName} · ${b.billNo}',
                                        style: Theme.of(context).textTheme.titleMedium),
                                    Text(
                                      '${b.termName} · Issued ${formatShortDate(b.issuedAt)}'
                                      '${b.dueOn.isNotEmpty ? ' · Due ${formatShortDate(b.dueOn)}' : ''}',
                                      style: const TextStyle(
                                          fontSize: 12, color: EduColors.slate500),
                                    ),
                                  ],
                                ),
                              ),
                              Text(
                                formatGhs(b.rawTotalPesewas - b.discountPesewas,
                                    masked: widget.masked),
                                style: const TextStyle(
                                  fontSize: 17,
                                  fontWeight: FontWeight.w800,
                                  fontFeatures: [FontFeature.tabularFigures()],
                                ),
                              ),
                            ],
                          ),
                          const Divider(height: 20),
                          for (final l in b.lines)
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 3),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(child: Text(l.description, style: const TextStyle(fontSize: 13))),
                                  Text(formatGhs(l.amountPesewas, masked: widget.masked),
                                      style: const TextStyle(
                                          fontSize: 13,
                                          fontFeatures: [FontFeature.tabularFigures()])),
                                ],
                              ),
                            ),
                          if (b.discountPesewas > 0)
                            Column(
                              children: [
                                for (final d in b.discounts)
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Expanded(
                                        child: Text('${d.kind}: ${d.reason}',
                                            style: const TextStyle(
                                                fontSize: 12.5, color: EduColors.sageInk)),
                                      ),
                                      Text('-${formatGhs(d.amountPesewas, masked: widget.masked)}',
                                          style: const TextStyle(
                                              fontSize: 12.5,
                                              color: EduColors.sageInk,
                                              fontWeight: FontWeight.w700)),
                                    ],
                                  ),
                                if (b.discounts.isEmpty)
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      const Text('Approved discount',
                                          style: TextStyle(
                                              fontSize: 12.5, color: EduColors.sageInk)),
                                      Text('-${formatGhs(b.discountPesewas, masked: widget.masked)}',
                                          style: const TextStyle(
                                              fontSize: 12.5,
                                              color: EduColors.sageInk,
                                              fontWeight: FontWeight.w700)),
                                    ],
                                  ),
                              ],
                            ),
                          const SizedBox(height: 10),
                          OutlinedButton(
                            onPressed: widget.onAskAccountant,
                            child: const Text('Question about this bill'),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

            if (widget.feed.feeSchedules.isNotEmpty) ...[
              const SizedBox(height: 4),
              const Padding(
                padding: EdgeInsets.only(left: 4, bottom: 8),
                child: Text('SCHOOL FEE SCHEDULE',
                    style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.7,
                        color: EduColors.slate500)),
              ),
              for (final fs in widget.feed.feeSchedules)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(15),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text('${fs.name} · ${fs.termName}',
                                    style: const TextStyle(fontWeight: FontWeight.w800)),
                              ),
                              Text(formatGhs(fs.totalPesewas, masked: widget.masked),
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      color: EduColors.cobalt)),
                            ],
                          ),
                          if (fs.dueOn != null && fs.dueOn!.isNotEmpty)
                            Text('Scheduled due date: ${formatShortDate(fs.dueOn!)}',
                                style: const TextStyle(
                                    fontSize: 11.5, color: EduColors.slate500)),
                          if (fs.items.isNotEmpty) ...[
                            const Divider(height: 16),
                            for (final item in fs.items)
                              Padding(
                                padding: const EdgeInsets.symmetric(vertical: 2),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Expanded(
                                      child: Text(
                                        '${item.name}${item.isOptional ? ' (Optional)' : ''}',
                                        style: const TextStyle(fontSize: 12.5),
                                      ),
                                    ),
                                    Text(
                                      formatGhs(item.amountPesewas, masked: widget.masked),
                                      style: const TextStyle(fontSize: 12.5),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ],

          if (_segment == 1) ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Make a payment', style: Theme.of(context).textTheme.titleLarge),
                    const SizedBox(height: 4),
                    const Text(
                      'Select Mobile Money or Card. Double taps are safely guarded by idempotency.',
                      style: TextStyle(fontSize: 12, color: EduColors.slate500),
                    ),
                    const SizedBox(height: 14),
                    if (widget.feed.children.isNotEmpty) ...[
                      DropdownButtonFormField<String>(
                        initialValue: widget.feed.children.any((c) => c.id == _payChildId)
                            ? _payChildId
                            : widget.feed.children.first.id,
                        decoration: const InputDecoration(labelText: 'Select child'),
                        items: widget.feed.children
                            .map((c) => DropdownMenuItem(value: c.id, child: Text(c.fullName)))
                            .toList(),
                        onChanged: (v) => setState(() => _payChildId = v),
                      ),
                      const SizedBox(height: 12),
                    ],
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        ('mobile_money', 'MTN MoMo'),
                        ('mobile_money', 'Telecel Cash'),
                        ('mobile_money', 'AT Money'),
                        ('card', 'Visa / Mastercard'),
                      ].map((opt) {
                        final active =
                            _method == opt.$1 && (opt.$1 == 'card' || _network == opt.$2);
                        return ChoiceChip(
                          label: Text(opt.$2),
                          selected: active,
                          selectedColor: EduColors.obsidian,
                          labelStyle: TextStyle(
                            color: active ? Colors.white : EduColors.obsidian,
                            fontWeight: FontWeight.w700,
                            fontSize: 12.5,
                          ),
                          onSelected: (_) => setState(() {
                            _method = opt.$1;
                            if (opt.$1 == 'mobile_money') _network = opt.$2;
                          }),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),
                    TextField(
                      controller: _amountCtrl,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(
                        labelText: 'Amount to pay (GH₵)',
                        prefixText: 'GH₵ ',
                      ),
                    ),
                    if (_method == 'mobile_money') ...[
                      const SizedBox(height: 12),
                      TextField(
                        controller: _phoneCtrl,
                        keyboardType: TextInputType.phone,
                        decoration: const InputDecoration(labelText: 'MoMo phone (+233)'),
                      ),
                    ],
                    if (_statusMsg.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: EduColors.amberTint,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Text(_statusMsg,
                            style: const TextStyle(fontSize: 12, color: EduColors.amberInk)),
                      ),
                    ],
                    const SizedBox(height: 16),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: EduColors.cobalt),
                        onPressed: (_busy || widget.feed.children.isEmpty || readOnlyMode)
                            ? null
                            : _initiatePayment,
                        child: Text(readOnlyMode
                            ? 'Payments paused (Read-Only Mode)'
                            : _busy
                                ? 'Initiating…'
                                : 'Send ${_method == 'card' ? 'Card Checkout' : '$_network Prompt'}'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],

          if (_segment == 2) ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Verify a receipt code',
                        style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _verifyCtrl,
                            decoration: const InputDecoration(
                              hintText: 'e.g. RC-0001',
                              isDense: true,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        FilledButton(
                          onPressed: () async {
                            final res = await ParentApi.rpc('parent_verify_receipt_code',
                                params: {'p_receipt_no': _verifyCtrl.text.trim()})
                                as Map<String, dynamic>;
                            setState(() {
                              _lookupResult = res['valid'] == true
                                  ? 'Authentic receipt ${res['receiptNo']} (${res['studentName']})'
                                  : 'No verified receipt matched that code.';
                            });
                          },
                          child: const Text('Verify'),
                        ),
                      ],
                    ),
                    if (_lookupResult != null) ...[
                      const SizedBox(height: 8),
                      Text(_lookupResult!,
                          style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: EduColors.cobalt)),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            if (pendingPayments.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Card(
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: EduColors.amberTint,
                      child: Icon(Icons.receipt_long_rounded, color: EduColors.amberInk),
                    ),
                    title: Text('${pendingPayments.length} pending payment(s) awaiting receipt'),
                    subtitle: const Text(
                        'Receipts are generated automatically after school verification.'),
                    trailing: TextButton(
                      onPressed: widget.onAskAccountant,
                      child: const Text('Missing receipt?'),
                    ),
                  ),
                ),
              ),
            if (verifiedReceipts.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('Verified receipts appear here automatically.',
                      style: TextStyle(fontSize: 13, color: EduColors.slate500)),
                ),
              )
            else
              for (final p in verifiedReceipts)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: ListTile(
                      contentPadding: const EdgeInsets.all(14),
                      leading: const CircleAvatar(
                        backgroundColor: EduColors.sageTint,
                        child: Icon(Icons.verified_rounded, color: EduColors.sageInk),
                      ),
                      title: Text(p.receiptNo ?? p.providerRef,
                          style: const TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: Text('${p.studentName} · ${p.provider} · ${formatShortDate(p.createdAt)}',
                          style: const TextStyle(fontSize: 12)),
                      trailing: Text(formatGhs(p.amountPesewas, masked: widget.masked),
                          style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontFeatures: [FontFeature.tabularFigures()])),
                      onTap: () => _showReceiptModal(context, schoolName, p),
                    ),
                  ),
                ),
          ],

          if (_segment == 3) ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text('Official Account Statement',
                        style: Theme.of(context).textTheme.titleLarge),
                    const SizedBox(height: 4),
                    Text(
                      '$schoolName · ${children.length == 1 ? children.first.fullName : 'All Linked Children'}',
                      style: const TextStyle(fontSize: 12, color: EduColors.slate500),
                    ),
                    const Divider(height: 22),
                    _stmtSummaryRow(
                      'Net Term Charges (after discounts)',
                      formatGhs(
                        children.fold<int>(0, (s, c) => s + c.billedPesewas),
                        masked: widget.masked,
                      ),
                    ),
                    const SizedBox(height: 6),
                    _stmtSummaryRow(
                      'Verified Payments',
                      '-${formatGhs(children.fold<int>(0, (s, c) => s + c.paidPesewas), masked: widget.masked)}',
                      valueColor: EduColors.sageInk,
                    ),
                    const Divider(height: 18),
                    _stmtSummaryRow(
                      'Remaining Balance Due',
                      formatGhs(balanceDue, masked: widget.masked),
                      bold: true,
                      valueColor: EduColors.cobalt,
                    ),
                    const SizedBox(height: 14),
                    FilledButton.icon(
                      onPressed: () => PdfExportService.shareStatementPdf(
                        schoolName: schoolName,
                        guardianName: widget.feed.profile.fullName,
                        children: children,
                        bills: bills,
                        payments: payments,
                      ),
                      icon: const Icon(Icons.picture_as_pdf_rounded, size: 17),
                      label: const Text('Save / Share PDF Statement'),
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
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Payment Instalment & Clearance',
                        style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 8),
                    Builder(builder: (_) {
                      final billed = children.fold<int>(0, (s, c) => s + c.billedPesewas);
                      final paid = children.fold<int>(0, (s, c) => s + c.paidPesewas);
                      final pct = billed <= 0 ? 1.0 : (paid / billed).clamp(0.0, 1.0);
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${(pct * 100).round()}% cleared across issued term bills',
                            style: const TextStyle(fontSize: 12.5, color: EduColors.slate600),
                          ),
                          const SizedBox(height: 6),
                          LinearProgressIndicator(
                            value: pct,
                            minHeight: 8,
                            borderRadius: BorderRadius.circular(99),
                            backgroundColor: EduColors.canvas,
                            valueColor: const AlwaysStoppedAnimation(EduColors.sageInk),
                          ),
                        ],
                      );
                    }),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _stmtSummaryRow(String label, String value,
      {bool bold = false, Color? valueColor}) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Expanded(
          child: Text(label,
              style: TextStyle(
                  fontSize: bold ? 13.5 : 12.5,
                  fontWeight: bold ? FontWeight.w800 : FontWeight.w600)),
        ),
        Text(value,
            style: TextStyle(
                fontSize: bold ? 16 : 13,
                fontWeight: FontWeight.w800,
                color: valueColor ?? EduColors.obsidian,
                fontFeatures: const [FontFeature.tabularFigures()])),
      ],
    );
  }

  void _showReceiptModal(BuildContext context, String schoolName, PaymentItem p) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(22, 22, 22, 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(schoolName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            const Text('OFFICIAL SCHOOL FEE RECEIPT',
                style: TextStyle(fontSize: 11, color: EduColors.slate500, letterSpacing: 1.0)),
            const SizedBox(height: 16),
            QrImageView(
              data: 'EDUTRACK|${p.receiptNo}|${p.studentName}|${p.amountPesewas}',
              size: 136,
              backgroundColor: Colors.white,
            ),
            const SizedBox(height: 12),
            Text(formatGhs(p.amountPesewas),
                style: const TextStyle(
                  fontSize: 26,
                  fontWeight: FontWeight.w800,
                  fontFeatures: [FontFeature.tabularFigures()],
                )),
            Text('Receipt ${p.receiptNo} · ${p.studentName}',
                style: const TextStyle(fontSize: 12, color: EduColors.slate600)),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () {
                      Navigator.pop(ctx);
                      PdfExportService.shareReceiptPdf(
                        schoolName: schoolName,
                        payment: p,
                      );
                    },
                    icon: const Icon(Icons.picture_as_pdf_rounded, size: 18),
                    label: const Text('Save / Share PDF'),
                  ),
                ),
                const SizedBox(width: 8),
                OutlinedButton.icon(
                  onPressed: () {
                    Clipboard.setData(ClipboardData(
                      text:
                          '$schoolName Receipt ${p.receiptNo} — Paid ${formatGhs(p.amountPesewas)} for ${p.studentName}.',
                    ));
                    Navigator.pop(ctx);
                  },
                  icon: const Icon(Icons.copy_rounded, size: 18),
                  label: const Text('Copy'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
