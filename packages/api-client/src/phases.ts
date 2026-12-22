import { getSupabase } from './supabase';
import { toAppError } from './errors';

async function rpc<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw toAppError(error);
  return data as T;
}

// ---------------------------------------------------------------------------
// Phase 9: Storekeeper Workspace
// ---------------------------------------------------------------------------
export interface StoreWorkspaceFeed {
  school: { id: string; name: string; status: string };
  profile: { userId: string; fullName: string; email: string };
  summary: {
    productsCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    stockValueSellingPesewas: number;
    stockValueCostPesewas: number;
    todaySalesPesewas: number;
    monthSalesPesewas: number;
    pendingOrdersCount: number;
    pendingApprovalsCount: number;
  };
  products: Array<{
    id: string;
    sku: string;
    barcode: string;
    name: string;
    category: string;
    unit: string;
    variantLabel: string;
    pricePesewas: number;
    avgCostPesewas: number;
    stockQty: number;
    reorderLevel: number;
    active: boolean;
    visibility: 'all' | 'hidden_from_parents' | 'retired' | string;
    nextExpiryDate: string | null;
  }>;
  locations: Array<{
    id: string;
    name: string;
    locationType: string;
    isDefaultPos: boolean;
  }>;
  movements: Array<{
    id: string;
    productName: string;
    sku: string;
    qtyDelta: number;
    movementType: string;
    referenceType: string;
    referenceId: string;
    reason: string;
    actorName: string;
    createdAt: string;
  }>;
  stockReceipts: Array<{
    id: string;
    productName: string;
    qty: number;
    unitCostPesewas: number;
    note: string;
    receivedOn: string;
  }>;
  sales: Array<{
    id: string;
    receiptNo: string;
    paymentMethod: string;
    discountPesewas: number;
    totalPesewas: number;
    status: string;
    createdAt: string;
    itemCount: number;
    items: Array<{
      productId: string;
      productName: string;
      qty: number;
      unitPricePesewas: number;
      lineTotalPesewas: number;
    }>;
  }>;
  sessions: Array<{
    id: string;
    status: string;
    openingFloatPesewas: number;
    countedCashPesewas: number | null;
    expectedCashPesewas: number | null;
    variancePesewas: number | null;
    openedAt: string;
    closedAt: string | null;
  }>;
  adjustments: Array<{
    id: string;
    productName: string;
    qtyDelta: number;
    reasonType: string;
    note: string;
    status: string;
    requestedBy: string;
    requesterName: string;
    createdAt: string;
  }>;
  returns: Array<{
    id: string;
    productName: string;
    qty: number;
    reason: string;
    condition: string;
    refundMethod: string;
    refundPesewas: number;
    createdAt: string;
  }>;
  stocktakes: Array<{
    id: string;
    title: string;
    countType: string;
    status: string;
    countedBy: string;
    counterName: string;
    createdAt: string;
    lines: Array<{
      productName: string;
      expectedQty: number;
      countedQty: number;
      varianceQty: number;
    }>;
  }>;
  departmentIssues: Array<{
    id: string;
    department: string;
    requesterName: string;
    productName: string;
    qty: number;
    reason: string;
    status: string;
    createdAt: string;
  }>;
  suppliers: Array<{
    id: string;
    name: string;
    category: string;
    phone: string;
    email: string;
    active: boolean;
  }>;
  students: Array<{
    id: string;
    admissionNo: string;
    fullName: string;
  }>;
  parentOrders: Array<{
    id: string;
    orderNo: string;
    studentId: string;
    studentName: string;
    guardianName: string;
    paymentMode: string;
    status: 'placed' | 'preparing' | 'ready' | 'collected' | 'cancelled' | string;
    totalPesewas: number;
    note: string;
    createdAt: string;
    items: Array<{ productName: string; qty: number; lineTotalPesewas: number }>;
  }>;
}

export const storeWorkspaceFeed = (p_school: string) =>
  rpc<StoreWorkspaceFeed>('store_workspace_feed', { p_school });

