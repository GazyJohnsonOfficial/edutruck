import { getSupabase } from './supabase';
import { toAppError } from './errors';

async function rpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw toAppError(error);
  return data as T;
}

export interface HrWorkspaceFeed {
  school: { id: string; name: string };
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
    compensationUnlocked: boolean;
  };
  payrollSettings: {
    ssnitEmployeePct: number;
    ssnitEmployerPct: number;
    payeStandardPct: number;
    tier3Pct: number;
    attendanceDeductionEnabled: boolean;
  };
  staff: Array<{
    membershipId: string;
    userId: string;
    fullName: string;
    email: string;
    phone: string;
    roleNames: string;
    employeeNo: string;
    department: string;
    jobTitle: string;
    contractType: 'permanent' | 'contract' | 'part_time' | 'national_service' | string;
    contractEnd: string | null;
    hiredOn: string | null;
    status: 'active' | 'on_leave' | 'suspended' | 'terminated' | string;
    qualifications: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    bankName: string;
    bankAccountMasked: string;
    ssnitNo: string;
    tinNo: string;
    basicPayPesewas: number;
    allowancesPesewas: number;
    deductionsPesewas: number;
    monthlySalaryPesewas: number;
  }>;
  documents: Array<{
    id: string;
    membershipId: string;
    staffName: string;
    docType: 'contract' | 'qualification' | 'id_card' | 'tax_ssnit' | 'medical' | 'other' | string;
    title: string;
    filePath: string;
    expiresOn: string | null;
    createdAt: string;
  }>;
  leaveTypes: Array<{
    id: string;
    code: string;
    name: string;
    annualDays: number;
    allowNegative: boolean;
    requiresHandover: boolean;
  }>;
  leaveEntitlements: Array<{
    id: string;
    membershipId: string;
    staffName: string;
    leaveTypeId: string;
    leaveTypeName: string;
    year: number;
    allocatedDays: number;
    usedDays: number;
    remainingDays: number;
  }>;
  leaveRequests: Array<{
    id: string;
    membershipId: string;
    staffName: string;
    leaveTypeId: string | null;
    leaveTypeName: string;
    startsOn: string;
    endsOn: string;
    daysCount: number;
    reason: string;
    handoverNote: string | null;
    status: 'pending' | 'approved' | 'rejected' | string;
    decisionNote: string | null;
    isOwnRequest: boolean;
    createdAt: string;
  }>;
  holidays: Array<{ id: string; holidayDate: string; name: string }>;
  staffAttendance: Array<{
    id: string;
    membershipId: string;
    staffName: string;
    date: string;
    status: 'present' | 'late' | 'absent' | 'on_leave' | string;
    arrivalTime: string | null;
    coverNote: string | null;
  }>;
  appraisals: Array<{
    id: string;
    membershipId: string;
    staffName: string;
    cycle: string;
    status: 'pending' | 'in_review' | 'completed' | 'overdue' | string;
    dueOn: string | null;
    rating: number | null;
    notes: string | null;
    completedAt: string | null;
  }>;
  trainingRecords: Array<{
    id: string;
    membershipId: string;
    staffName: string;
    title: string;
    provider: string;
    completedOn: string | null;
    hours: number;
    certificateRef: string;
    status: 'planned' | 'in_progress' | 'completed' | string;
    notes: string | null;
  }>;
  payrollRuns: Array<{
    id: string;
    periodYear: number;
    periodMonth: number;
    status: 'draft' | 'approved' | 'paid' | 'cancelled' | string;
    headcount: number;
    totalPesewas: number;
    notes: string | null;
    createdAt: string;
    includesCaller: boolean;
    payslipsReleasedCount: number;
    lines: Array<{
      id: string;
      membershipId: string;
      staffName: string;
      basicPesewas: number;
      allowancesPesewas: number;
      grossPesewas: number;
      statutoryDeductionsPesewas: number;
      otherDeductionsPesewas: number;
      netPesewas: number;
      isAdjustment: boolean;
      adjustmentNote: string | null;
    }>;
  }>;
  payslips: Array<{
    id: string;
    payslipNo: string;
    payrollRunId: string;
    membershipId: string;
    staffName: string;
    periodYear: number;
    periodMonth: number;
    grossPesewas: number;
    netPesewas: number;
    releasedAt: string;
  }>;
  detailChangeRequests: Array<{
    id: string;
    membershipId: string;
    staffName: string;
    fieldName: string;
    requestedValue: string;
    reason: string;
    status: 'pending' | 'approved' | 'rejected' | string;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    at: string;
    action: string;
    tableName: string;
    actorName: string;
  }>;
}

