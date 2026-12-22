class SchoolBrand {
  final String? id;
  final String name;
  final String phone;
  final String email;

  const SchoolBrand({
    this.id,
    required this.name,
    required this.phone,
    required this.email,
  });

  factory SchoolBrand.fromJson(Map<String, dynamic> j) => SchoolBrand(
        id: j['id'] as String?,
        name: (j['name'] as String?)?.isNotEmpty == true
            ? j['name'] as String
            : 'EduTrack School',
        phone: (j['phone'] as String?) ?? '',
        email: (j['email'] as String?) ?? '',
      );
}

class ParentSession {
  final String accessToken;
  final String refreshToken;
  final int expiresAt;
  final String? deviceId;
  final String userId;

  const ParentSession({
    required this.accessToken,
    required this.refreshToken,
    required this.expiresAt,
    this.deviceId,
    required this.userId,
  });

  Map<String, dynamic> toJson() => {
        'access_token': accessToken,
        'refresh_token': refreshToken,
        'expires_at': expiresAt,
        'device_id': deviceId,
        'user': {'id': userId},
      };

  factory ParentSession.fromJson(Map<String, dynamic> j) {
    final user = (j['user'] as Map?)?.cast<String, dynamic>() ?? const {};
    return ParentSession(
      accessToken: (j['access_token'] as String?) ?? '',
      refreshToken: (j['refresh_token'] as String?) ?? '',
      expiresAt: (j['expires_at'] as num?)?.toInt() ?? 0,
      deviceId: j['device_id'] as String?,
      userId: (user['id'] as String?) ?? '',
    );
  }
}

class ParentProfile {
  final String userId;
  final String fullName;
  final String phone;
  final String email;
  final String? primarySchoolId;

  const ParentProfile({
    required this.userId,
    required this.fullName,
    required this.phone,
    required this.email,
    this.primarySchoolId,
  });

  factory ParentProfile.fromJson(Map<String, dynamic> j) => ParentProfile(
        userId: (j['userId'] as String?) ?? '',
        fullName: (j['fullName'] as String?) ?? 'Parent / Guardian',
        phone: (j['phone'] as String?) ?? '',
        email: (j['email'] as String?) ?? '',
        primarySchoolId: j['primarySchoolId'] as String?,
      );
}

class ParentPreferences {
  final String language;
  final bool lowDataMode;
  final bool hideAmountsWhenLocked;
  final String quietHoursStart;
  final String quietHoursEnd;
  final bool appLockEnabled;
  final int inactivityMinutes;
  final Map<String, bool> notifyPrefs;

  const ParentPreferences({
    this.language = 'en',
    this.lowDataMode = false,
    this.hideAmountsWhenLocked = true,
    this.quietHoursStart = '21:00',
    this.quietHoursEnd = '06:00',
    this.appLockEnabled = false,
    this.inactivityMinutes = 5,
    this.notifyPrefs = const {
      'absence': true,
      'late': true,
      'results': true,
      'fees_due': true,
      'payment_success': true,
      'notices': true,
      'messages': true,
    },
  });

  factory ParentPreferences.fromJson(Map<String, dynamic>? j) {
    if (j == null) return const ParentPreferences();
    final rawNotify = (j['notifyPrefs'] as Map?)?.cast<String, dynamic>() ?? {};
    final prefs = <String, bool>{};
    for (final entry in rawNotify.entries) {
      prefs[entry.key] = entry.value == true;
    }
    return ParentPreferences(
      language: (j['language'] as String?) ?? 'en',
      lowDataMode: j['lowDataMode'] == true,
      hideAmountsWhenLocked: j['hideAmountsWhenLocked'] != false,
      quietHoursStart: (j['quietHoursStart'] as String?) ?? '21:00',
      quietHoursEnd: (j['quietHoursEnd'] as String?) ?? '06:00',
      appLockEnabled: j['appLockEnabled'] == true,
      inactivityMinutes: (j['inactivityMinutes'] as num?)?.toInt() ?? 5,
      notifyPrefs: prefs.isEmpty ? const ParentPreferences().notifyPrefs : prefs,
    );
  }

  ParentPreferences copyWith({
    String? language,
    bool? lowDataMode,
    bool? hideAmountsWhenLocked,
    String? quietHoursStart,
    String? quietHoursEnd,
    bool? appLockEnabled,
    int? inactivityMinutes,
    Map<String, bool>? notifyPrefs,
  }) =>
      ParentPreferences(
        language: language ?? this.language,
        lowDataMode: lowDataMode ?? this.lowDataMode,
        hideAmountsWhenLocked: hideAmountsWhenLocked ?? this.hideAmountsWhenLocked,
        quietHoursStart: quietHoursStart ?? this.quietHoursStart,
        quietHoursEnd: quietHoursEnd ?? this.quietHoursEnd,
        appLockEnabled: appLockEnabled ?? this.appLockEnabled,
        inactivityMinutes: inactivityMinutes ?? this.inactivityMinutes,
        notifyPrefs: notifyPrefs ?? this.notifyPrefs,
      );