export const storeUpsertProduct = (params: {
  p_school: string;
  p_id: string | null;
  p_sku: string;
  p_name: string;
  p_category: string;
  p_price_pesewas: number;
  p_reorder_level?: number;
  p_active?: boolean;
  p_unit?: string;
  p_barcode?: string | null;
  p_variant_label?: string | null;
  p_cost_pesewas?: number;
  p_visibility?: 'all' | 'hidden_from_parents' | 'retired';
  p_opening_qty?: number;
  p_expiry_date?: string | null;
}) => rpc<string>('store_upsert_product', params);

export const storeReceiveStock = (params: {
  p_product: string;
  p_qty: number;
  p_unit_cost_pesewas?: number;
  p_note?: string | null;
}) => rpc<string>('receive_stock', params);

export const storeSellPos = (params: {
  p_school: string;
  p_items: Array<{ product_id: string; qty: number }>;
  p_payment_method?: 'cash' | 'momo' | 'card' | 'store_account';
  p_student_id?: string | null;
  p_discount_pesewas?: number;
  p_session_id?: string | null;
}) => rpc<{ saleId: string; receiptNo: string; totalPesewas: number }>('store_sell_pos', params);

export const storeTransferStock = (params: {
  p_school: string;
  p_product_id: string;
  p_from_location: string;
  p_to_location: string;
  p_qty: number;
  p_reason?: string;
}) => rpc<string>('store_transfer_stock', params);

export const storeRequestAdjustment = (params: {
  p_school: string;
  p_product_id: string;
  p_qty_delta: number;
  p_reason_type: 'damage' | 'loss' | 'expiry' | 'correction' | 'found' | 'sample';
  p_note: string;
}) => rpc<string>('store_request_adjustment', params);

export const storeDecideAdjustment = (params: {
  p_school: string;
  p_adj_id: string;
  p_decision: 'approve' | 'reject';
}) => rpc<{ updated: boolean }>('store_decide_adjustment', params);

export const storeRecordReturn = (params: {
  p_school: string;
  p_sale_id: string;
  p_product_id: string;
  p_qty: number;
  p_reason: string;
  p_condition?: 'resaleable' | 'damaged';
  p_refund_method?: 'cash' | 'store_account' | 'momo';
}) => rpc<string>('store_record_return', params);

export const storeCreateStocktake = (params: {
  p_school: string;
  p_title: string;
  p_count_type: 'full' | 'cycle' | 'spot';
  p_lines: Array<{ product_id: string; counted_qty: number }>;
  p_notes?: string | null;
}) => rpc<string>('store_create_stocktake', params);

export const storeDecideStocktake = (params: {
  p_school: string;
  p_stocktake_id: string;
  p_decision: 'approve' | 'reject';
}) => rpc<{ updated: boolean }>('store_decide_stocktake', params);

export const storeIssueDepartmentAction = (params: {
  p_school: string;
  p_action: 'request' | 'issue' | 'reject';
  p_issue_id?: string | null;
  p_department?: string;
  p_requester_name?: string;
  p_product_id?: string;
  p_qty?: number;
  p_reason?: string;
}) =>
  rpc<{ id?: string; status?: string; updated?: boolean }>('store_issue_department_action', params);

export const storeOpenCloseSession = (params: {
  p_school: string;
  p_action: 'open' | 'close';
  p_amount_pesewas: number;
  p_explanation?: string | null;
}) => rpc<string>('store_open_close_session', params);

export const storeUpdateParentOrderStatus = (params: {
  p_school: string;
  p_order_id: string;
  p_status: 'placed' | 'preparing' | 'ready' | 'collected' | 'cancelled';
}) => rpc<{ updated: boolean; status: string }>('store_update_parent_order_status', params);

// ---------------------------------------------------------------------------
// Phase 7: Spending Controls & Procurement
// ---------------------------------------------------------------------------
export interface SpendingWorkspaceFeed {
  suppliers: Array<{
    id: string;
    name: string;
    category: string;
    phone: string;
    email: string;
    active: boolean;
  }>;
  budgets: Array<{
    id: string;
    department: string;
    termLabel: string;
    allocatedPesewas: number;
    committedPesewas: number;
  }>;
  purchaseOrders: Array<{
    id: string;
    poNo: string;
    supplierName: string;
    department: string;
    description: string;
    totalPesewas: number;
    status: string;
    createdAt: string;
  }>;
}

