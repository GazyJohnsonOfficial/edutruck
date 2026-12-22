import { getSupabase } from './supabase';
import { toAppError } from './errors';

async function rpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw toAppError(error);
  return data as T;
}

export interface FinanceWorkspaceFeed {
  school: {
    id: string;
    name: string;
    academicYear: string;
    academicYearId: string | null;
    currentTerm: string;
    termId: string | null;
    startsOn: string | null;
    endsOn: string | null;
  };
  profile: {
    userId: string;
    membershipId: string | null;
    fullName: string;
    email: string;
    phone: string;
    avatarUrl: string;
    bannerUrl: string;
    aal: string;
    mfaEnabled: boolean;
  };
  academicYears: Array<{ id: string; name: string; isCurrent: boolean }>;
  terms: Array<{
    id: string;
    name: string;
    academicYearId: string;
    startsOn: string;
    endsOn: string;
    status: string;
  }>;
  levels: Array<{ id: string; name: string; ordinal: number }>;
  classes: Array<{ id: string; name: string; levelId: string | null; levelName: string }>;
  feeItems: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    isOptional: boolean;
  }>;
  feeStructures: Array<{
    id: string;
    name: string;
    academicYearId: string;
    academicYearName: string;
    termId: string;
    termName: string;
    levelId: string | null;
    levelName: string;
    classId: string | null;
    className: string;
    studentType: 'all' | 'new' | 'continuing' | string;
    dueOn: string | null;
    status: 'draft' | 'active' | 'archived' | string;
    totalPesewas: number;
    items: Array<{
      id: string;
      feeItemId: string;
      feeItemName: string;
      feeItemCode: string;
      isOptional: boolean;
      amountPesewas: number;
      dueOn: string | null;
    }>;
  }>;
  bills: Array<{
    id: string;
    billNo: string;
    studentId: string;
    studentName: string;
    admissionNo: string;
    className: string;
    termId: string;
    termName: string;
    structureName: string;
    status: string;
    issuedAt: string;
    rawTotalPesewas: number;
    billedPesewas: number;
    paidPesewas: number;
    balancePesewas: number;
    lines: Array<{ id: string; description: string; amountPesewas: number }>;
  }>;
  students: Array<{
    id: string;
    admissionNo: string;
    fullName: string;
    status: string;
    classId: string | null;
    className: string;
    levelName: string;
    billedPesewas: number;
    paidPesewas: number;
    balancePesewas: number;
    primaryGuardianName: string;
    primaryGuardianPhone: string;
  }>;
  payments: Array<{
    id: string;
    studentId: string;
    studentName: string;
    admissionNo: string;
    payerName: string;
    payerPhone: string;
    method: 'cash' | 'mobile_money' | 'bank' | 'card' | 'online' | string;
    amountPesewas: number;
    status: 'pending' | 'verified' | 'failed' | 'reversed' | string;
    provider: string | null;
    providerRef: string | null;
    reference: string | null;
    isUnmatched: boolean;
    failureReason: string | null;
    cashierSessionId: string | null;
    receiptId: string | null;
    receiptNo: string | null;
    isDuplicateReceipt: boolean;
    reprintCount: number;
    createdAt: string;
    verifiedAt: string | null;
  }>;
  cashierSessions: Array<{
    id: string;
    cashierMembershipId: string;
    cashierName: string;
    isMine: boolean;
    openedAt: string;
    closedAt: string | null;
    openingFloatPesewas: number;
    countedCashPesewas: number | null;
    expectedCashPesewas: number | null;
    variancePesewas: number | null;
    explanation: string | null;
    status: 'open' | 'closed' | string;
  }>;
  adjustments: Array<{
    id: string;
    billId: string;
    billNo: string;
    studentName: string;
    kind: 'discount' | 'waiver' | 'charge' | string;
    amountPesewas: number;
    reason: string;
    status: 'pending' | 'approved' | 'rejected' | string;
    requestedByName: string;
    createdAt: string;
    decidedAt: string | null;
  }>;
  refunds: Array<{
    id: string;
    paymentId: string;
    billId: string | null;
    studentName: string;
    amountPesewas: number;
    reason: string;
    status: 'pending' | 'approved' | 'rejected' | string;
    requestedByName: string;
    createdAt: string;
    decidedAt: string | null;
  }>;
  reconciliations: Array<{
    id: string;
    businessDate: string;
    expectedPesewas: number;
    countedPesewas: number;
    variancePesewas: number;
    explanation: string | null;
    status: string;
    createdAt: string;
  }>;
  reminderRuns: Array<{
    id: string;
    kind: string;
    sentCount: number;
    costEstimatePesewas: number;
    createdAt: string;
  }>;
  dailyChart: Array<{ label: string; collectedPesewas: number; count: number }>;
  methodMix: Array<{ method: string; totalPesewas: number; count: number }>;
  auditLogs: Array<{
    id: string;
    at: string;
    action: string;
    tableName: string;
    recordId: string;
    actorName: string;
  }>;
}

