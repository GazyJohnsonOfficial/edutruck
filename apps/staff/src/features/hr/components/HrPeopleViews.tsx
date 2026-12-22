import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  Plus,
  Save,
  Users,
  XCircle,
} from 'lucide-react';
import type { HrWorkspaceFeed } from '@edutrack/api-client';
import {
  hrAddPublicHoliday,
  hrAddStaffDocument,
  hrAssignLeaveEntitlement,
  hrDecideDetailChange,
  hrDecideLeave,
  hrLogDocumentView,
  hrRecordAttendance,
  hrSaveStaffProfile,
} from '@edutrack/api-client';
import type { HrMfaPrompt } from './HrShell';

function formatMoney(pesewas: number): string {
  return `GH₵ ${(pesewas / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const StaffDirectoryView: React.FC<{
  feed: HrWorkspaceFeed;
  searchQuery: string;
  onRequireMfa: (req: HrMfaPrompt) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, searchQuery, onRequireMfa, onRefresh, onToast }) => {
  const [selectedMemId, setSelectedMemId] = useState(feed.staff[0]?.membershipId ?? '');
  const selected =
    feed.staff.find((s) => s.membershipId === selectedMemId) ?? feed.staff[0] ?? null;

  const [empNo, setEmpNo] = useState(selected?.employeeNo ?? '');
  const [dept, setDept] = useState(selected?.department ?? '');
  const [jobTitle, setJobTitle] = useState(selected?.jobTitle ?? '');
  const [contractType, setContractType] = useState<
    'permanent' | 'contract' | 'part_time' | 'national_service'
  >(
    (selected?.contractType as 'permanent' | 'contract' | 'part_time' | 'national_service') ??
      'permanent',
  );
  const [contractEnd, setContractEnd] = useState(selected?.contractEnd ?? '');
  const [hiredOn, setHiredOn] = useState(selected?.hiredOn ?? '');
  const [status, setStatus] = useState<'active' | 'on_leave' | 'suspended' | 'terminated'>(
    (selected?.status as 'active' | 'on_leave' | 'suspended' | 'terminated') ?? 'active',
  );
  const [quals, setQuals] = useState(selected?.qualifications ?? '');
  const [emName, setEmName] = useState(selected?.emergencyContactName ?? '');
  const [emPhone, setEmPhone] = useState(selected?.emergencyContactPhone ?? '');
  const [bankName, setBankName] = useState(selected?.bankName ?? '');
  const [bankAcc, setBankAcc] = useState(selected?.bankAccountMasked ?? '');
  const [ssnit, setSsnit] = useState(selected?.ssnitNo ?? '');
  const [tin, setTin] = useState(selected?.tinNo ?? '');
  const [basicGhs, setBasicGhs] = useState(
    selected ? String((selected.basicPayPesewas / 100).toFixed(2)) : '0',
  );
  const [allowGhs, setAllowGhs] = useState(
    selected ? String((selected.allowancesPesewas / 100).toFixed(2)) : '0',
  );
  const [deductGhs, setDeductGhs] = useState(
    selected ? String((selected.deductionsPesewas / 100).toFixed(2)) : '0',
  );

  const selectMember = useCallback((m: (typeof feed.staff)[number]) => {
    setSelectedMemId(m.membershipId);
    setEmpNo(m.employeeNo);
    setDept(m.department);
    setJobTitle(m.jobTitle);
    setContractType(
      (m.contractType as 'permanent' | 'contract' | 'part_time' | 'national_service') ??
        'permanent',
    );
    setContractEnd(m.contractEnd ?? '');
    setHiredOn(m.hiredOn ?? '');
    setStatus((m.status as 'active' | 'on_leave' | 'suspended' | 'terminated') ?? 'active');
    setQuals(m.qualifications);
    setEmName(m.emergencyContactName);
    setEmPhone(m.emergencyContactPhone);
    setBankName(m.bankName);
    setBankAcc(m.bankAccountMasked);
    setSsnit(m.ssnitNo);
    setTin(m.tinNo);
    setBasicGhs((m.basicPayPesewas / 100).toFixed(2));
    setAllowGhs((m.allowancesPesewas / 100).toFixed(2));
    setDeductGhs((m.deductionsPesewas / 100).toFixed(2));
  }, []);

  useEffect(() => {
    if (selected) {
      selectMember(selected);
    }
  }, [selected, feed.profile.compensationUnlocked, selectMember]);

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return feed.staff.filter(
      (s) =>
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.jobTitle.toLowerCase().includes(q) ||
        s.employeeNo.toLowerCase().includes(q),
    );
  }, [feed.staff, searchQuery]);

  const pendingChanges = feed.detailChangeRequests.filter((d) => d.status === 'pending');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Staff Directory &amp; Pay Details
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Pick a staff member on the left to view or update their department, job title, contract
          dates, and salary setup.
        </p>
      </div>

      {pendingChanges.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
          <h2 className="text-sm font-semibold text-neutral-950">
            Personal Detail Change Requests ({pendingChanges.length})
          </h2>
          {pendingChanges.map((dc) => (
            <div
              key={dc.id}
              className="p-3 rounded-2xl bg-[#f5f6f7] flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <div className="font-semibold text-neutral-950">
                  {dc.staffName} · {dc.fieldName} → {dc.requestedValue}
                </div>
                <div className="text-neutral-500">{dc.reason}</div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onRequireMfa({
                      title: `Approve detail change for ${dc.staffName}`,
                      permissionKey: 'staff.manage',
                      detail: `Applies requested update to ${dc.fieldName}.`,
                      onVerified: async () => {
                        await hrDecideDetailChange(feed.school.id, dc.id, 'approved');
                        await onRefresh();
                        onToast('Detail change approved.');
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onRequireMfa({
                      title: `Reject detail change for ${dc.staffName}`,
                      permissionKey: 'staff.manage',
                      detail: `Rejects requested update to ${dc.fieldName}.`,
                      onVerified: async () => {
                        await hrDecideDetailChange(feed.school.id, dc.id, 'rejected');
                        await onRefresh();
                        onToast('Detail change rejected.');
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-full bg-white text-rose-600 font-semibold cursor-pointer"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
          <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
            <Users className="w-4 h-4" /> Staff Members ({filteredStaff.length})
          </h2>
          {filteredStaff.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No active staff memberships.
            </p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto">
              {filteredStaff.map((s) => {
                const active = s.membershipId === selected?.membershipId;
                return (
                  <button
                    key={s.membershipId}
                    type="button"
                    onClick={() => selectMember(s)}
                    className={`w-full p-3 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1e3a5f] text-white'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-950 border border-slate-200'
                    }`}
                  >
                    <div className="flex justify-between font-semibold">
                      <span>{s.fullName}</span>
                      <span className="capitalize">{s.status.replace('_', ' ')}</span>
                    </div>
                    <div className={`mt-0.5 ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                      {s.roleNames} · {s.department || 'No Dept'}
                      {feed.profile.compensationUnlocked
                        ? ` · ${formatMoney(s.monthlySalaryPesewas)}`
                        : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold text-neutral-950">
            {selected ? `Employment Record: ${selected.fullName}` : 'Select a Staff Member'}
          </h2>
          {selected && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={empNo}
                  onChange={(e) => setEmpNo(e.target.value)}
                  placeholder="Employee # (e.g. EMP-001)"
                  className="px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
                <input
                  type="text"
                  value={dept}
                  onChange={(e) => setDept(e.target.value)}
                  placeholder="Department"
                  className="px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Job Title / Position"
                  className="px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  value={contractType}
                  onChange={(e) => setContractType(e.target.value as typeof contractType)}
                  className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                >
                  <option value="permanent">Permanent</option>
                  <option value="contract">Fixed Contract</option>
                  <option value="part_time">Part-Time</option>
                  <option value="national_service">National Service</option>
                </select>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as typeof status)}
                  className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="terminated">Terminated</option>
                </select>
                <input
                  type="date"
                  value={hiredOn}
                  onChange={(e) => setHiredOn(e.target.value)}
                  title="Hire date"
                  className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
                <input
                  type="date"
                  value={contractEnd}
                  onChange={(e) => setContractEnd(e.target.value)}
                  title="Contract expiry date"
                  className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={quals}
                  onChange={(e) => setQuals(e.target.value)}
                  placeholder="Qualifications (e.g. B.Ed, PGDE)"
                  className="px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
                <input
                  type="text"
                  value={emName}
                  onChange={(e) => setEmName(e.target.value)}
                  placeholder="Emergency Contact Name"
                  className="px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
                <input
                  type="text"
                  value={emPhone}
                  onChange={(e) => setEmPhone(e.target.value)}
                  placeholder="Emergency Phone"
                  className="px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
              </div>

              <div className="pt-2 border-t border-neutral-100 space-y-2">
                <div className="font-semibold text-neutral-900">
                  Restricted Statutory &amp; Compensation Details (MFA `staff.manage` Required)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Bank Name"
                    className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                  />
                  <input
                    type="text"
                    value={bankAcc}
                    onChange={(e) => setBankAcc(e.target.value)}
                    placeholder="Account # (Masked)"
                    className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                  />
                  <input
                    type="text"
                    value={ssnit}
                    onChange={(e) => setSsnit(e.target.value)}
                    placeholder="SSNIT Number"
                    className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                  />
                  <input
                    type="text"
                    value={tin}
                    onChange={(e) => setTin(e.target.value)}
                    placeholder="GRA TIN"
                    className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-neutral-500">Basic Pay (GH₵)</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={basicGhs}
                      onChange={(e) => setBasicGhs(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-500">Allowances (GH₵)</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={allowGhs}
                      onChange={(e) => setAllowGhs(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-500">Other Deductions (GH₵)</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={deductGhs}
                      onChange={(e) => setDeductGhs(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
                    />
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onRequireMfa({
                    title: `Save Staff Profile (${selected.fullName})`,
                    permissionKey: 'staff.manage',
                    detail:
                      'Updates employment contract, statutory IDs, and compensation structure.',
                    onVerified: async () => {
                      await hrSaveStaffProfile({
                        schoolId: feed.school.id,
                        membershipId: selected.membershipId,
                        employeeNo: empNo || undefined,
                        department: dept,
                        jobTitle,
                        contractType,
                        contractEnd: contractEnd || undefined,
                        hiredOn: hiredOn || undefined,
                        status,
                        qualifications: quals,
                        emergencyContactName: emName,
                        emergencyContactPhone: emPhone,
                        bankName,
                        bankAccountMasked: bankAcc,
                        ssnitNo: ssnit,
                        tinNo: tin,
                        basicPayPesewas: Math.round((Number(basicGhs) || 0) * 100),
                        allowancesPesewas: Math.round((Number(allowGhs) || 0) * 100),
                        deductionsPesewas: Math.round((Number(deductGhs) || 0) * 100),
                      });
                      await onRefresh();
                      onToast('Staff employment profile saved.');
                    },
                  })
                }
                className="px-5 py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Profile (MFA)
              </button>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export const StaffDocumentsView: React.FC<{
  feed: HrWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [memId, setMemId] = useState(feed.staff[0]?.membershipId ?? '');
  const [docType, setDocType] = useState<
    'contract' | 'qualification' | 'id_card' | 'tax_ssnit' | 'medical' | 'other'
  >('contract');
  const [title, setTitle] = useState('');
  const [expiresOn, setExpiresOn] = useState('');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Staff Documents
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Keep signed appointment letters, ID cards, tax forms, and certificates together and track
          expiry dates.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
            <Plus className="w-4 h-4" /> Register Staff Document
          </h2>
          <select
            value={memId}
            onChange={(e) => setMemId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          >
            {feed.staff.map((s) => (
              <option key={s.membershipId} value={s.membershipId}>
                {s.fullName}
              </option>
            ))}
          </select>
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value as typeof docType)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          >
            <option value="contract">Signed Contract</option>
            <option value="qualification">Certificate / Qualification</option>
            <option value="id_card">National ID / Ghana Card</option>
            <option value="tax_ssnit">SSNIT / GRA Tax Form</option>
            <option value="medical">Medical Clearance</option>
            <option value="other">Other Document</option>
          </select>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Document Title (e.g. Signed Appointment Letter)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <input
            type="date"
            value={expiresOn}
            onChange={(e) => setExpiresOn(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <button
            type="button"
            disabled={!memId || !title.trim()}
            onClick={async () => {
              try {
                await hrAddStaffDocument({
                  schoolId: feed.school.id,
                  membershipId: memId,
                  docType,
                  title,
                  expiresOn: expiresOn || undefined,
                });
                setTitle('');
                setExpiresOn('');
                await onRefresh();
                onToast('Document registered securely.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to save document', 'error');
              }
            }}
            className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer disabled:opacity-45"
          >
            Register Document
          </button>
        </section>

        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-semibold text-neutral-950">
            Document Vault ({feed.documents.length})
          </h2>
          {feed.documents.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No personnel documents stored yet.
            </p>
          ) : (
            <div className="space-y-2">
              {feed.documents.map((d) => (
                <div
                  key={d.id}
                  className="p-3.5 rounded-2xl bg-[#f5f6f7] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-neutral-600" />
                    <div>
                      <div className="font-semibold text-neutral-950">
                        {d.title} · <span className="text-neutral-600">{d.staffName}</span>
                      </div>
                      <div className="text-neutral-500 capitalize">
                        {d.docType.replace('_', ' ')}{' '}
                        {d.expiresOn ? `· Expires ${d.expiresOn}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await hrLogDocumentView(feed.school.id, d.id);
                        await onRefresh();
                        onToast(`Document view logged to audit trail for ${d.staffName}.`);
                      } catch (err) {
                        onToast(
                          err instanceof Error ? err.message : 'Unable to log document inspection',
                          'error',
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded-full bg-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Inspect (Logged)
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export const LeaveAndHolidaysView: React.FC<{
  feed: HrWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [entMemId, setEntMemId] = useState(feed.staff[0]?.membershipId ?? '');
  const [entTypeId, setEntTypeId] = useState(feed.leaveTypes[0]?.id ?? '');
  const [entDays, setEntDays] = useState('21');
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Leave Requests &amp; Holidays
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Approve or decline staff time-off requests, set yearly leave days per person, and add
          public school holidays.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
            <Calendar className="w-4 h-4" /> Leave Requests ({feed.leaveRequests.length})
          </h2>
          {feed.leaveRequests.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No leave requests submitted.
            </p>
          ) : (
            <div className="space-y-2.5">
              {feed.leaveRequests.map((l) => (
                <div
                  key={l.id}
                  className="p-3.5 rounded-2xl bg-[#f5f6f7] flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-neutral-950">
                      {l.staffName} · {l.leaveTypeName} ({l.startsOn} → {l.endsOn})
                    </div>
                    <div className="text-neutral-600">
                      {l.reason} {l.handoverNote ? `· Handover: ${l.handoverNote}` : ''}
                    </div>
                  </div>
                  {l.status === 'pending' && !l.isOwnRequest ? (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await hrDecideLeave(feed.school.id, l.id, 'approved', 'Approved by HR');
                            await onRefresh();
                            onToast('Leave approved.');
                          } catch (err) {
                            onToast(
                              err instanceof Error ? err.message : 'Approval blocked',
                              'error',
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await hrDecideLeave(feed.school.id, l.id, 'rejected', 'Declined by HR');
                            await onRefresh();
                            onToast('Leave rejected.');
                          } catch (err) {
                            onToast(
                              err instanceof Error ? err.message : 'Unable to reject leave',
                              'error',
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-full bg-white text-rose-600 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" /> Reject
                      </button>
                    </div>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-white font-semibold capitalize">
                      {l.status} {l.isOwnRequest && l.status === 'pending' ? '(Own)' : ''}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-4">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-neutral-950">
              Assign Annual Leave Entitlement
            </h2>
            <select
              value={entMemId}
              onChange={(e) => setEntMemId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
            >
              {feed.staff.map((s) => (
                <option key={s.membershipId} value={s.membershipId}>
                  {s.fullName}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={entTypeId}
                onChange={(e) => setEntTypeId(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
              >
                {feed.leaveTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={entDays}
                onChange={(e) => setEntDays(e.target.value)}
                placeholder="Days"
                className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
              />
            </div>
            <button
              type="button"
              disabled={!entMemId || !entTypeId}
              onClick={async () => {
                try {
                  await hrAssignLeaveEntitlement({
                    schoolId: feed.school.id,
                    membershipId: entMemId,
                    leaveTypeId: entTypeId,
                    year: new Date().getFullYear(),
                    allocatedDays: Number(entDays) || 0,
                  });
                  await onRefresh();
                  onToast('Leave entitlement updated.');
                } catch (err) {
                  onToast(
                    err instanceof Error ? err.message : 'Unable to update leave entitlement',
                    'error',
                  );
                }
              }}
              className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
            >
              Save Entitlement
            </button>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 text-xs">
            <h2 className="text-base font-semibold text-neutral-950">
              Public Holidays ({feed.holidays.length})
            </h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="date"
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                className="w-full sm:w-auto px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
              />
              <input
                type="text"
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                placeholder="Holiday name"
                className="w-full sm:flex-1 px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
              />
              <button
                type="button"
                disabled={!holidayDate || !holidayName.trim()}
                onClick={async () => {
                  try {
                    await hrAddPublicHoliday(feed.school.id, holidayDate, holidayName);
                    setHolidayDate('');
                    setHolidayName('');
                    await onRefresh();
                    onToast('Public holiday added.');
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Unable to add holiday', 'error');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer disabled:opacity-45"
              >
                Add
              </button>
            </div>
            {feed.holidays.map((h) => (
              <div key={h.id} className="p-2.5 rounded-xl bg-[#f5f6f7] flex justify-between">
                <span className="font-semibold">{h.name}</span>
                <span className="text-neutral-500">{h.holidayDate}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
};

export const StaffAttendanceView: React.FC<{
  feed: HrWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [memId, setMemId] = useState(feed.staff[0]?.membershipId ?? '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<'present' | 'late' | 'absent' | 'on_leave'>('present');
  const [arrival, setArrival] = useState('07:45');
  const [note, setNote] = useState('');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Staff Daily Attendance
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Record when staff arrive each day, mark late or absent entries, and note cover
          arrangements.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4" /> Record Check-In
          </h2>
          <select
            value={memId}
            onChange={(e) => setMemId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          >
            {feed.staff.map((s) => (
              <option key={s.membershipId} value={s.membershipId}>
                {s.fullName}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          >
            <option value="present">Present</option>
            <option value="late">Late Arrival</option>
            <option value="absent">Absent</option>
            <option value="on_leave">On Leave</option>
          </select>
          <input
            type="text"
            value={arrival}
            onChange={(e) => setArrival(e.target.value)}
            placeholder="Arrival time (e.g. 07:45)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note or cover info"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <button
            type="button"
            disabled={!memId}
            onClick={async () => {
              try {
                await hrRecordAttendance({
                  schoolId: feed.school.id,
                  membershipId: memId,
                  date,
                  status,
                  arrivalTime: arrival || undefined,
                  note: note || undefined,
                });
                setNote('');
                await onRefresh();
                onToast('Staff attendance recorded.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to save attendance', 'error');
              }
            }}
            className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
          >
            Save Attendance Entry
          </button>
        </section>

        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
          <h2 className="text-base font-semibold text-neutral-950">
            Attendance Log ({feed.staffAttendance.length})
          </h2>
          {feed.staffAttendance.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No staff attendance entries recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {feed.staffAttendance.map((sa) => (
                <div
                  key={sa.id}
                  className="p-3 rounded-2xl bg-[#f5f6f7] flex justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold text-neutral-950">{sa.staffName}</span> ·{' '}
                    {sa.date}
                    {sa.arrivalTime ? ` (${sa.arrivalTime})` : ''}
                    {sa.coverNote ? ` — ${sa.coverNote}` : ''}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold capitalize">
                    {sa.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