export const spendingWorkspaceFeed = (p_school: string) =>
  rpc<SpendingWorkspaceFeed>('spending_workspace_feed', { p_school });

export const spendingCreateSupplier = (params: {
  p_school: string;
  p_name: string;
  p_category: string;
  p_phone?: string | null;
  p_email?: string | null;
}) => rpc<string>('spending_create_supplier', params);

export const spendingCreatePo = (params: {
  p_school: string;
  p_supplier_id: string;
  p_department: string;
  p_description: string;
  p_total_pesewas: number;
}) => rpc<string>('spending_create_po', params);

export const spendingDecidePo = (params: {
  p_school: string;
  p_po_id: string;
  p_status: 'approved' | 'received' | 'paid' | 'rejected';
}) => rpc<{ updated: boolean; status: string }>('spending_decide_po', params);

export const spendingUpsertBudget = (params: {
  p_school: string;
  p_department: string;
  p_term_label: string;
  p_allocated_pesewas: number;
}) => rpc<string>('spending_upsert_budget', params);

// ---------------------------------------------------------------------------
// Phase 10: Gate Release, Admissions & Welfare / Health
// ---------------------------------------------------------------------------
export interface OperationsWorkspaceFeed {
  students: Array<{ id: string; admissionNo: string; fullName: string; className: string }>;
  classes: Array<{ id: string; name: string }>;
  collectors: Array<{
    id: string;
    studentId: string;
    studentName: string;
    name: string;
    relationship: string;
    phone: string;
    photoNote: string;
    validFrom: string;
    validTo: string;
    status: string;
  }>;
  pickupLogs: Array<{
    id: string;
    studentName: string;
    collectorName: string;
    relationship: string;
    gateNote: string;
    verifiedBy: string;
    pickedUpAt: string;
  }>;
  admissions: Array<{
    id: string;
    childName: string;
    dateOfBirth: string;
    gender: string;
    targetClass: string;
    previousSchool: string;
    birthCertRef: string;
    status: string;
    createdAt: string;
  }>;
  welfareCases: Array<{
    id: string;
    studentId: string;
    studentName: string;
    category: string;
    severity: string;
    summary: string;
    actionPlan: string;
    status: string;
    createdAt: string;
  }>;
  healthVisits: Array<{
    id: string;
    studentId: string;
    studentName: string;
    complaint: string;
    allergyFlag: string;
    treatmentNote: string;
    guardianNotified: boolean;
    visitedAt: string;
  }>;
}

export const operationsWorkspaceFeed = (p_school: string) =>
  rpc<OperationsWorkspaceFeed>('operations_workspace_feed', { p_school });

export const operationsDecideCollector = (params: {
  p_school: string;
  p_collector_id: string;
  p_status: 'approved' | 'rejected';
}) => rpc<{ updated: boolean }>('operations_decide_collector', params);

export const operationsReleaseStudent = (params: {
  p_school: string;
  p_student_id: string;
  p_collector_name: string;
  p_relationship: string;
  p_id_verified: boolean;
  p_is_override?: boolean;
  p_gate_note?: string;
}) => rpc<string>('operations_release_student', params);

export const operationsDecideAdmission = (params: {
  p_school: string;
  p_app_id: string;
  p_status: 'under_review' | 'admitted' | 'declined';
  p_class_id?: string | null;
}) =>
  rpc<{ updated: boolean; status: string; studentId?: string }>(
    'operations_decide_admission',
    params,
  );

export const operationsCreateWelfareCase = (params: {
  p_school: string;
  p_student_id: string;
  p_category: string;
  p_severity: string;
  p_summary: string;
  p_action_plan?: string | null;
}) => rpc<string>('operations_create_welfare_case', params);

export const operationsLogHealthVisit = (params: {
  p_school: string;
  p_student_id: string;
  p_complaint: string;
  p_allergy_flag?: string | null;
  p_treatment: string;
  p_notify?: boolean;
}) => rpc<string>('operations_log_health_visit', params);