export function financeWorkspaceFeed(schoolId: string) {
  return rpc<FinanceWorkspaceFeed>('finance_workspace_feed', { p_school: schoolId });
}

export function financeUpsertFeeItem(input: {
  schoolId: string;
  code: string;
  name: string;
  category: string;
  isOptional: boolean;
  id?: string | undefined;
}) {
  return rpc<string>('finance_upsert_fee_item', {
    p_school: input.schoolId,
    p_code: input.code,
    p_name: input.name,
    p_category: input.category,
    p_is_optional: input.isOptional,
    p_id: input.id ?? null,
  });
}

export function financeSaveFeeStructure(input: {
  schoolId: string;
  yearId: string;
  termId: string;
  levelId?: string | undefined;
  classId?: string | undefined;
  name: string;
  studentType: 'all' | 'new' | 'continuing';
  dueOn?: string | undefined;
  status: 'draft' | 'active' | 'archived';
  items: Array<{ feeItemId: string; amountPesewas: number }>;
  id?: string | undefined;
}) {
  return rpc<string>('finance_save_fee_structure', {
    p_school: input.schoolId,
    p_year: input.yearId,
    p_term: input.termId,
    p_level: input.levelId ?? null,
    p_class: input.classId ?? null,
    p_name: input.name,
    p_student_type: input.studentType,
    p_due_on: input.dueOn ?? null,
    p_status: input.status,
    p_items: input.items,
    p_id: input.id ?? null,
  });
}

export function financeGenerateBills(structureId: string, classIds: string[]) {
  return rpc<number>('generate_bills', {
    p_structure: structureId,
    p_class_ids: classIds,
  });
}

export function financeRecordPayment(input: {
  schoolId: string;
  studentId: string;
  amountPesewas: number;
  method: 'cash' | 'mobile_money' | 'bank' | 'card' | 'online';
  payerName?: string | undefined;
  payerPhone?: string | undefined;
  idempotencyKey: string;
  cashierSessionId?: string | undefined;
}) {
  return rpc<string>('record_payment', {
    p_school: input.schoolId,
    p_student: input.studentId,
    p_amount_pesewas: input.amountPesewas,
    p_method: input.method,
    p_payer_name: input.payerName ?? null,
    p_payer_phone: input.payerPhone ?? null,
    p_idempotency_key: input.idempotencyKey,
    p_cashier_session: input.cashierSessionId ?? null,
  });
}

export function financeVerifyPayment(paymentId: string) {
  return rpc<string>('verify_payment', { p_payment: paymentId });
}

export function financeMarkPaymentFailed(schoolId: string, paymentId: string, reason: string) {
  return rpc<{ success: boolean }>('finance_mark_payment_failed', {
    p_school: schoolId,
    p_payment: paymentId,
    p_reason: reason,
  });
}

export function financeOpenCashierSession(schoolId: string, openingFloatPesewas: number) {
  return rpc<string>('finance_open_cashier_session', {
    p_school: schoolId,
    p_opening_float_pesewas: openingFloatPesewas,
  });
}

export function financeCloseCashierSession(input: {
  schoolId: string;
  sessionId: string;
  countedCashPesewas: number;
  explanation?: string | undefined;
}) {
  return rpc<{ expectedPesewas: number; countedPesewas: number; variancePesewas: number }>(
    'finance_close_cashier_session',
    {
      p_school: input.schoolId,
      p_session: input.sessionId,
      p_counted_cash_pesewas: input.countedCashPesewas,
      p_explanation: input.explanation ?? null,
    },
  );
}

export function financeReprintReceipt(schoolId: string, receiptId: string) {
  return rpc<{ receiptNo: string; isDuplicate: boolean; reprintCount: number }>(
    'finance_reprint_receipt',
    {
      p_school: schoolId,
      p_receipt: receiptId,
    },
  );
}