export function hrWorkspaceFeed(schoolId: string) {
  return rpc<HrWorkspaceFeed>('hr_workspace_feed', { p_school: schoolId });
}

export function hrSaveStaffProfile(input: {
  schoolId: string;
  membershipId: string;
  employeeNo?: string | undefined;
  department: string;
  jobTitle: string;
  contractType: 'permanent' | 'contract' | 'part_time' | 'national_service';
  contractEnd?: string | undefined;
  hiredOn?: string | undefined;
  status: 'active' | 'on_leave' | 'suspended' | 'terminated';
  qualifications: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  bankName: string;
  bankAccountMasked: string;
  ssnitNo: string;
  tinNo: string;
  basicPayPesewas: number;
  allowancesPesewas: number;
  deductionsPesewas: number;
}) {
  return rpc<string>('hr_save_staff_profile', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_employee_no: input.employeeNo ?? null,
    p_department: input.department,
    p_job_title: input.jobTitle,
    p_contract_type: input.contractType,
    p_contract_end: input.contractEnd ?? null,
    p_hired_on: input.hiredOn ?? null,
    p_status: input.status,
    p_qualifications: input.qualifications,
    p_emergency_contact_name: input.emergencyContactName,
    p_emergency_contact_phone: input.emergencyContactPhone,
    p_bank_name: input.bankName,
    p_bank_account_masked: input.bankAccountMasked,
    p_ssnit_no: input.ssnitNo,
    p_tin_no: input.tinNo,
    p_basic_pay_pesewas: input.basicPayPesewas,
    p_allowances_pesewas: input.allowancesPesewas,
    p_deductions_pesewas: input.deductionsPesewas,
  });
}

export function hrAddStaffDocument(input: {
  schoolId: string;
  membershipId: string;
  docType: 'contract' | 'qualification' | 'id_card' | 'tax_ssnit' | 'medical' | 'other';
  title: string;
  filePath?: string | undefined;
  expiresOn?: string | undefined;
}) {
  return rpc<string>('hr_add_staff_document', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_doc_type: input.docType,
    p_title: input.title,
    p_file_path: input.filePath ?? '',
    p_expires_on: input.expiresOn ?? null,
  });
}

export function hrLogDocumentView(schoolId: string, documentId: string) {
  return rpc<{ logged: boolean }>('hr_log_document_view', {
    p_school: schoolId,
    p_document: documentId,
  });
}

export function hrAssignLeaveEntitlement(input: {
  schoolId: string;
  membershipId: string;
  leaveTypeId: string;
  year: number;
  allocatedDays: number;
}) {
  return rpc<string>('hr_assign_leave_entitlement', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_leave_type: input.leaveTypeId,
    p_year: input.year,
    p_allocated_days: input.allocatedDays,
  });
}

export function hrAddPublicHoliday(schoolId: string, holidayDate: string, name: string) {
  return rpc<string>('hr_add_public_holiday', {
    p_school: schoolId,
    p_date: holidayDate,
    p_name: name,
  });
}

export function hrDecideLeave(
  schoolId: string,
  leaveId: string,
  decision: 'approved' | 'rejected',
  note?: string,
) {
  return rpc<{ success: boolean }>('hr_decide_leave', {
    p_school: schoolId,
    p_leave: leaveId,
    p_decision: decision,
    p_note: note ?? null,
  });
}

export function hrRecordAttendance(input: {
  schoolId: string;
  membershipId: string;
  date: string;
  status: 'present' | 'late' | 'absent' | 'on_leave';
  arrivalTime?: string | undefined;
  note?: string | undefined;
}) {
  return rpc<string>('hr_record_attendance', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_date: input.date,
    p_status: input.status,
    p_arrival_time: input.arrivalTime ?? null,
    p_note: input.note ?? null,
  });
}