// ---------------------------------------------------------------------------
// Phase 11: Cross-Portal Analytics & Cumulative Transcripts
// ---------------------------------------------------------------------------
export interface AnalyticsWorkspaceFeed {
  financialSummary: {
    billedPesewas: number;
    collectedPesewas: number;
    budgetAllocatedPesewas: number;
    poCommittedPesewas: number;
    storeRevenuePesewas: number;
  };
  attendanceTrend: Array<{ date: string; present: number; total: number; ratePct: number }>;
  classPerformance: Array<{ className: string; avgScore: number; studentCount: number }>;
  students: Array<{ id: string; admissionNo: string; fullName: string }>;
}

export interface StudentTranscript {
  student: { id: string; admissionNo: string; fullName: string; status: string };
  terms: Array<{
    termName: string;
    academicYear: string;
    averageScore: string;
    classRank: number | null;
    subjects: Array<{ subjectName: string; score: string; grade: string }>;
  }>;
}

export const analyticsWorkspaceFeed = (p_school: string) =>
  rpc<AnalyticsWorkspaceFeed>('analytics_workspace_feed', { p_school });

export const analyticsStudentTranscript = (p_school: string, p_student_id: string) =>
  rpc<StudentTranscript>('analytics_student_transcript', { p_school, p_student_id });

// ---------------------------------------------------------------------------
// Phase 12: Multi-School Platform Admin Portal
// ---------------------------------------------------------------------------
export interface PlatformWorkspaceFeed {
  me: {
    userId: string;
    email: string;
    fullName: string;
    roleKey: string;
    mfaEnforced: boolean;
  };
  appControls: {
    globalPaused: boolean;
    pauseMessage: string;
    minSupportedVersion: string;
    latestVersion: string;
  };
  schools: Array<{
    id: string;
    name: string;
    slug: string;
    shortCode: string;
    schoolType: string;
    region: string;
    district: string;
    gesRef: string;
    email: string;
    phone: string;
    brandColor: string;
    status: string;
    statusReason: string;
    onboardingSteps: Record<string, boolean>;
    planKey: 'starter' | 'standard' | 'enterprise' | string;
    monthlyFeePesewas: number;
    smsQuota: number;
    smsCreditsRemaining: number;
    senderId: string;
    senderApproved: boolean;
    studentCount: number;
    staffCount: number;
    parentCount: number;
    storeOrderCount: number;
    modules: {
      academics: boolean;
      finance: boolean;
      store: boolean;
      admissions: boolean;
      hr: boolean;
      welfare: boolean;
    };
    parentAppFlags: {
      enableAttendance: boolean;
      enableResults: boolean;
      enableFees: boolean;
      enableNotices: boolean;
      enableMessages: boolean;
      enableCalendar: boolean;
      enableStore: boolean;
      enableGate: boolean;
      paused: boolean;
      pauseBanner: string;
    };
    createdAt: string;
  }>;
  platformUsers: Array<{
    userId: string;
    email: string;
    fullName: string;
    roleKey: string;
    active: boolean;
    mfaEnforced: boolean;
    createdAt: string;
  }>;
  fourEyesQueue: Array<{
    id: string;
    schoolId: string | null;
    schoolName: string | null;
    actionType: string;
    reason: string;
    status: string;
    requestedBy: string;
    requestedByEmail: string;
    approvedByEmail: string | null;
    payload: Record<string, unknown>;
    createdAt: string;
  }>;
  invoices: Array<{
    id: string;
    schoolId: string;
    schoolName: string;
    invoiceNo: string;
    periodLabel: string;
    amountPesewas: number;
    kind: string;
    status: string;
    dueOn: string | null;
    note: string;
    createdAt: string;
  }>;
  supportTickets: Array<{
    id: string;
    schoolId: string;
    schoolName: string;
    category: string;
    priority: string;
    subject: string;
    notes: string;
    status: string;
    createdAt: string;
  }>;
  supportGrants: Array<{
    id: string;
    schoolId: string;
    schoolName: string;
    scopeArea: string;
    unmaskPhones: boolean;
    isBreakGlass: boolean;
    reason: string;
    status: string;
    expiresAt: string;
    createdAt: string;
  }>;
  incidents: Array<{
    id: string;
    title: string;
    severity: string;
    status: string;
    summary: string;
    createdAt: string;
    resolvedAt: string | null;
  }>;
  notices: Array<{
    id: string;
    audience: string;
    title: string;
    body: string;
    maintenanceWindow: string;
    urgent: boolean;
    sentBy: string;
    createdAt: string;
  }>;
  releases: Array<{
    id: string;
    version: string;
    channel: string;
    rolloutPct: number;
    summary: string;
    status: string;
    releasedBy: string;
    releasedAt: string;
  }>;
  auditLog: Array<{
    id: number;
    actorEmail: string;
    actorRole: string;
    schoolName: string | null;
    action: string;
    summary: string;
    reason: string;
    approverEmail: string;
    createdAt: string;
  }>;
  queueHealth: {
    outboxPending: number;
    outboxSent: number;
    outboxFailed: number;
    webhooksPending: number;
    activeGrants: number;
  };
}