  Map<String, dynamic> toJson() => {
        'language': language,
        'lowDataMode': lowDataMode,
        'hideAmountsWhenLocked': hideAmountsWhenLocked,
        'quietHoursStart': quietHoursStart,
        'quietHoursEnd': quietHoursEnd,
        'appLockEnabled': appLockEnabled,
        'inactivityMinutes': inactivityMinutes,
        'notifyPrefs': notifyPrefs,
      };
}

class ParentDevice {
  final String id;
  final String deviceLabel;
  final bool isTrusted;
  final String lastActiveAt;

  const ParentDevice({
    required this.id,
    required this.deviceLabel,
    required this.isTrusted,
    required this.lastActiveAt,
  });

  factory ParentDevice.fromJson(Map<String, dynamic> j) => ParentDevice(
        id: (j['id'] as String?) ?? '',
        deviceLabel: (j['deviceLabel'] as String?) ?? 'Mobile Device',
        isTrusted: j['isTrusted'] == true,
        lastActiveAt: (j['lastActiveAt'] as String?) ?? '',
      );
}

class PlatformAppControls {
  final bool globalPaused;
  final String pauseMessage;
  const PlatformAppControls({this.globalPaused = false, this.pauseMessage = ''});
  factory PlatformAppControls.fromJson(Map<String, dynamic>? j) => PlatformAppControls(
        globalPaused: j?['globalPaused'] == true,
        pauseMessage: (j?['pauseMessage'] as String?) ?? '',
      );
}

class ParentSchool {
  final String id;
  final String name;
  final String schoolStatus;
  final bool paused;
  final String pauseBanner;
  final String phone;
  final String email;
  final String address;
  final String officeHours;
  final bool showClassPosition;
  final bool holdReportCardsForFees;
  final bool enableAttendance;
  final bool enableResults;
  final bool enableFees;
  final bool enableNotices;
  final bool enableMessages;
  final bool enableCalendar;
  final bool enableStore;
  final bool enableGate;
  final String currentTerm;

  const ParentSchool({
    required this.id,
    required this.name,
    this.schoolStatus = 'active',
    this.paused = false,
    this.pauseBanner = '',
    required this.phone,
    required this.email,
    required this.address,
    this.officeHours = 'Mon–Fri · 8:00 AM – 4:00 PM',
    required this.showClassPosition,
    required this.holdReportCardsForFees,
    this.enableAttendance = true,
    this.enableResults = true,
    this.enableFees = true,
    this.enableNotices = true,
    this.enableMessages = true,
    this.enableCalendar = true,
    this.enableStore = true,
    this.enableGate = true,
    required this.currentTerm,
  });

  factory ParentSchool.fromJson(Map<String, dynamic> j) => ParentSchool(
        id: (j['id'] as String?) ?? '',
        name: (j['name'] as String?) ?? 'EduTrack School',
        schoolStatus: (j['schoolStatus'] as String?) ?? 'active',
        paused: j['paused'] == true,
        pauseBanner: (j['pauseBanner'] as String?) ?? '',
        phone: (j['phone'] as String?) ?? '',
        email: (j['email'] as String?) ?? '',
        address: (j['address'] as String?) ?? '',
        officeHours: (j['officeHours'] as String?)?.isNotEmpty == true
            ? j['officeHours'] as String
            : 'Mon–Fri · 8:00 AM – 4:00 PM',
        showClassPosition: j['showClassPosition'] != false,
        holdReportCardsForFees: j['holdReportCardsForFees'] == true,
        enableAttendance: j['enableAttendance'] != false,
        enableResults: j['enableResults'] != false,
        enableFees: j['enableFees'] != false,
        enableNotices: j['enableNotices'] != false,
        enableMessages: j['enableMessages'] != false,
        enableCalendar: j['enableCalendar'] != false,
        enableStore: j['enableStore'] != false,
        enableGate: j['enableGate'] != false,
        currentTerm: (j['currentTerm'] as String?) ?? '',
      );
}

class CoGuardian {
  final String name;
  final String relationship;
  const CoGuardian({required this.name, required this.relationship});
  factory CoGuardian.fromJson(Map<String, dynamic> j) => CoGuardian(
        name: (j['name'] as String?) ?? '',
        relationship: (j['relationship'] as String?) ?? '',
      );
}

