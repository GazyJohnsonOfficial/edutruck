import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import '../models/parent_models.dart';

class PdfExportService {
  static final _moneyFmt = NumberFormat('#,##0.00');
  static String _ghsAscii(int pesewas) => 'GHS ${_moneyFmt.format(pesewas / 100)}';
  static String _shortDate(String iso) {
    final dt = DateTime.tryParse(iso);
    if (dt == null) return iso;
    return DateFormat('dd MMM yyyy').format(dt.toLocal());
  }

  static Future<void> shareReportCardPdf({
    required String schoolName,
    required ParentChild? child,
    required ReportCardItem card,
  }) async {
    final doc = pw.Document();
    final studentName = child?.fullName ?? 'Student';
    final className = child?.className ?? 'Class';
    final admissionNo = child?.admissionNo ?? '';

    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(28),
        build: (ctx) => [
          pw.Container(
            padding: const pw.EdgeInsets.all(16),
            decoration: pw.BoxDecoration(
              color: PdfColor.fromHex('#111318'),
              borderRadius: pw.BorderRadius.circular(10),
            ),
            child: pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Text(schoolName.toUpperCase(),
                        style: pw.TextStyle(
                            color: PdfColors.white,
                            fontWeight: pw.FontWeight.bold,
                            fontSize: 16)),
                    pw.SizedBox(height: 3),
                    pw.Text('OFFICIAL STUDENT TERMINAL REPORT CARD',
                        style: pw.TextStyle(
                            color: PdfColor.fromHex('#F4CE6A'),
                            fontSize: 10,
                            fontWeight: pw.FontWeight.bold)),
                  ],
                ),
                pw.Text('${card.termName}\n${card.academicYearName}',
                    textAlign: pw.TextAlign.right,
                    style: const pw.TextStyle(color: PdfColors.white, fontSize: 11)),
              ],
            ),
          ),
          pw.SizedBox(height: 16),
          pw.Container(
            padding: const pw.EdgeInsets.all(12),
            decoration: pw.BoxDecoration(
              border: pw.Border.all(color: PdfColors.grey300),
              borderRadius: pw.BorderRadius.circular(8),
            ),
            child: pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Text('Student: $studentName',
                        style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 12)),
                    pw.Text('Class: $className · Admission No: $admissionNo',
                        style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700)),
                    pw.Text('Status: ${card.status.toUpperCase()} · Version v${card.version}',
                        style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700)),
                  ],
                ),
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.end,
                  children: [
                    pw.Text('Average: ${card.averageScore}%',
                        style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 14)),
                    if (card.classRank != null)
                      pw.Text('Class Position: #${card.classRank}',
                          style: pw.TextStyle(
                              fontWeight: pw.FontWeight.bold,
                              fontSize: 11,
                              color: PdfColor.fromHex('#2553F7'))),
                  ],
                ),
              ],
            ),
          ),
          pw.SizedBox(height: 14),
          pw.TableHelper.fromTextArray(
            headerStyle: pw.TextStyle(
                fontWeight: pw.FontWeight.bold, color: PdfColors.white, fontSize: 10),
            headerDecoration: pw.BoxDecoration(color: PdfColor.fromHex('#111318')),
            cellStyle: const pw.TextStyle(fontSize: 10),
            cellAlignment: pw.Alignment.centerLeft,
            headers: const ['Subject', 'Score', 'Grade', 'Teacher Remark'],
            data: [
              for (final s in card.subjects)
                [s.subjectName, s.score, s.grade, s.remark.isEmpty ? '—' : s.remark],
            ],
          ),
          pw.SizedBox(height: 16),
          if (card.classTeacherRemark.isNotEmpty || card.headteacherRemark.isNotEmpty)
            pw.Container(
              padding: const pw.EdgeInsets.all(12),
              decoration: pw.BoxDecoration(
                color: PdfColor.fromHex('#F6F7F9'),
                borderRadius: pw.BorderRadius.circular(8),
              ),
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  if (card.classTeacherRemark.isNotEmpty)
                    pw.Text('Class Teacher Remark: ${card.classTeacherRemark}',
                        style: const pw.TextStyle(fontSize: 10.5)),
                  if (card.headteacherRemark.isNotEmpty) ...[
                    pw.SizedBox(height: 6),
                    pw.Text('Headteacher Remark: ${card.headteacherRemark}',
                        style: const pw.TextStyle(fontSize: 10.5)),
                  ],
                ],
              ),
            ),
          pw.SizedBox(height: 14),
          pw.Row(
            mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
            children: [
              pw.Text(
                card.nextTermDate.isNotEmpty
                    ? 'Next Term Resumes: ${_shortDate(card.nextTermDate)}'
                    : 'Issued via EduTrack Parent Portal',
                style: const pw.TextStyle(fontSize: 9.5, color: PdfColors.grey700),
              ),
              pw.Text('Verification Ref: ${card.referenceCode}',
                  style: pw.TextStyle(fontSize: 9.5, fontWeight: pw.FontWeight.bold)),
            ],
          ),
        ],
      ),
    );

    final bytes = await doc.save();
    await Printing.sharePdf(
      bytes: bytes,
      filename: 'ReportCard_${studentName.replaceAll(' ', '_')}_${card.termName.replaceAll(' ', '_')}.pdf',
      subject: '$schoolName Report Card — $studentName',
    );
  }

  static Future<void> shareReceiptPdf({
    required String schoolName,
    required PaymentItem payment,
  }) async {
    final doc = pw.Document();
    final receiptNo = payment.receiptNo ?? payment.providerRef;

    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(32),
        build: (ctx) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.stretch,
          children: [
            pw.Container(
              padding: const pw.EdgeInsets.all(18),
              decoration: pw.BoxDecoration(
                color: PdfColor.fromHex('#111318'),
                borderRadius: pw.BorderRadius.circular(10),
              ),
              child: pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.start,
                    children: [
                      pw.Text(schoolName.toUpperCase(),
                          style: pw.TextStyle(
                              color: PdfColors.white,
                              fontWeight: pw.FontWeight.bold,
                              fontSize: 16)),
                      pw.SizedBox(height: 4),
                      pw.Text('OFFICIAL SCHOOL FEE RECEIPT',
                          style: pw.TextStyle(
                              color: PdfColor.fromHex('#F4CE6A'),
                              fontSize: 10,
                              fontWeight: pw.FontWeight.bold)),
                    ],
                  ),
                  pw.Text('Receipt No:\n$receiptNo',
                      textAlign: pw.TextAlign.right,
                      style: pw.TextStyle(
                          color: PdfColors.white,
                          fontWeight: pw.FontWeight.bold,
                          fontSize: 12)),
                ],
              ),
            ),
            pw.SizedBox(height: 22),
            pw.Container(
              padding: const pw.EdgeInsets.all(18),
              decoration: pw.BoxDecoration(
                border: pw.Border.all(color: PdfColors.grey300),
                borderRadius: pw.BorderRadius.circular(8),
              ),
              child: pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Expanded(
                    child: pw.Column(
                      crossAxisAlignment: pw.CrossAxisAlignment.start,
                      children: [
                        pw.Text('Student: ${payment.studentName}',
                            style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 13)),
                        pw.SizedBox(height: 6),
                        pw.Text('Amount Verified: ${_ghsAscii(payment.amountPesewas)}',
                            style: pw.TextStyle(
                                fontWeight: pw.FontWeight.bold,
                                fontSize: 15,
                                color: PdfColor.fromHex('#15803D'))),
                        pw.SizedBox(height: 6),
                        pw.Text('Payment Method: ${payment.provider.isEmpty ? payment.method : payment.provider}',
                            style: const pw.TextStyle(fontSize: 11)),
                        pw.Text('Reference: ${payment.providerRef}',
                            style: const pw.TextStyle(fontSize: 11)),
                        pw.Text('Date: ${_shortDate(payment.createdAt)}',
                            style: const pw.TextStyle(fontSize: 11)),
                      ],
                    ),
                  ),
                  pw.BarcodeWidget(
                    barcode: pw.Barcode.qrCode(),
                    data: 'EDUTRACK|$receiptNo|${payment.studentName}|${payment.amountPesewas}',
                    width: 96,
                    height: 96,
                  ),
                ],
              ),
            ),
            pw.SizedBox(height: 18),
            pw.Text(
              'Authenticity Verification: Verify code "$receiptNo" in the EduTrack Parent app or school bursar office.',
              style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700),
            ),
          ],
        ),
      ),
    );

    final bytes = await doc.save();
    await Printing.sharePdf(
      bytes: bytes,
      filename: 'Receipt_${receiptNo.replaceAll(' ', '_')}.pdf',
      subject: '$schoolName Official Receipt $receiptNo',
    );
  }

  static Future<void> shareStatementPdf({
    required String schoolName,
    required String guardianName,
    required List<ParentChild> children,
    required List<BillItem> bills,
    required List<PaymentItem> payments,
  }) async {
    final doc = pw.Document();
    final verifiedPayments = payments.where((p) => p.status == 'verified').toList();
    final totalBilled = children.fold<int>(0, (s, c) => s + c.billedPesewas);
    final totalPaid = children.fold<int>(0, (s, c) => s + c.paidPesewas);
    final balance = totalBilled - totalPaid;

    final rows = <List<String>>[];
    for (final b in bills) {
      rows.add([
        _shortDate(b.issuedAt),
        b.studentName,
        'Bill ${b.billNo} (${b.termName})',
        _ghsAscii(b.rawTotalPesewas),
        b.discountPesewas > 0 ? '-${_ghsAscii(b.discountPesewas)}' : '—',
      ]);
    }
    for (final p in verifiedPayments) {
      rows.add([
        _shortDate(p.createdAt),
        p.studentName,
        'Payment ${p.receiptNo ?? p.providerRef} (${p.provider.isEmpty ? p.method : p.provider})',
        '—',
        '-${_ghsAscii(p.amountPesewas)}',
      ]);
    }

    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(28),
        build: (ctx) => [
          pw.Text('$schoolName — OFFICIAL ACCOUNT STATEMENT',
              style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 15)),
          pw.SizedBox(height: 4),
          pw.Text(
              'Guardian: $guardianName · Generated ${DateFormat('dd MMM yyyy, HH:mm').format(DateTime.now())}',
              style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700)),
          pw.SizedBox(height: 14),
          pw.Container(
            padding: const pw.EdgeInsets.all(12),
            decoration: pw.BoxDecoration(
              color: PdfColor.fromHex('#F6F7F9'),
              borderRadius: pw.BorderRadius.circular(8),
            ),
            child: pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Text('Net Billed: ${_ghsAscii(totalBilled)}',
                    style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 11)),
                pw.Text('Verified Paid: ${_ghsAscii(totalPaid)}',
                    style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 11)),
                pw.Text('Balance Due: ${_ghsAscii(balance)}',
                    style: pw.TextStyle(
                        fontWeight: pw.FontWeight.bold,
                        fontSize: 12,
                        color: PdfColor.fromHex('#2553F7'))),
              ],
            ),
          ),
          pw.SizedBox(height: 14),
          if (rows.isNotEmpty)
            pw.TableHelper.fromTextArray(
              headerStyle: pw.TextStyle(
                  fontWeight: pw.FontWeight.bold, color: PdfColors.white, fontSize: 9.5),
              headerDecoration: pw.BoxDecoration(color: PdfColor.fromHex('#111318')),
              cellStyle: const pw.TextStyle(fontSize: 9.5),
              headers: const ['Date', 'Student', 'Description', 'Charge', 'Credit / Paid'],
              data: rows,
            )
          else
            pw.Text('No bills or verified payments recorded.',
                style: const pw.TextStyle(fontSize: 11)),
        ],
      ),
    );

    final bytes = await doc.save();
    await Printing.sharePdf(
      bytes: bytes,
      filename: 'Account_Statement_${DateFormat('yyyyMMdd').format(DateTime.now())}.pdf',
      subject: '$schoolName Fee Statement',
    );
  }

  static Future<void> shareLetterPdf({
    required String schoolName,
    required String childName,
    required LetterRequestItem letter,
  }) async {
    final doc = pw.Document();
    final title = letter.letterType.replaceAll('_', ' ').toUpperCase();
    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(36),
        build: (ctx) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            pw.Text(schoolName.toUpperCase(),
                style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 16)),
            pw.Text('OFFICIAL SCHOOL OFFICE LETTER',
                style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700)),
            pw.Divider(height: 24),
            pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Text('Ref: ${letter.referenceNo.isNotEmpty ? letter.referenceNo : letter.id}',
                    style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 10.5)),
                pw.Text('Date: ${_shortDate(letter.createdAt)}',
                    style: const pw.TextStyle(fontSize: 10.5)),
              ],
            ),
            pw.SizedBox(height: 18),
            pw.Text(title,
                style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 13)),
            pw.SizedBox(height: 12),
            pw.Text(
              letter.bodyPreview.isNotEmpty
                  ? letter.bodyPreview
                  : 'This confirms $childName is an enrolled pupil at $schoolName.',
              style: const pw.TextStyle(fontSize: 11.5, lineSpacing: 4),
            ),
          ],
        ),
      ),
    );

    final bytes = await doc.save();
    await Printing.sharePdf(
      bytes: bytes,
      filename: 'Letter_${letter.referenceNo.isNotEmpty ? letter.referenceNo : letter.letterType}.pdf',
      subject: '$schoolName — $title',
    );
  }
}