export const platformWorkspaceFeed = () =>
  rpc<PlatformWorkspaceFeed>('platform_workspace_feed', {});

export const platformCreateSchool = (params: {
  p_name: string;
  p_admin_name: string;
  p_admin_email: string;
  p_plan_key?: 'starter' | 'standard' | 'enterprise';
  p_short_code?: string;
  p_school_type?: string;
  p_region?: string;
  p_district?: string;
  p_reason?: string;
}) =>
  rpc<{ schoolId: string; slug: string; shortCode: string; adminEmail: string }>(
    'platform_create_school',
    params,
  );

export const platformUpdateSchoolLifecycle = (params: {
  p_school: string;
  p_status: 'setup' | 'trial' | 'active' | 'read_only' | 'suspended' | 'archived';
  p_plan_key: 'starter' | 'standard' | 'enterprise';
  p_parent_flags: Record<string, unknown>;
  p_modules: Record<string, boolean>;
  p_onboarding_steps?: Record<string, boolean>;
  p_brand_color?: string;
  p_reason?: string;
}) => rpc<{ updated: boolean }>('platform_update_school_lifecycle', params);

export const platformFourEyesSubmit = (params: {
  p_school: string | null;
  p_action_type:
    | 'suspend_school'
    | 'archive_school'
    | 'restore_school'
    | 'break_glass'
    | 'provider_secret'
    | 'platform_role'
    | 'pause_app';
  p_reason: string;
  p_payload?: Record<string, unknown>;
}) => rpc<string>('platform_four_eyes_submit', params);

export const platformFourEyesDecide = (params: {
  p_req_id: string;
  p_decision: 'approve' | 'reject';
}) => rpc<{ status: string }>('platform_four_eyes_decide', params);

export const platformBillingAction = (params: {
  p_school: string;
  p_action:
    'issue_invoice' | 'record_payment' | 'issue_credit' | 'add_sms_credits' | 'approve_sender';
  p_amount_pesewas?: number;
  p_period_label?: string;
  p_note?: string;
  p_sms_credits?: number;
}) => rpc<{ ok: boolean }>('platform_billing_action', params);

export const platformSupportAction = (params: {
  p_school: string;
  p_action: 'grant' | 'create_ticket' | 'resolve_ticket';
  p_reason?: string;
  p_scope_area?: string;
  p_unmask?: boolean;
  p_ticket_id?: string | null;
  p_subject?: string;
  p_category?: 'sign_in' | 'import' | 'report_card' | 'fees' | 'sms' | 'app';
}) => rpc<{ id?: string; resolved?: boolean; ok?: boolean }>('platform_support_action', params);

export const platformOpsAction = (params: {
  p_action: 'publish_notice' | 'log_release' | 'open_incident' | 'isolation_check';
  p_title?: string;
  p_body?: string;
  p_extra?: string;
}) =>
  rpc<{ ok?: boolean; rlsProtectedTables?: number; unprotectedTables?: number; passed?: boolean }>(
    'platform_ops_action',
    params,
  );
