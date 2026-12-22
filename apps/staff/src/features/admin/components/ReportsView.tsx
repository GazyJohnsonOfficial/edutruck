import { useState } from 'react';
import { Download, Lock, Printer, ShieldCheck } from 'lucide-react';
import { BroadsheetsView } from './BroadsheetsView';
import type {
  AbsenceFollowUpItem,
  AcademicTerm,
  DataActivityRecord,
  GradingBand,
  GuardianRecord,
  MarksSubmission,
  NoticeItem,
  SchoolClass,
  StatusRequestItem,
  StudentRecord,
  SubjectAssignment,
  UserAccount,
} from '../data/schoolData';

interface ReportsViewProps {
  initialSubTab?: string | undefined;
  students: StudentRecord[];
  classes: SchoolClass[];
  guardians: GuardianRecord[];
  terms: AcademicTerm[];
  subjects: SubjectAssignment[];
  gradingBands: GradingBand[];
  marksSubmissions: MarksSubmission[];
  publishedClasses: string[];
  users: UserAccount[];
  notices: NoticeItem[];
  dataHistory: DataActivityRecord[];
  statusRequests: StatusRequestItem[];
  absenceFollowUps: AbsenceFollowUpItem[];
  schoolName: string;
  onMfaExportGuard: (title: string, rowCount: number, runDownload: () => void) => void;
  onRecordReportExport: (reportTitle: string, rowCount: number) => void;
  onToast: (msg: string) => void;
}

type ReportsSubTab = 'catalogue' | 'class-list' | 'report-cards' | 'broadsheets';