class ParentChild {
  final String id;
  final String schoolId;
  final String schoolName;
  final String admissionNo;
  final String fullName;
  final String status;
  final String gender;
  final String house;
  final String relationship;
  final bool isPrimaryGuardian;
  final bool isFeePayer;
  final String className;
  final String classTeacherName;
  final List<CoGuardian> coGuardians;
  final int billedPesewas;
  final int paidPesewas;

  const ParentChild({
    required this.id,
    required this.schoolId,
    required this.schoolName,
    required this.admissionNo,
    required this.fullName,
    required this.status,
    required this.gender,
    required this.house,
    required this.relationship,
    required this.isPrimaryGuardian,
    required this.isFeePayer,
    required this.className,
    required this.classTeacherName,
    required this.coGuardians,
    required this.billedPesewas,
    required this.paidPesewas,
  });

  int get balancePesewas => billedPesewas - paidPesewas;

  String get initials {
    final parts = fullName.trim().split(RegExp(r'\s+')).where((e) => e.isNotEmpty).toList();
    if (parts.isEmpty) return 'ST';
    return parts.take(2).map((e) => e[0].toUpperCase()).join();
  }

  factory ParentChild.fromJson(Map<String, dynamic> j) => ParentChild(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        schoolName: (j['schoolName'] as String?) ?? '',
        admissionNo: (j['admissionNo'] as String?) ?? '',
        fullName: (j['fullName'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'active',
        gender: (j['gender'] as String?) ?? '',
        house: (j['house'] as String?) ?? '',
        relationship: (j['relationship'] as String?) ?? 'guardian',
        isPrimaryGuardian: j['isPrimaryGuardian'] == true,
        isFeePayer: j['isFeePayer'] == true,
        className: (j['className'] as String?) ?? 'Unassigned',
        classTeacherName: (j['classTeacherName'] as String?) ?? 'Class Teacher',
        coGuardians: ((j['coGuardians'] as List?) ?? const [])
            .map((e) => CoGuardian.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
        billedPesewas: (j['billedPesewas'] as num?)?.toInt() ?? 0,
        paidPesewas: (j['paidPesewas'] as num?)?.toInt() ?? 0,
      );
}

class PendingLinkItem {
  final String id;
  final String schoolId;
  final String studentName;
  final String relationship;
  final String status;

  const PendingLinkItem({
    required this.id,
    required this.schoolId,
    required this.studentName,
    required this.relationship,
    required this.status,
  });

  factory PendingLinkItem.fromJson(Map<String, dynamic> j) => PendingLinkItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        studentName: (j['studentName'] as String?) ?? '',
        relationship: (j['relationship'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'pending',
      );
}

class AttendanceRecordItem {
  final String id;
  final String schoolId;
  final String studentId;
  final String date;
  final String status;
  final String reason;
  final String recordedBy;

  const AttendanceRecordItem({
    required this.id,
    required this.schoolId,
    required this.studentId,
    required this.date,
    required this.status,
    required this.reason,
    required this.recordedBy,
  });

  factory AttendanceRecordItem.fromJson(Map<String, dynamic> j) =>
      AttendanceRecordItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        studentId: (j['studentId'] as String?) ?? '',
        date: (j['date'] as String?) ?? '',
        status: (j['status'] as String?) ?? '',
        reason: (j['reason'] as String?) ?? '',
        recordedBy: (j['recordedBy'] as String?) ?? 'Class Teacher',
      );
}

class AbsenceNoteItem {
  final String id;
  final String studentId;
  final String date;
  final String reason;
  final String status;

  const AbsenceNoteItem({
    required this.id,
    required this.studentId,
    required this.date,
    required this.reason,
    required this.status,
  });

  factory AbsenceNoteItem.fromJson(Map<String, dynamic> j) => AbsenceNoteItem(
        id: (j['id'] as String?) ?? '',
        studentId: (j['studentId'] as String?) ?? '',
        date: (j['date'] as String?) ?? '',
        reason: (j['reason'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'pending',
      );
}

class SubjectScoreItem {
  final String subjectName;
  final String score;
  final String grade;
  final String remark;

  const SubjectScoreItem({
    required this.subjectName,
    required this.score,
    required this.grade,
    required this.remark,
  });

  factory SubjectScoreItem.fromJson(Map<String, dynamic> j) => SubjectScoreItem(
        subjectName: (j['subjectName'] as String?) ?? '',
        score: (j['score'] as String?) ?? '0.00',
        grade: (j['grade'] as String?) ?? '—',
        remark: (j['remark'] as String?) ?? '',
      );
}

class ReportCardItem {
  final String id;
  final String schoolId;
  final String studentId;
  final String termName;
  final String academicYearName;
  final String status;
  final int version;
  final String referenceCode;
  final String averageScore;
  final int? classRank;
  final String headteacherRemark;
  final String classTeacherRemark;
  final String nextTermDate;
  final bool isHeldForFees;
  final List<SubjectScoreItem> subjects;

  const ReportCardItem({
    required this.id,
    required this.schoolId,
    required this.studentId,
    required this.termName,
    required this.academicYearName,
    required this.status,
    required this.version,
    required this.referenceCode,
    required this.averageScore,
    this.classRank,
    required this.headteacherRemark,
    required this.classTeacherRemark,
    required this.nextTermDate,
    required this.isHeldForFees,
    required this.subjects,
  });

  factory ReportCardItem.fromJson(Map<String, dynamic> j) => ReportCardItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        studentId: (j['studentId'] as String?) ?? '',
        termName: (j['termName'] as String?) ?? '',
        academicYearName: (j['academicYearName'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'published',
        version: (j['version'] as num?)?.toInt() ?? 1,
        referenceCode: (j['referenceCode'] as String?) ?? '',
        averageScore: (j['averageScore'] as String?) ?? '0.00',
        classRank: (j['classRank'] as num?)?.toInt(),
        headteacherRemark: (j['headteacherRemark'] as String?) ?? '',
        classTeacherRemark: (j['classTeacherRemark'] as String?) ?? '',
        nextTermDate: (j['nextTermDate'] as String?) ?? '',
        isHeldForFees: j['isHeldForFees'] == true,
        subjects: ((j['subjects'] as List?) ?? const [])
            .map((e) => SubjectScoreItem.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
      );
}

class BillLineItem {
  final String id;
  final String description;
  final int amountPesewas;
  const BillLineItem({
    required this.id,
    required this.description,
    required this.amountPesewas,
  });
  factory BillLineItem.fromJson(Map<String, dynamic> j) => BillLineItem(
        id: (j['id'] as String?) ?? '',
        description: (j['description'] as String?) ?? '',
        amountPesewas: (j['amountPesewas'] as num?)?.toInt() ?? 0,
      );
}

class BillDiscountItem {
  final String kind;
  final String reason;
  final int amountPesewas;
  const BillDiscountItem({
    required this.kind,
    required this.reason,
    required this.amountPesewas,
  });
  factory BillDiscountItem.fromJson(Map<String, dynamic> j) => BillDiscountItem(
        kind: (j['kind'] as String?) ?? 'discount',
        reason: (j['reason'] as String?) ?? 'Approved adjustment',
        amountPesewas: (j['amountPesewas'] as num?)?.toInt() ?? 0,
      );
}

class BillItem {
  final String id;
  final String studentId;
  final String studentName;
  final String termName;
  final String billNo;
  final String dueOn;
  final int rawTotalPesewas;
  final int discountPesewas;
  final String issuedAt;
  final List<BillLineItem> lines;
  final List<BillDiscountItem> discounts;

  const BillItem({
    required this.id,
    required this.studentId,
    required this.studentName,
    required this.termName,
    required this.billNo,
    this.dueOn = '',
    required this.rawTotalPesewas,
    required this.discountPesewas,
    required this.issuedAt,
    required this.lines,
    this.discounts = const [],
  });

  int get netTotalPesewas => rawTotalPesewas - discountPesewas;

  factory BillItem.fromJson(Map<String, dynamic> j) => BillItem(
        id: (j['id'] as String?) ?? '',
        studentId: (j['studentId'] as String?) ?? '',
        studentName: (j['studentName'] as String?) ?? '',
        termName: (j['termName'] as String?) ?? '',
        billNo: (j['billNo'] as String?) ?? '',
        dueOn: (j['dueOn'] as String?) ?? '',
        rawTotalPesewas: (j['rawTotalPesewas'] as num?)?.toInt() ?? 0,
        discountPesewas: (j['discountPesewas'] as num?)?.toInt() ?? 0,
        issuedAt: (j['issuedAt'] as String?) ?? '',
        lines: ((j['lines'] as List?) ?? const [])
            .map((e) => BillLineItem.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
        discounts: ((j['discounts'] as List?) ?? const [])
            .map((e) => BillDiscountItem.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
      );
}

class PaymentItem {
  final String id;
  final String schoolId;
  final String studentId;
  final String studentName;
  final int amountPesewas;
  final String method;
  final String status;
  final String provider;
  final String providerRef;
  final String failureReason;
  final String createdAt;
  final String? receiptNo;

  const PaymentItem({
    required this.id,
    required this.schoolId,
    required this.studentId,
    required this.studentName,
    required this.amountPesewas,
    required this.method,
    required this.status,
    required this.provider,
    required this.providerRef,
    required this.failureReason,
    required this.createdAt,
    this.receiptNo,
  });

  factory PaymentItem.fromJson(Map<String, dynamic> j) => PaymentItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        studentId: (j['studentId'] as String?) ?? '',
        studentName: (j['studentName'] as String?) ?? '',
        amountPesewas: (j['amountPesewas'] as num?)?.toInt() ?? 0,
        method: (j['method'] as String?) ?? '',
        status: (j['status'] as String?) ?? '',
        provider: (j['provider'] as String?) ?? '',
        providerRef: (j['providerRef'] as String?) ?? '',
        failureReason: (j['failureReason'] as String?) ?? '',
        createdAt: (j['createdAt'] as String?) ?? '',
        receiptNo: j['receiptNo'] as String?,
      );
}

class FeeScheduleLineItem {
  final String name;
  final int amountPesewas;
  final bool isOptional;
  final String? dueOn;
  const FeeScheduleLineItem({
    required this.name,
    required this.amountPesewas,
    this.isOptional = false,
    this.dueOn,
  });
  factory FeeScheduleLineItem.fromJson(Map<String, dynamic> j) =>
      FeeScheduleLineItem(
        name: (j['name'] as String?) ?? '',
        amountPesewas: (j['amountPesewas'] as num?)?.toInt() ?? 0,
        isOptional: j['isOptional'] == true,
        dueOn: j['dueOn'] as String?,
      );
}

class FeeScheduleItem {
  final String id;
  final String name;
  final String termName;
  final int totalPesewas;
  final String? dueOn;
  final List<FeeScheduleLineItem> items;
  const FeeScheduleItem({
    required this.id,
    required this.name,
    required this.termName,
    required this.totalPesewas,
    this.dueOn,
    this.items = const [],
  });
  factory FeeScheduleItem.fromJson(Map<String, dynamic> j) => FeeScheduleItem(
        id: (j['id'] as String?) ?? '',
        name: (j['name'] as String?) ?? '',
        termName: (j['termName'] as String?) ?? '',
        totalPesewas: (j['totalPesewas'] as num?)?.toInt() ?? 0,
        dueOn: j['dueOn'] as String?,
        items: ((j['items'] as List?) ?? const [])
            .map((e) => FeeScheduleLineItem.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
      );
}

class NoticeItem {
  final String id;
  final String schoolId;
  final String category;
  final String subject;
  final String body;
  final String senderName;
  final String sentAt;
  final bool acknowledged;

  const NoticeItem({
    required this.id,
    required this.schoolId,
    this.category = 'General',
    required this.subject,
    required this.body,
    required this.senderName,
    required this.sentAt,
    required this.acknowledged,
  });

  factory NoticeItem.fromJson(Map<String, dynamic> j) => NoticeItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        category: (j['category'] as String?) ?? 'General',
        subject: (j['subject'] as String?) ?? 'Notice',
        body: (j['body'] as String?) ?? '',
        senderName: (j['senderName'] as String?) ?? 'School Office',
        sentAt: (j['sentAt'] as String?) ?? '',
        acknowledged: j['acknowledged'] == true,
      );
}

class EventItem {
  final String id;
  final String title;
  final String description;
  final String eventDate;
  final String eventType;
  const EventItem({
    required this.id,
    required this.title,
    required this.description,
    required this.eventDate,
    required this.eventType,
  });
  factory EventItem.fromJson(Map<String, dynamic> j) => EventItem(
        id: (j['id'] as String?) ?? '',
        title: (j['title'] as String?) ?? '',
        description: (j['description'] as String?) ?? '',
        eventDate: (j['eventDate'] as String?) ?? '',
        eventType: (j['eventType'] as String?) ?? 'event',
      );
}

class MessageReplyItem {
  final String id;
  final String senderName;
  final String body;
  final String createdAt;
  const MessageReplyItem({
    required this.id,
    required this.senderName,
    required this.body,
    required this.createdAt,
  });
  factory MessageReplyItem.fromJson(Map<String, dynamic> j) => MessageReplyItem(
        id: (j['id'] as String?) ?? '',
        senderName: (j['senderName'] as String?) ?? 'Staff',
        body: (j['body'] as String?) ?? '',
        createdAt: (j['createdAt'] as String?) ?? '',
      );
}

class MessageItem {
  final String id;
  final String? studentId;
  final String subject;
  final String body;
  final String attachmentName;
  final String status;
  final String createdAt;
  final List<MessageReplyItem> replies;
  const MessageItem({
    required this.id,
    this.studentId,
    required this.subject,
    required this.body,
    this.attachmentName = '',
    required this.status,
    required this.createdAt,
    required this.replies,
  });
  factory MessageItem.fromJson(Map<String, dynamic> j) => MessageItem(
        id: (j['id'] as String?) ?? '',
        studentId: j['studentId'] as String?,
        subject: (j['subject'] as String?) ?? 'Message',
        body: (j['body'] as String?) ?? '',
        attachmentName: (j['attachmentName'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'unread',
        createdAt: (j['createdAt'] as String?) ?? '',
        replies: ((j['replies'] as List?) ?? const [])
            .map((e) => MessageReplyItem.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
      );
}

class MeetingRequestItem {
  final String id;
  final String studentId;
  final String withRole;
  final String preferredDate;
  final String preferredTime;
  final String reason;
  final String status;
  final String proposedSlot;
  const MeetingRequestItem({
    required this.id,
    required this.studentId,
    required this.withRole,
    required this.preferredDate,
    required this.preferredTime,
    required this.reason,
    required this.status,
    required this.proposedSlot,
  });
  factory MeetingRequestItem.fromJson(Map<String, dynamic> j) =>
      MeetingRequestItem(
        id: (j['id'] as String?) ?? '',
        studentId: (j['studentId'] as String?) ?? '',
        withRole: (j['withRole'] as String?) ?? '',
        preferredDate: (j['preferredDate'] as String?) ?? '',
        preferredTime: (j['preferredTime'] as String?) ?? '',
        reason: (j['reason'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'pending',
        proposedSlot: (j['proposedSlot'] as String?) ?? '',
      );
}

class ConsentFormItem {
  final String id;
  final String title;
  final String description;
  final String? dueOn;
  final List<String> signedStudents;
  const ConsentFormItem({
    required this.id,
    required this.title,
    required this.description,
    this.dueOn,
    required this.signedStudents,
  });
  factory ConsentFormItem.fromJson(Map<String, dynamic> j) => ConsentFormItem(
        id: (j['id'] as String?) ?? '',
        title: (j['title'] as String?) ?? '',
        description: (j['description'] as String?) ?? '',
        dueOn: j['dueOn'] as String?,
        signedStudents: ((j['signedStudents'] as List?) ?? const [])
            .map((e) => e.toString())
            .toList(),
      );
}

class LetterRequestItem {
  final String id;
  final String? studentId;
  final String letterType;
  final String status;
  final String createdAt;
  final String referenceNo;
  final String bodyPreview;
  const LetterRequestItem({
    required this.id,
    this.studentId,
    required this.letterType,
    required this.status,
    required this.createdAt,
    this.referenceNo = '',
    this.bodyPreview = '',
  });
  factory LetterRequestItem.fromJson(Map<String, dynamic> j) =>
      LetterRequestItem(
        id: (j['id'] as String?) ?? '',
        studentId: j['studentId'] as String?,
        letterType: (j['letterType'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'pending',
        createdAt: (j['createdAt'] as String?) ?? '',
        referenceNo: (j['referenceNo'] as String?) ?? '',
        bodyPreview: (j['bodyPreview'] as String?) ?? '',
      );
}

class CollectorItem {
  final String id;
  final String name;
  final String relationship;
  final String phone;
  final String validFrom;
  final String validTo;
  final String photoNote;
  final String status;
  const CollectorItem({
    required this.id,
    required this.name,
    required this.relationship,
    required this.phone,
    required this.validFrom,
    required this.validTo,
    this.photoNote = '',
    required this.status,
  });
  factory CollectorItem.fromJson(Map<String, dynamic> j) => CollectorItem(
        id: (j['id'] as String?) ?? '',
        name: (j['name'] as String?) ?? '',
        relationship: (j['relationship'] as String?) ?? '',
        phone: (j['phone'] as String?) ?? '',
        validFrom: (j['validFrom'] as String?) ?? '',
        validTo: (j['validTo'] as String?) ?? '',
        photoNote: (j['photoNote'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'pending',
      );
}

class PickupHistoryItem {
  final String id;
  final String studentId;
  final String studentName;
  final String collectorName;
  final String relationship;
  final String gateNote;
  final String verifiedBy;
  final String pickedUpAt;
  const PickupHistoryItem({
    required this.id,
    required this.studentId,
    required this.studentName,
    required this.collectorName,
    required this.relationship,
    required this.gateNote,
    required this.verifiedBy,
    required this.pickedUpAt,
  });
  factory PickupHistoryItem.fromJson(Map<String, dynamic> j) => PickupHistoryItem(
        id: (j['id'] as String?) ?? '',
        studentId: (j['studentId'] as String?) ?? '',
        studentName: (j['studentName'] as String?) ?? '',
        collectorName: (j['collectorName'] as String?) ?? '',
        relationship: (j['relationship'] as String?) ?? '',
        gateNote: (j['gateNote'] as String?) ?? '',
        verifiedBy: (j['verifiedBy'] as String?) ?? 'Gate Desk',
        pickedUpAt: (j['pickedUpAt'] as String?) ?? '',
      );
}

class StoreProductItem {
  final String id;
  final String schoolId;
  final String sku;
  final String name;
  final String category;
  final int pricePesewas;
  final int stockQty;
  const StoreProductItem({
    required this.id,
    required this.schoolId,
    required this.sku,
    required this.name,
    required this.category,
    required this.pricePesewas,
    required this.stockQty,
  });
  factory StoreProductItem.fromJson(Map<String, dynamic> j) => StoreProductItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        sku: (j['sku'] as String?) ?? '',
        name: (j['name'] as String?) ?? '',
        category: (j['category'] as String?) ?? 'General',
        pricePesewas: (j['pricePesewas'] as num?)?.toInt() ?? 0,
        stockQty: (j['stockQty'] as num?)?.toInt() ?? 0,
      );
}

class StoreOrderItemLine {
  final String productName;
  final int qty;
  final int lineTotalPesewas;
  const StoreOrderItemLine({
    required this.productName,
    required this.qty,
    required this.lineTotalPesewas,
  });
  factory StoreOrderItemLine.fromJson(Map<String, dynamic> j) => StoreOrderItemLine(
        productName: (j['productName'] as String?) ?? '',
        qty: (j['qty'] as num?)?.toInt() ?? 0,
        lineTotalPesewas: (j['lineTotalPesewas'] as num?)?.toInt() ?? 0,
      );
}

class StoreOrderItem {
  final String id;
  final String schoolId;
  final String studentId;
  final String studentName;
  final String orderNo;
  final String paymentMode;
  final String status;
  final int totalPesewas;
  final String note;
  final String createdAt;
  final List<StoreOrderItemLine> items;
  const StoreOrderItem({
    required this.id,
    required this.schoolId,
    required this.studentId,
    required this.studentName,
    required this.orderNo,
    required this.paymentMode,
    required this.status,
    required this.totalPesewas,
    required this.note,
    required this.createdAt,
    required this.items,
  });
  factory StoreOrderItem.fromJson(Map<String, dynamic> j) => StoreOrderItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        studentId: (j['studentId'] as String?) ?? '',
        studentName: (j['studentName'] as String?) ?? '',
        orderNo: (j['orderNo'] as String?) ?? '',
        paymentMode: (j['paymentMode'] as String?) ?? 'pay_on_pickup',
        status: (j['status'] as String?) ?? 'placed',
        totalPesewas: (j['totalPesewas'] as num?)?.toInt() ?? 0,
        note: (j['note'] as String?) ?? '',
        createdAt: (j['createdAt'] as String?) ?? '',
        items: ((j['items'] as List?) ?? const [])
            .map((e) => StoreOrderItemLine.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
      );
}

class PollItem {
  final String id;
  final String schoolId;
  final String question;
  final String description;
  final List<String> options;
  final String? closesOn;
  final String status;
  final String? myVote;
  const PollItem({
    required this.id,
    required this.schoolId,
    required this.question,
    required this.description,
    required this.options,
    this.closesOn,
    required this.status,
    this.myVote,
  });
  factory PollItem.fromJson(Map<String, dynamic> j) => PollItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        question: (j['question'] as String?) ?? '',
        description: (j['description'] as String?) ?? '',
        options: ((j['options'] as List?) ?? const []).map((e) => e.toString()).toList(),
        closesOn: j['closesOn'] as String?,
        status: (j['status'] as String?) ?? 'open',
        myVote: j['myVote'] as String?,
      );
}

class AdmissionApplicationItem {
  final String id;
  final String schoolId;
  final String childName;
  final String dateOfBirth;
  final String gender;
  final String targetClass;
  final String status;
  final String createdAt;
  const AdmissionApplicationItem({
    required this.id,
    required this.schoolId,
    required this.childName,
    required this.dateOfBirth,
    required this.gender,
    required this.targetClass,
    required this.status,
    required this.createdAt,
  });
  factory AdmissionApplicationItem.fromJson(Map<String, dynamic> j) =>
      AdmissionApplicationItem(
        id: (j['id'] as String?) ?? '',
        schoolId: (j['schoolId'] as String?) ?? '',
        childName: (j['childName'] as String?) ?? '',
        dateOfBirth: (j['dateOfBirth'] as String?) ?? '',
        gender: (j['gender'] as String?) ?? '',
        targetClass: (j['targetClass'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'submitted',
        createdAt: (j['createdAt'] as String?) ?? '',
      );
}

class ParentFeed {
  final ParentProfile profile;
  final PlatformAppControls platformControls;
  final ParentPreferences preferences;
  final List<ParentDevice> devices;
  final List<ParentSchool> schools;
  final List<ParentChild> children;
  final List<PendingLinkItem> pendingLinks;
  final List<AttendanceRecordItem> attendance;
  final List<AbsenceNoteItem> absenceNotes;
  final List<ReportCardItem> reportCards;
  final List<BillItem> bills;
  final List<PaymentItem> payments;
  final List<FeeScheduleItem> feeSchedules;
  final List<NoticeItem> notices;
  final List<EventItem> events;
  final List<MessageItem> messages;
  final List<MeetingRequestItem> meetingRequests;
  final List<ConsentFormItem> consentForms;
  final List<LetterRequestItem> letterRequests;
  final List<CollectorItem> collectors;
  final List<PickupHistoryItem> pickupHistory;
  final List<StoreProductItem> storeProducts;
  final List<StoreOrderItem> storeOrders;
  final List<PollItem> polls;
  final List<AdmissionApplicationItem> admissions;

  const ParentFeed({
    required this.profile,
    this.platformControls = const PlatformAppControls(),
    required this.preferences,
    required this.devices,
    required this.schools,
    required this.children,
    required this.pendingLinks,
    required this.attendance,
    required this.absenceNotes,
    required this.reportCards,
    required this.bills,
    required this.payments,
    required this.feeSchedules,
    required this.notices,
    required this.events,
    required this.messages,
    required this.meetingRequests,
    required this.consentForms,
    required this.letterRequests,
    required this.collectors,
    this.pickupHistory = const [],
    this.storeProducts = const [],
    this.storeOrders = const [],
    this.polls = const [],
    this.admissions = const [],
  });

  factory ParentFeed.fromJson(Map<String, dynamic> j) {
    List<T> mapList<T>(String key, T Function(Map<String, dynamic>) fn) {
      final raw = (j[key] as List?) ?? const [];
      return raw.map((e) => fn((e as Map).cast<String, dynamic>())).toList();
    }

    return ParentFeed(
      profile: ParentProfile.fromJson(
          (j['profile'] as Map?)?.cast<String, dynamic>() ?? const {}),
      platformControls: PlatformAppControls.fromJson(
          (j['platformControls'] as Map?)?.cast<String, dynamic>()),
      preferences: ParentPreferences.fromJson(
          (j['preferences'] as Map?)?.cast<String, dynamic>()),
      devices: mapList('devices', ParentDevice.fromJson),
      schools: mapList('schools', ParentSchool.fromJson),
      children: mapList('children', ParentChild.fromJson),
      pendingLinks: mapList('pendingLinks', PendingLinkItem.fromJson),
      attendance: mapList('attendance', AttendanceRecordItem.fromJson),
      absenceNotes: mapList('absenceNotes', AbsenceNoteItem.fromJson),
      reportCards: mapList('reportCards', ReportCardItem.fromJson),
      bills: mapList('bills', BillItem.fromJson),
      payments: mapList('payments', PaymentItem.fromJson),
      feeSchedules: mapList('feeSchedules', FeeScheduleItem.fromJson),
      notices: mapList('notices', NoticeItem.fromJson),
      events: mapList('events', EventItem.fromJson),
      messages: mapList('messages', MessageItem.fromJson),
      meetingRequests: mapList('meetingRequests', MeetingRequestItem.fromJson),
      consentForms: mapList('consentForms', ConsentFormItem.fromJson),
      letterRequests: mapList('letterRequests', LetterRequestItem.fromJson),
      collectors: mapList('collectors', CollectorItem.fromJson),
      pickupHistory: mapList('pickupHistory', PickupHistoryItem.fromJson),
      storeProducts: mapList('storeProducts', StoreProductItem.fromJson),
      storeOrders: mapList('storeOrders', StoreOrderItem.fromJson),
      polls: mapList('polls', PollItem.fromJson),
      admissions: mapList('admissions', AdmissionApplicationItem.fromJson),
    );
  }
}