export function financeRequestAdjustment(input: {
  schoolId: string;
  billId: string;
  kind: 'discount' | 'waiver' | 'charge';
  amountPesewas: number;
  reason: string;
}) {
  return rpc<string>('finance_request_adjustment', {
    p_school: input.schoolId,
    p_bill: input.billId,
    p_kind: input.kind,
    p_amount_pesewas: input.amountPesewas,
    p_reason: input.reason,
  });
}

export function financeRequestRefund(input: {
  schoolId: string;
  paymentId: string;
  billId?: string | undefined;
  amountPesewas: number;
  reason: string;
}) {
  return rpc<string>('finance_request_refund', {
    p_school: input.schoolId,
    p_payment: input.paymentId,
    p_bill: input.billId ?? null,
    p_amount_pesewas: input.amountPesewas,
    p_reason: input.reason,
  });
}

export function financeSendArrearsReminders(input: {
  schoolId: string;
  minBalancePesewas: number;
  classId?: string | undefined;
  message?: string | undefined;
}) {
  return rpc<{ runId: string; sentCount: number; costEstimatePesewas: number }>(
    'finance_send_arrears_reminders',
    {
      p_school: input.schoolId,
      p_min_balance_pesewas: input.minBalancePesewas,
      p_class_id: input.classId ?? null,
      p_message: input.message ?? null,
    },
  );
}

export function selfUpdateAccountProfile(input: {
  schoolId: string;
  fullName: string;
  phone?: string | undefined;
}) {
  return rpc<{ fullName: string; phone: string }>('self_update_account_profile', {
    p_school: input.schoolId,
    p_full_name: input.fullName,
    p_phone: input.phone ?? null,
  });
}

export function selfUpdateAccountMedia(input: {
  schoolId: string;
  avatarUrl?: string | undefined;
  bannerUrl?: string | undefined;
  clearAvatar?: boolean | undefined;
  clearBanner?: boolean | undefined;
}) {
  return rpc<{ avatarUrl: string; bannerUrl: string }>('self_update_account_media', {
    p_school: input.schoolId,
    p_avatar_url: input.avatarUrl ?? null,
    p_banner_url: input.bannerUrl ?? null,
    p_clear_avatar: input.clearAvatar ?? false,
    p_clear_banner: input.clearBanner ?? false,
  });
}

export interface PortalCommunicationFeed {
  notices: Array<{
    id: string;
    audience: string;
    subject: string;
    body: string;
    channels?: string[];
    recipientCount: number;
    senderName: string;
    sentAt: string;
  }>;
  outboxStats: {
    pending: number;
    sent: number;
    failed: number;
    emailPending?: number;
    emailSent?: number;
    emailFailed?: number;
    smsPending?: number;
    smsSent?: number;
    smsFailed?: number;
  };
  recentDeliveries?: Array<{
    id: string;
    channel: string;
    toAddress: string;
    templateKey: string;
    status: string;
    gatewayState: string;
    lastError: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  staffRecipients?: Array<{
    membershipId: string;
    userId: string;
    fullName: string;
    email: string;
    roleNames: string;
  }>;
  directMessages?: Array<{
    id: string;
    senderName: string;
    recipientName: string;
    subject: string;
    body: string;
    status: string;
    isMine: boolean;
    createdAt: string;
  }>;
}

export function portalCommunicationFeed(schoolId: string) {
  return rpc<PortalCommunicationFeed>('portal_communication_feed', { p_school: schoolId });
}

export function portalSendCommunication(input: {
  schoolId: string;
  channel: 'both' | 'in_app' | 'email' | 'sms';
  audience: 'staff' | 'parents' | 'all';
  subject: string;
  body: string;
}) {
  return rpc<{
    noticeId: string;
    recipientCount: number;
    queuedOutboxCount: number;
    emailQueuedCount?: number;
    smsQueuedCount?: number;
  }>('portal_send_communication', {
    p_school: input.schoolId,
    p_channel: input.channel,
    p_audience: input.audience,
    p_subject: input.subject,
    p_body: input.body,
  });
}

export function portalSendDirectMessage(input: {
  schoolId: string;
  recipientMembershipId: string;
  subject: string;
  body: string;
  notifyEmail?: boolean | undefined;
}) {
  return rpc<string>('portal_send_direct_message', {
    p_school: input.schoolId,
    p_recipient_membership: input.recipientMembershipId,
    p_subject: input.subject,
    p_body: input.body,
    p_notify_email: input.notifyEmail ?? true,
  });
}

export function portalMarkAllNotificationsRead(schoolId: string) {
  return rpc<number>('portal_mark_all_notifications_read', { p_school: schoolId });
}