export function ReportsView({
  initialSubTab,
  students,
  classes,
  guardians,
  terms,
  subjects,
  gradingBands,
  marksSubmissions,
  publishedClasses,
  users,
  notices,
  dataHistory,
  statusRequests,
  absenceFollowUps,
  schoolName,
  onMfaExportGuard,
  onRecordReportExport,
  onToast,
}: ReportsViewProps) {
  const resolveTab = (s?: string): ReportsSubTab => {
    if (s === 'class-list') return 'class-list';
    if (s === 'report-cards') return 'report-cards';
    if (s === 'broadsheets') return 'broadsheets';
    return 'catalogue';
  };

  const [subTab, setSubTab] = useState<ReportsSubTab>(resolveTab(initialSubTab));
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? '');
  const [withPhotos, setWithPhotos] = useState(true);

  const downloadCsv = (
    filename: string,
    headers: string[],
    rows: string[][],
    sensitive: boolean,
    reportTitle: string,
  ) => {
    const run = () => {
      const csv = [
        headers.join(','),
        ...rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')),
      ].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onRecordReportExport(reportTitle, rows.length);
    };
    if (sensitive) {
      onMfaExportGuard(reportTitle, rows.length, run);
    } else {
      run();
    }
  };

  const activeClass = classes.find((c) => c.id === selectedClassId);
  const classStudents = students.filter((s) => s.classId === selectedClassId);
  const isPublished = (clsName: string) => publishedClasses.includes(clsName);
  const hasApprovedMarks = marksSubmissions.some(
    (m) => m.status === 'Approved' || m.status === 'Published',
  );

  const catalogReports = [
    {
      key: 'student-list',
      title: 'Student List',
      filterNote: 'All enrolled & status records',
      sensitive: true,
      run: () =>
        downloadCsv(
          'edutrack-student-list.csv',
          ['AdmissionNo', 'FirstName', 'LastName', 'Class', 'Gender', 'Status'],
          students.map((s) => [
            s.admissionNo,
            s.firstName,
            s.lastName,
            s.className,
            s.gender,
            s.status,
          ]),
          true,
          'Student List Export',
        ),
    },
    {
      key: 'guardian-contacts',
      title: 'Guardian Contacts (Controlled)',
      filterNote: 'MFA verified & logged',
      sensitive: true,
      run: () =>
        downloadCsv(
          'edutrack-guardian-contacts.csv',
          ['Guardian', 'Phone', 'Email', 'AppStatus', 'Children'],
          guardians.map((g) => [g.name, g.phone, g.email, g.appStatus, g.childrenNames.join('; ')]),
          true,
          'Guardian Contacts Export',
        ),
    },
    {
      key: 'enrolment-summary',
      title: 'Enrolment Summary',
      filterNote: 'By class & capacity',
      sensitive: false,
      run: () =>
        downloadCsv(
          'edutrack-enrolment-summary.csv',
          ['Class', 'Level', 'Enrolled', 'Capacity', 'Teacher'],
          classes.map((c) => [
            c.name,
            c.level,
            String(c.enrolled),
            String(c.capacity),
            c.classTeacher,
          ]),
          false,
          'Enrolment Summary',
        ),
    },
    {
      key: 'status-changes',
      title: 'Status Changes Log',
      filterNote: `${statusRequests.length} request(s)`,
      sensitive: false,
      run: () =>
        downloadCsv(
          'edutrack-status-changes.csv',
          [
            'Student',
            'AdmissionNo',
            'RequestedStatus',
            'EffectiveDate',
            'WorkflowStatus',
            'Reason',
          ],
          statusRequests.map((r) => [
            r.studentName,
            r.admissionNo,
            r.requestedStatus,
            r.effectiveDate,
            r.status,
            r.reason,
          ]),
          false,
          'Status Changes Report',
        ),
    },
    {
      key: 'attendance-summary',
      title: 'Attendance Summary',
      filterNote: 'By student rate',
      sensitive: false,
      run: () =>
        downloadCsv(
          'edutrack-attendance-summary.csv',
          ['Student', 'Class', 'Present', 'Late', 'Absent', 'Rate%'],
          students.map((s) => [
            `${s.firstName} ${s.lastName}`,
            s.className,
            String(s.presentDays),
            String(s.lateDays),
            String(s.absentDays),
            String(s.attendanceRate),
          ]),
          false,
          'Attendance Summary',
        ),
    },
    {
      key: 'absence-followup',
      title: 'Absence Follow-Up List',
      filterNote: `${absenceFollowUps.length} flagged`,
      sensitive: false,
      run: () =>
        downloadCsv(
          'edutrack-absence-followup.csv',
          ['Student', 'Class', 'ConsecutiveDays', 'Pattern', 'FollowedUp'],
          absenceFollowUps.map((f) => [
            f.studentName,
            f.className,
            String(f.consecutiveDays),
            f.pattern,
            String(f.followedUp),
          ]),
          false,
          'Absence Follow-Up Report',
        ),
    },
    {
      key: 'documents-status',
      title: 'Documents Status',
      filterNote: 'Missing or expiring docs',
      sensitive: false,
      run: () =>
        downloadCsv(
          'edutrack-documents-status.csv',
          ['AdmissionNo', 'Student', 'Class', 'DocumentCount'],
          students.map((s) => [
            s.admissionNo,
            `${s.firstName} ${s.lastName}`,
            s.className,
            String(s.documents.length),
          ]),
          false,
          'Documents Status Report',
        ),
    },
    {
      key: 'users-roles',
      title: 'User & Role List',
      filterNote: `${users.length} staff accounts`,
      sensitive: false,
      run: () =>
        downloadCsv(
          'edutrack-users-roles.csv',
          ['Name', 'Email', 'Role', 'Status', 'MFAEnabled'],
          users.map((u) => [u.name, u.email, u.role, u.status, String(u.mfaEnabled)]),
          false,
          'User & Role List',
        ),
    },
    {
      key: 'message-delivery',
      title: 'Message Delivery History',
      filterNote: `${notices.length} notices`,
      sensitive: false,
      run: () =>
        downloadCsv(
          'edutrack-message-delivery.csv',
          ['Title', 'Audience', 'Channel', 'Status', 'Delivered', 'Failed'],
          notices.map((n) => [
            n.title,
            n.audience,
            n.channel,
            n.status,
            String(n.deliveredCount ?? 0),
            String(n.failedCount ?? 0),
          ]),
          false,
          'Message Delivery Report',
        ),
    },
    {
      key: 'import-history',
      title: 'Import & Export History',
      filterNote: `${dataHistory.length} batches`,
      sensitive: false,
      run: () =>
        downloadCsv(
          'edutrack-import-history.csv',
          ['Type', 'Title', 'Actor', 'Timestamp', 'Rows', 'Status'],
          dataHistory.map((d) => [
            d.type,
            d.title,
            d.actor,
            d.timestamp,
            String(d.rowCount),
            d.status,
          ]),
          false,
          'Import & Export History',
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#64748B]">
            Controlled Exports, Class Lists, Published Report Cards &amp; Approved Broadsheets
          </p>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight">
            Reports &amp; Printing
          </h1>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#EEF2FF] text-[#4338CA] text-[13px] font-medium inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" />
          Every export is logged · Contact exports require fresh MFA check
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            { id: 'catalogue', label: 'All Reports & Exports' },
            { id: 'class-list', label: 'Printable Class List' },
            { id: 'report-cards', label: 'Print Report Cards' },
            { id: 'broadsheets', label: 'Broadsheets & Positions' },
          ] as { id: ReportsSubTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
              subTab === t.id
                ? 'bg-black text-white font-semibold'
                : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Reports Catalogue */}
      {subTab === 'catalogue' && (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {catalogReports.map((rep) => (
            <div
              key={rep.key}
              className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[14.5px] font-semibold text-[#0F172A]">{rep.title}</p>
                  {rep.sensitive && (
                    <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-semibold">
                      MFA
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[#64748B] mt-1">{rep.filterNote}</p>
              </div>
              <button
                type="button"
                onClick={rep.run}
                className="w-full py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          ))}
        </section>
      )}

      {/* 2. Printable Class List (with Photo Option) */}
      {subTab === 'class-list' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
                Printable Class Roster
              </h2>
              <p className="text-[13px] text-[#64748B]">
                Select class and toggle photo column before printing.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <label className="text-sm text-[#334155] inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={withPhotos}
                  onChange={(e) => setWithPhotos(e.target.checked)}
                />
                Include Photos
              </label>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  onRecordReportExport(
                    `Print Class List (${activeClass?.name ?? 'Class'})`,
                    classStudents.length,
                  );
                }}
                className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Class List
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {classStudents.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">
                No students enrolled in this class.
              </p>
            ) : (
              classStudents.map((s, idx) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-3">
                    <span className="text-[#64748B] w-6 tabular-nums">{idx + 1}.</span>
                    {withPhotos && (
                      <span className="w-8 h-8 rounded-full bg-[#EEF2FF] text-[#4F46E5] text-xs font-semibold flex items-center justify-center">
                        {s.firstName[0]}
                        {s.lastName[0]}
                      </span>
                    )}
                    <span className="font-semibold text-[#0F172A]">
                      {s.firstName} {s.lastName}
                    </span>
                  </div>
                  <span className="font-mono text-[13px] text-[#64748B]">{s.admissionNo}</span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* 3. Print Report Cards (Strictly gated on Headteacher publishing!) */}
      {subTab === 'report-cards' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-[#FEF3C7] text-[#92400E] text-sm flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Section 10 Rule: Administrator can print report card PDF batches{' '}
              <strong>only after the Headteacher has approved and published results</strong>.
              Publishing is blocked here.
            </span>
          </div>

          {classes.length === 0 ? (
            <p className="text-sm text-[#64748B] py-8 text-center">No classes configured yet.</p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {classes.map((c) => {
                const published = isPublished(c.name);
                return (
                  <div
                    key={c.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-[14px] font-semibold text-[#0F172A]">{c.name}</p>
                      <p className="text-[13px] text-[#64748B]">
                        {published
                          ? 'Results published by Headteacher — ready for office batch printing'
                          : 'Results are not yet published by Headteacher'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!published}
                      onClick={() => {
                        if (!published) {
                          onToast('Blocked: results are not yet published by the Headteacher.');
                          return;
                        }
                        window.print();
                        onRecordReportExport(`Print Report Cards (${c.name})`, c.enrolled);
                      }}
                      className={`px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-1.5 ${
                        published
                          ? 'bg-[#0F172A] text-white cursor-pointer'
                          : 'bg-[#F3F4F8] text-[#94A3B8] cursor-not-allowed'
                      }`}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {published ? 'Print Class Batch' : 'Not Yet Published'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4. Broadsheets & Positions (Only after Headteacher Approval) */}
      {subTab === 'broadsheets' && (
        <div className="space-y-4">
          {!hasApprovedMarks ? (
            <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-6 text-center space-y-2">
              <Lock className="w-8 h-8 text-[#D97706] mx-auto" />
              <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
                Broadsheets Blocked Pending Headteacher Approval
              </h2>
              <p className="text-sm text-[#64748B] max-w-lg mx-auto">
                Class and subject broadsheets can only be printed or exported after the Headteacher
                has approved marks and processed results.
              </p>
            </section>
          ) : (
            <BroadsheetsView
              terms={terms}
              classes={classes}
              subjects={subjects}
              gradingBands={gradingBands}
              marksSubmissions={marksSubmissions.filter(
                (m) => m.status === 'Approved' || m.status === 'Published',
              )}
              students={students}
              schoolName={schoolName}
              onToast={onToast}
            />
          )}
        </div>
      )}
    </div>
  );
}
