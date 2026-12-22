/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CopyCheck,
  FileWarning,
  GraduationCap,
  Send,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import { todayIso as todayIsoDate } from '../data/schoolData';
import type { GuardianRecord, SchoolClass, StudentRecord } from '../data/schoolData';

interface DataQualityViewProps {
  students: StudentRecord[];
  classes: SchoolClass[];
  guardians: GuardianRecord[];
  onAssignClass: (studentId: string, classId: string) => void;
  onQuickLinkGuardian: (studentId: string, guardianId: string) => void;
  onVerifyExistingGuardian: (studentId: string, guardianId: string) => void;
  onMergeDuplicate: (keepId: string, removeId: string) => void;
  onRenewDocument: (studentId: string, docId: string) => void;
  onRequestDocReupload: (studentName: string, docTitle: string) => void;
}

type QualityFilter = 'all' | 'guardians' | 'unassigned' | 'duplicates' | 'documents';

interface DuplicatePair {
  pairKey: string;
  primary: StudentRecord;
  suspect: StudentRecord;
  reason: string;
}

export function DataQualityView({
  students,
  classes,
  guardians,
  onAssignClass,
  onQuickLinkGuardian,
  onVerifyExistingGuardian,
  onMergeDuplicate,
  onRenewDocument,
  onRequestDocReupload,
}: DataQualityViewProps) {
  const [filter, setFilter] = useState<QualityFilter>('all');
  const [classChoiceMap, setClassChoiceMap] = useState<Record<string, string>>({});
  const [guardianChoiceMap, setGuardianChoiceMap] = useState<Record<string, string>>({});
  const [dismissedPairs, setDismissedPairs] = useState<string[]>([]);
  const [requestedDocs, setRequestedDocs] = useState<string[]>([]);

  const todayIso = todayIsoDate();

  const missingGuardianStudents = useMemo(
    () => students.filter((s) => s.guardians.length === 0 || s.guardians.some((g) => !g.verified)),
    [students],
  );

  const unassignedStudents = useMemo(() => students.filter((s) => !s.classId), [students]);

  const duplicatePairs = useMemo(() => {
    const pairs: DuplicatePair[] = [];
    for (let i = 0; i < students.length; i++) {
      for (let j = i + 1; j < students.length; j++) {
        const a = students[i];
        const b = students[j];
        const sameName =
          a.firstName.toLowerCase() === b.firstName.toLowerCase() &&
          a.lastName.toLowerCase() === b.lastName.toLowerCase();
        const sameDob = a.dob === b.dob;
        const sharedPhone = a.guardians.some((ga) =>
          b.guardians.some((gb) => gb.phone === ga.phone),
        );
        if ((sameName && sameDob) || (sameDob && sharedPhone)) {
          const pairKey = [a.id, b.id].sort().join('::');
          if (!dismissedPairs.includes(pairKey)) {
            pairs.push({
              pairKey,
              primary: a,
              suspect: b,
              reason:
                sameName && sameDob
                  ? 'Exact name & date of birth match'
                  : 'Matching date of birth & guardian phone',
            });
          }
        }
      }
    }
    return pairs;
  }, [students, dismissedPairs]);

  const expiredDocs = useMemo(() => {
    const list: { student: StudentRecord; doc: StudentRecord['documents'][number] }[] = [];
    for (const s of students) {
      for (const doc of s.documents) {
        const expTime = doc.expiryDate ? new Date(doc.expiryDate).getTime() : NaN;
        if (doc.expiryDate && !Number.isNaN(expTime) && expTime < new Date(todayIso).getTime()) {
          list.push({ student: s, doc });
        }
      }
    }
    return list;
  }, [students]);

  const totalIssues =
    missingGuardianStudents.length +
    unassignedStudents.length +
    duplicatePairs.length +
    expiredDocs.length;

  const showGuardians = filter === 'all' || filter === 'guardians';
  const showUnassigned = filter === 'all' || filter === 'unassigned';
  const showDuplicates = filter === 'all' || filter === 'duplicates';
  const showDocs = filter === 'all' || filter === 'documents';

  return (
    <div className="space-y-4">
      {/* Top Summary Banner + 4 KPI Cards */}
      <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 shadow-[0_1px_3px_rgba(15,23,42,0.02)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-[18px] font-semibold text-[#111827] tracking-tight">
              Data Quality & Record Hygiene
            </h2>
            <p className="text-sm text-[#6B7280] mt-0.5">
              Detect and resolve incomplete student records, duplicate entries, and expired
              documents in one click.
            </p>
          </div>
          <span
            className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold tabular-nums inline-flex items-center gap-1.5 ${
              totalIssues === 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FEF3C7] text-[#B45309]'
            }`}
          >
            {totalIssues === 0 ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <ShieldAlert className="w-4 h-4" />
            )}
            {totalIssues === 0 ? 'All Records Clean' : `${totalIssues} Open Issues`}
          </span>
        </div>

        {/* 4 Summary Tiles */}
        <div className="bg-[#F4F5F8] rounded-[16px] p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setFilter(filter === 'guardians' ? 'all' : 'guardians')}
            className={`bg-white rounded-[12px] p-3.5 border text-left transition-colors cursor-pointer ${
              filter === 'guardians'
                ? 'border-[#6C47FF]'
                : 'border-[#E8EAF0]/70 hover:border-[#D7DAE4]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#4B5563]">
                Missing / Unverified Guardians
              </span>
              <UserX className="w-4 h-4 text-[#D97706]" />
            </div>
            <p className="mt-1.5 text-[24px] font-semibold text-[#111827] tabular-nums">
              {missingGuardianStudents.length}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">Click to filter</p>
          </button>

          <button
            type="button"
            onClick={() => setFilter(filter === 'unassigned' ? 'all' : 'unassigned')}
            className={`bg-white rounded-[12px] p-3.5 border text-left transition-colors cursor-pointer ${
              filter === 'unassigned'
                ? 'border-[#6C47FF]'
                : 'border-[#E8EAF0]/70 hover:border-[#D7DAE4]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#4B5563]">
                Students Without a Class
              </span>
              <GraduationCap className="w-4 h-4 text-[#E11D48]" />
            </div>
            <p className="mt-1.5 text-[24px] font-semibold text-[#111827] tabular-nums">
              {unassignedStudents.length}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">Click to filter</p>
          </button>

          <button
            type="button"
            onClick={() => setFilter(filter === 'duplicates' ? 'all' : 'duplicates')}
            className={`bg-white rounded-[12px] p-3.5 border text-left transition-colors cursor-pointer ${
              filter === 'duplicates'
                ? 'border-[#6C47FF]'
                : 'border-[#E8EAF0]/70 hover:border-[#D7DAE4]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#4B5563]">Duplicate Suspects</span>
              <CopyCheck className="w-4 h-4 text-[#6C47FF]" />
            </div>
            <p className="mt-1.5 text-[24px] font-semibold text-[#111827] tabular-nums">
              {duplicatePairs.length}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">Click to filter</p>
          </button>

          <button
            type="button"
            onClick={() => setFilter(filter === 'documents' ? 'all' : 'documents')}
            className={`bg-white rounded-[12px] p-3.5 border text-left transition-colors cursor-pointer ${
              filter === 'documents'
                ? 'border-[#6C47FF]'
                : 'border-[#E8EAF0]/70 hover:border-[#D7DAE4]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#4B5563]">Expired Documents</span>
              <FileWarning className="w-4 h-4 text-[#0284C7]" />
            </div>
            <p className="mt-1.5 text-[24px] font-semibold text-[#111827] tabular-nums">
              {expiredDocs.length}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">Click to filter</p>
          </button>
        </div>

        {/* Category Filter Chips */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All Issues (${totalIssues})` },
              { id: 'guardians', label: `Missing Guardians (${missingGuardianStudents.length})` },
              { id: 'unassigned', label: `No Class (${unassignedStudents.length})` },
              { id: 'duplicates', label: `Duplicates (${duplicatePairs.length})` },
              { id: 'documents', label: `Expired Docs (${expiredDocs.length})` },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                filter === chip.id
                  ? 'bg-[#0D0C22] text-white'
                  : 'bg-[#F4F5F8] text-[#4B5563] hover:bg-[#EAECEF]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </section>

      {totalIssues === 0 && (
        <section className="bg-white rounded-[22px] p-10 border border-[#E8EAF0]/90 text-center">
          <CheckCircle2 className="w-10 h-10 text-[#059669] mx-auto" />
          <h3 className="mt-3 text-[17px] sm:text-lg font-semibold text-[#111827]">
            Zero Data Quality Issues Remaining
          </h3>
          <p className="mt-1 text-sm text-[#6B7280]">
            All active students have verified guardians, assigned classes, unique records, and valid
            documents.
          </p>
        </section>
      )}

      {/* 1. MISSING / UNVERIFIED GUARDIANS */}
      {showGuardians && missingGuardianStudents.length > 0 && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-[15.5px] font-semibold text-[#111827]">
                Missing or Unverified Guardians
              </h3>
              <p className="text-[13px] text-[#6B7280]">
                Link a guardian from the directory or verify pending contact details in one click.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {missingGuardianStudents.map((s) => {
              const hasNone = s.guardians.length === 0;
              const unverifiedG = s.guardians.find((g) => !g.verified);
              const selectedGuardianId = guardianChoiceMap[s.id] ?? guardians[0]?.id ?? '';

              return (
                <div
                  key={s.id}
                  className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#111827]">
                        {s.firstName} {s.lastName}
                      </span>
                      <span className="text-[13px] text-[#6B7280] tabular-nums">
                        {s.admissionNo} · {s.className}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-medium">
                        {hasNone ? 'No Guardian Linked' : 'Unverified Link'}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#6B7280] mt-1">
                      {hasNone
                        ? 'Emergency contact and parent app alerts are inactive until a guardian is linked.'
                        : `${unverifiedG?.name} (${unverifiedG?.phone}) is awaiting verification.`}
                    </p>
                  </div>

                  {hasNone ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={selectedGuardianId}
                        onChange={(e) =>
                          setGuardianChoiceMap((prev) => ({ ...prev, [s.id]: e.target.value }))
                        }
                        className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[13px] text-[#111827]"
                      >
                        {guardians.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.phone})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onQuickLinkGuardian(s.id, selectedGuardianId)}
                        className="px-4 py-1.5 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Link & Verify
                      </button>
                    </div>
                  ) : (
                    unverifiedG && (
                      <button
                        type="button"
                        onClick={() => onVerifyExistingGuardian(s.id, unverifiedG.guardianId)}
                        className="px-4 py-1.5 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[13px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Verify Guardian Link
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. STUDENTS WITHOUT A CLASS */}
      {showUnassigned && unassignedStudents.length > 0 && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
          <div className="mb-3">
            <h3 className="text-[15.5px] font-semibold text-[#111827]">
              Students Without an Assigned Class
            </h3>
            <p className="text-[13px] text-[#6B7280]">
              Assign a class immediately so these students appear on daily registers and mark
              sheets.
            </p>
          </div>

          <div className="space-y-2.5">
            {unassignedStudents.map((s) => {
              const targetClassId = classChoiceMap[s.id] ?? classes[0]?.id ?? '';
              return (
                <div
                  key={s.id}
                  className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#111827]">
                        {s.firstName} {s.lastName}
                      </span>
                      <span className="text-[13px] text-[#6B7280] tabular-nums">
                        {s.admissionNo}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#E11D48] text-xs font-medium">
                        Unassigned
                      </span>
                    </div>
                    <p className="text-[13px] text-[#6B7280] mt-1">
                      Admitted {s.admissionDate} · Previous school: {s.previousSchool}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={targetClassId}
                      onChange={(e) =>
                        setClassChoiceMap((prev) => ({ ...prev, [s.id]: e.target.value }))
                      }
                      className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[13px] text-[#111827]"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.enrolled}/{c.capacity})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onAssignClass(s.id, targetClassId)}
                      className="px-4 py-1.5 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[13px] font-medium cursor-pointer"
                    >
                      Assign Class
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. DUPLICATE SUSPECTS */}
      {showDuplicates && duplicatePairs.length > 0 && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
          <div className="mb-3">
            <h3 className="text-[15.5px] font-semibold text-[#111827]">
              Duplicate Student Suspects
            </h3>
            <p className="text-[13px] text-[#6B7280]">
              Compare matching records and merge duplicates while keeping attendance, fees, and
              history on the primary record.
            </p>
          </div>

          <div className="space-y-3">
            {duplicatePairs.map((pair) => (
              <div
                key={pair.pairKey}
                className="p-4 rounded-[16px] border border-[#ECEEF2] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C47FF]">
                    <AlertTriangle className="w-4 h-4" />
                    {pair.reason}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDismissedPairs((prev) => [...prev, pair.pairKey])}
                      className="px-3.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[13px] font-medium text-[#374151] cursor-pointer"
                    >
                      Not a Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => onMergeDuplicate(pair.primary.id, pair.suspect.id)}
                      className="px-4 py-1.5 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[13px] font-medium cursor-pointer"
                    >
                      Merge & Keep {pair.primary.admissionNo}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <div className="p-3 rounded-[12px] bg-[#ECFDF5]/60 border border-[#A7F3D0]/70">
                    <span className="text-xs font-semibold text-[#059669]">
                      PRIMARY RECORD (KEEP)
                    </span>
                    <p className="font-semibold text-[#111827] mt-1">
                      {pair.primary.firstName} {pair.primary.lastName} ({pair.primary.admissionNo})
                    </p>
                    <p className="text-[#4B5563] tabular-nums">
                      DOB: {pair.primary.dob} · {pair.primary.className} · Paid: $
                      {pair.primary.feePaid.toLocaleString()} · Attendance:{' '}
                      {pair.primary.attendanceRate}%
                    </p>
                  </div>

                  <div className="p-3 rounded-[12px] bg-[#FFF1F2]/60 border border-[#FECDD3]/80">
                    <span className="text-xs font-semibold text-[#E11D48]">
                      SUSPECT DUPLICATE (ARCHIVE)
                    </span>
                    <p className="font-semibold text-[#111827] mt-1">
                      {pair.suspect.firstName} {pair.suspect.lastName} ({pair.suspect.admissionNo})
                    </p>
                    <p className="text-[#4B5563] tabular-nums">
                      DOB: {pair.suspect.dob} · {pair.suspect.className} · Paid: $
                      {pair.suspect.feePaid.toLocaleString()} · Attendance:{' '}
                      {pair.suspect.attendanceRate}%
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. EXPIRED DOCUMENTS */}
      {showDocs && expiredDocs.length > 0 && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
          <div className="mb-3">
            <h3 className="text-[15.5px] font-semibold text-[#111827]">
              Expired Compliance & Medical Documents
            </h3>
            <p className="text-[13px] text-[#6B7280]">
              Renew validity dates after reviewing paperwork or trigger an instant guardian
              re-upload request.
            </p>
          </div>

          <div className="space-y-2.5">
            {expiredDocs.map(({ student, doc }) => {
              const reqKey = `${student.id}:${doc.id}`;
              const alreadyRequested = requestedDocs.includes(reqKey);
              return (
                <div
                  key={reqKey}
                  className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#111827]">{doc.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#E11D48] text-xs font-medium tabular-nums">
                        Expired {doc.expiryDate}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#6B7280] mt-1">
                      Student: {student.firstName} {student.lastName} ({student.admissionNo} ·{' '}
                      {student.className}) · Type: {doc.type}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={alreadyRequested}
                      onClick={() => {
                        setRequestedDocs((prev) => [...prev, reqKey]);
                        onRequestDocReupload(`${student.firstName} ${student.lastName}`, doc.title);
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 ${
                        alreadyRequested
                          ? 'bg-[#ECFDF5] text-[#059669] cursor-default'
                          : 'bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#111827] cursor-pointer'
                      }`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      {alreadyRequested ? 'Re-upload Requested' : 'Request Re-upload'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRenewDocument(student.id, doc.id)}
                      className="px-4 py-1.5 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[13px] font-medium cursor-pointer"
                    >
                      Renew (+1 Year)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