export function hrSaveAppraisal(input: {
  schoolId: string;
  membershipId: string;
  cycle: string;
  status: 'pending' | 'in_review' | 'completed' | 'overdue';
  dueOn?: string | undefined;
  rating?: number | undefined;
  notes?: string | undefined;
}) {
  return rpc<string>('hr_save_appraisal', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_cycle: input.cycle,
    p_status: input.status,
    p_due_on: input.dueOn ?? null,
    p_rating: input.rating ?? null,
    p_notes: input.notes ?? null,
  });
}

export function hrSaveTrainingRecord(input: {
  schoolId: string;
  membershipId: string;
  title: string;
  provider: string;
  completedOn?: string | undefined;
  hours: number;
  certificateRef?: string | undefined;
  status: 'planned' | 'in_progress' | 'completed';
  notes?: string | undefined;
}) {
  return rpc<string>('hr_save_training_record', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_title: input.title,
    p_provider: input.provider,
    p_completed_on: input.completedOn ?? null,
    p_hours: input.hours,
    p_certificate_ref: input.certificateRef ?? '',
    p_status: input.status,
    p_notes: input.notes ?? null,
  });
}

export function hrUpdatePayrollSettings(input: {
  schoolId: string;
  ssnitEmployeePct: number;
  ssnitEmployerPct: number;
  payeStandardPct: number;
  tier3Pct: number;
  attendanceDeductionEnabled: boolean;
}) {
  return rpc<{ success: boolean }>('hr_update_payroll_settings', {
    p_school: input.schoolId,
    p_ssnit_employee: input.ssnitEmployeePct,
    p_ssnit_employer: input.ssnitEmployerPct,
    p_paye: input.payeStandardPct,
    p_tier3: input.tier3Pct,
    p_att_deduction: input.attendanceDeductionEnabled,
  });
}

export function hrGeneratePayrollDraft(input: {
  schoolId: string;
  year: number;
  month: number;
  notes?: string | undefined;
}) {
  return rpc<string>('hr_generate_payroll_draft', {
    p_school: input.schoolId,
    p_year: input.year,
    p_month: input.month,
    p_notes: input.notes ?? null,
  });
}

export function hrApprovePayrollRun(schoolId: string, runId: string) {
  return rpc<{ success: boolean }>('hr_approve_payroll_run', {
    p_school: schoolId,
    p_run: runId,
  });
}

export function hrReleasePayslips(schoolId: string, runId: string) {
  return rpc<number>('hr_release_payslips', {
    p_school: schoolId,
    p_run: runId,
  });
}

export function hrAddPayrollAdjustment(input: {
  schoolId: string;
  runId: string;
  membershipId: string;
  amountPesewas: number;
  note: string;
}) {
  return rpc<string>('hr_add_payroll_adjustment', {
    p_school: input.schoolId,
    p_run: input.runId,
    p_membership: input.membershipId,
    p_amount_pesewas: input.amountPesewas,
    p_note: input.note,
  });
}

export function hrDecideDetailChange(
  schoolId: string,
  requestId: string,
  decision: 'approved' | 'rejected',
) {
  return rpc<{ success: boolean }>('hr_decide_detail_change', {
    p_school: schoolId,
    p_request: requestId,
    p_decision: decision,
  });
}

export function hrSubmitDetailChange(input: {
  schoolId: string;
  fieldName: string;
  requestedValue: string;
  reason?: string | undefined;
}) {
  return rpc<string>('hr_submit_detail_change', {
    p_school: input.schoolId,
    p_field_name: input.fieldName,
    p_requested_value: input.requestedValue,
    p_reason: input.reason ?? null,
  });
}

export function hrSubmitOwnLeave(input: {
  schoolId: string;
  leaveTypeId?: string | undefined;
  startsOn: string;
  endsOn: string;
  reason: string;
  handoverNote?: string | undefined;
}) {
  return rpc<string>('hr_submit_own_leave', {
    p_school: input.schoolId,
    p_leave_type: input.leaveTypeId ?? null,
    p_starts_on: input.startsOn,
    p_ends_on: input.endsOn,
    p_reason: input.reason,
    p_handover_note: input.handoverNote ?? null,
  });
}
