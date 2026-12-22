import React, { useMemo, useState } from 'react';
import { Download, AlertTriangle, FileSpreadsheet, CalendarCheck, BarChart3 } from 'lucide-react';
import type {
  AssessmentDef,
  ClassAssignment,
  DailyRegister,
  GradingBand,
  Student,
  StudentMarkEntry,
  TeacherProfile,
} from '../types/teacher';
import {
  calculateClassStats,
  calculateStudentScore,
  generateCsvContent,
  printAttendanceRegisterSheet,
  printClassScoresSheet,
} from '../utils/marksCalculations';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';
import { formatAppError } from '../utils/portalLogic';

interface PerformanceStatsPayload {
  summary: {
    provisional: boolean;
    sheetStatus: string;
    studentCount: number;
    scoredCount: number;
    meanDisplay: string;
    highestDisplay: string;
    lowestDisplay: string;
    passRatePct: number;
  };
  assessments: Array<{
    assessmentId: string;
    name: string;
    maxScore: number;
    weight: number;
    meanScoreDisplay: string;
    enteredCount: number;
    absentCount: number;
    exemptCount: number;
  }>;
  students: Array<{
    studentId: string;
    admissionNo: string;
    fullName: string;
    totalDisplay: string | null;
    position: number | null;
  }>;
}

interface PerformanceViewProps {
  assignment: ClassAssignment | null;
  teacher: TeacherProfile;
  students: Student[];
  marks: StudentMarkEntry[];
  assessments: AssessmentDef[];
  gradingBands: GradingBand[];
  register: DailyRegister | null;
  performanceData: PerformanceStatsPayload | null;
  isClassTeacher: boolean;
  onNotify: (msg: string) => void;
}

export const PerformanceView: React.FC<PerformanceViewProps> = ({
  assignment,
  teacher,
  students,
  marks,
  assessments,
  gradingBands,
  register,
  performanceData,
  isClassTeacher,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'subject' | 'assessment' | 'student' | 'reports'>('subject');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id ?? '');
  const [exportError, setExportError] = useState<string | null>(null);

  const clientStats = useMemo(
    () => calculateClassStats(students, marks, assessments, gradingBands),
    [students, marks, assessments, gradingBands],
  );

  if (!assignment) {
    return (
      <EmptyStateCard
        icon={<BarChart3 className="w-5 h-5" />}
        title="No subject class assigned"
        description="Once the school administrator assigns you to a class and subject for the active term, provisional performance analytics and exports will appear here."
      />
    );
  }

  const summary = performanceData?.summary;
  const meanDisplay = summary ? summary.meanDisplay : clientStats.classAverageDisplay;
  const passRate = summary ? summary.passRatePct : clientStats.passRate;
  const highestDisplay = summary ? summary.highestDisplay : clientStats.highestScore.toFixed(2);
  const lowestDisplay = summary ? summary.lowestDisplay : clientStats.lowestScore.toFixed(2);
  const isProvisional = summary ? summary.provisional : true;

  const belowThresholdStudents = useMemo(() => {
    return students
      .map((st) => {
        const entry = marks.find((m) => m.studentId === st.id) ?? { studentId: st.id, scores: {} };
        const calc = calculateStudentScore(entry, assessments, gradingBands);
        return { student: st, calc };
      })
      .filter((item) => !item.calc.hasBlank && item.calc.percentage < 50)
      .sort((a, b) => a.calc.percentage - b.calc.percentage);
  }, [students, marks, assessments, gradingBands]);

  const handlePrintScores = () => {
    setExportError(null);
    try {
      printClassScoresSheet({
        assignment,
        teacher,
        students,
        marks,
        assessments,
        bands: gradingBands,
      });
      onNotify(`Print / PDF score summary opened for ${assignment.className}.`);
    } catch (err) {
      setExportError(formatAppError(err, 'Could not open printable score summary.'));
    }
  };

  const handlePrintAttendance = () => {
    setExportError(null);
    if (!register) {
      setExportError('Open or load today’s daily attendance register before printing.');
      return;
    }
    try {
      printAttendanceRegisterSheet({
        assignment,
        teacher,
        students,
        register,
      });
      onNotify(`Print / PDF attendance register opened for ${assignment.className}.`);
    } catch (err) {
      setExportError(formatAppError(err, 'Could not open printable attendance sheet.'));
    }
  };

  const handleDownloadCsv = () => {
    setExportError(null);
    try {
      const csv = generateCsvContent(students, marks, assessments, gradingBands);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `EduTrack_${assignment.className.replace(/\s+/g, '_')}_${assignment.subjectCode.replace(/\s+/g, '_')}_Scores.csv`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify(`CSV scores exported for ${assignment.className}.`);
    } catch (err) {
      setExportError(formatAppError(err, 'Could not export CSV.'));
    }
  };

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? students[0] ?? null;
  const selectedStudentEntry = selectedStudent
    ? marks.find((m) => m.studentId === selectedStudent.id)
    : undefined;
  const selectedStudentCalc = selectedStudentEntry
    ? calculateStudentScore(selectedStudentEntry, assessments, gradingBands)
    : null;
  const dbStudentRow = performanceData?.students.find((s) => s.studentId === selectedStudent?.id);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-neutral-950 tracking-[-0.02em] leading-tight">
            Performance & Reports
          </h1>
          <p className="text-[13px] text-neutral-500 mt-0.5">
            {assignment.className} · {assignment.subjectName} ·{' '}
            {isProvisional
              ? 'Provisional figures until leadership approval'
              : 'Approved term figures'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handlePrintScores}
            className="px-4 py-2 bg-black hover:bg-neutral-800 text-white rounded-full text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Score Summary PDF</span>
          </button>

          {register && (
            <button
              type="button"
              onClick={handlePrintAttendance}
              className="px-4 py-2 bg-white hover:bg-neutral-100 text-neutral-900 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-pointer"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>Attendance PDF</span>
            </button>
          )}
        </div>
      </div>

      {exportError && (
        <InlineAlertBanner
          tone="error"
          message={exportError}
          onDismiss={() => setExportError(null)}
        />
      )}

      <div className="flex items-center gap-1.5 flex-wrap text-[12.5px] font-medium">
        {[
          { id: 'subject', label: 'Subject Performance' },
          { id: 'assessment', label: 'Assessment Analysis' },
          { id: 'student', label: 'Student Performance' },
          {
            id: 'reports',
            label: isClassTeacher ? 'Class Report & Exports' : 'My Reports & Exports',
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as typeof subTab)}
            className={`px-4 py-2 rounded-full transition-colors cursor-pointer ${
              subTab === tab.id
                ? 'bg-black text-white font-semibold'
                : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'subject' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <span className="text-[12px] text-neutral-500">
                Class Mean {isProvisional ? '(Provisional)' : ''}
              </span>
              <div className="text-[30px] font-semibold text-neutral-950 mt-1 tabular-nums">
                {meanDisplay}%
              </div>
              <span className="text-[11.5px] text-neutral-500 font-medium">
                {summary
                  ? `${summary.scoredCount}/${summary.studentCount} scored`
                  : `${students.length} enrolled`}
              </span>
            </div>

            <div className="bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <span className="text-[12px] text-neutral-500">Pass Rate (≥ 50%)</span>
              <div className="text-[30px] font-semibold text-[#22a028] mt-1 tabular-nums">
                {passRate}%
              </div>
              <span className="text-[11.5px] text-neutral-500">Weighted class assessments</span>
            </div>

            <div className="bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <span className="text-[12px] text-neutral-500">Highest / Lowest</span>
              <div className="text-[26px] font-semibold text-neutral-950 mt-1 tabular-nums">
                {highestDisplay}%{' '}
                <span className="text-[14px] text-neutral-400 font-normal">/ {lowestDisplay}%</span>
              </div>
              <span className="text-[11.5px] text-neutral-500">Truncated to 2 d.p.</span>
            </div>

            <div className="bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <span className="text-[12px] text-neutral-500">Below 50% Watchlist</span>
              <div className="text-[30px] font-semibold text-rose-600 mt-1 tabular-nums">
                {belowThresholdStudents.length}
              </div>
              <span className="text-[11.5px] text-neutral-500">Students needing support</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
              <h2 className="text-[16px] font-semibold text-neutral-950">
                Grade Band Distribution
              </h2>
              {Object.keys(clientStats.gradeDistribution).length === 0 ? (
                <p className="text-[13px] text-neutral-400 py-8 text-center">
                  No scored student marks available yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {Object.entries(clientStats.gradeDistribution).map(([grade, count]) => {
                    const pct =
                      students.length > 0 ? Math.round((count / students.length) * 100) : 0;
                    return (
                      <div key={grade} className="space-y-1">
                        <div className="flex justify-between text-[12.5px]">
                          <span className="font-semibold text-neutral-800">{grade}</span>
                          <span className="text-neutral-500 tabular-nums">
                            {count} student(s) · {pct}%
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[#f5f6f7] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-neutral-950"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
              <h2 className="text-[16px] font-semibold text-neutral-950 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                Students Below Pass Threshold
              </h2>
              {belowThresholdStudents.length === 0 ? (
                <p className="text-[13px] text-neutral-500 py-8 text-center">
                  No scored students currently below 50%.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {belowThresholdStudents.map(({ student, calc }) => (
                    <div
                      key={student.id}
                      className="p-3.5 rounded-[16px] bg-rose-50 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-[13.5px] font-semibold text-neutral-950">
                          {student.firstName} {student.lastName}
                        </div>
                        <div className="text-[11.5px] text-neutral-500">{student.admissionNo}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[14px] font-semibold text-rose-700 tabular-nums">
                          {calc.percentageDisplay}%
                        </div>
                        <div className="text-[11px] text-rose-600">{calc.grade}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'assessment' && (
        <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
          <h2 className="text-[16px] font-semibold text-neutral-950">
            Assessment Component Breakdown
          </h2>
          {!performanceData || performanceData.assessments.length === 0 ? (
            <p className="text-[13px] text-neutral-400 py-8 text-center">
              No assessment components configured for this class subject yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-neutral-100 text-neutral-500 font-medium text-[11.5px] uppercase tracking-wider">
                    <th className="py-3 pr-4">Assessment</th>
                    <th className="py-3 px-3">Max Score</th>
                    <th className="py-3 px-3">Weight</th>
                    <th className="py-3 px-3">Mean Score</th>
                    <th className="py-3 px-3">Entered</th>
                    <th className="py-3 px-3">Absent</th>
                    <th className="py-3 pl-3">Exempt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {performanceData.assessments.map((a) => (
                    <tr key={a.assessmentId}>
                      <td className="py-3.5 pr-4 font-semibold text-neutral-950">{a.name}</td>
                      <td className="py-3.5 px-3 tabular-nums">{a.maxScore}</td>
                      <td className="py-3.5 px-3 tabular-nums">{a.weight}%</td>
                      <td className="py-3.5 px-3 font-semibold tabular-nums">
                        {a.meanScoreDisplay}
                      </td>
                      <td className="py-3.5 px-3 text-[#22a028] font-medium tabular-nums">
                        {a.enteredCount}
                      </td>
                      <td className="py-3.5 px-3 text-amber-600 tabular-nums">{a.absentCount}</td>
                      <td className="py-3.5 pl-3 text-neutral-500 tabular-nums">{a.exemptCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'student' && (
        <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
          {students.length === 0 ? (
            <p className="text-[13px] text-neutral-400 py-8 text-center">
              No enrolled students in this class yet.
            </p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-neutral-950">
                    Individual Student Breakdown
                  </h2>
                  <p className="text-[12px] text-neutral-500">
                    Inspect weighted scores across configured term assessments.
                  </p>
                </div>
                <select
                  value={selectedStudent?.id ?? ''}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="px-4 py-2 rounded-full bg-[#f5f6f7] text-[13px] font-medium text-neutral-900 outline-hidden"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.firstName} {st.lastName} ({st.admissionNo})
                    </option>
                  ))}
                </select>
              </div>

              {selectedStudent && selectedStudentCalc && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-[18px] bg-[#f5f6f7]">
                    <span className="text-[11.5px] text-neutral-500">Weighted Total</span>
                    <div className="text-[24px] font-semibold text-neutral-950 mt-1 tabular-nums">
                      {dbStudentRow?.totalDisplay ?? selectedStudentCalc.percentageDisplay}%
                    </div>
                  </div>
                  <div className="p-4 rounded-[18px] bg-[#f5f6f7]">
                    <span className="text-[11.5px] text-neutral-500">Provisional Grade</span>
                    <div className="text-[24px] font-semibold text-neutral-950 mt-1">
                      {selectedStudentCalc.hasBlank ? 'Pending' : selectedStudentCalc.grade}
                    </div>
                  </div>
                  <div className="p-4 rounded-[18px] bg-[#f5f6f7]">
                    <span className="text-[11.5px] text-neutral-500">Class Subject Rank</span>
                    <div className="text-[24px] font-semibold text-neutral-950 mt-1">
                      {dbStudentRow?.position
                        ? `#${dbStudentRow.position}`
                        : 'Restricted / Pending'}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {subTab === 'reports' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="text-[15px] font-semibold text-neutral-950">CSV Mark Sheet Export</h3>
            <p className="text-[12.5px] text-neutral-500">
              Download {assignment.className} {assignment.subjectName} scores as UTF-8 CSV.
            </p>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="px-4 py-2 rounded-full bg-black text-white text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          <div className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="text-[15px] font-semibold text-neutral-950">Printable Score Sheet</h3>
            <p className="text-[12.5px] text-neutral-500">
              Open a formatted printable sheet for PDF saving or signing.
            </p>
            <button
              type="button"
              onClick={handlePrintScores}
              className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200 text-neutral-900 text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Print Score PDF</span>
            </button>
          </div>

          <div className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="text-[15px] font-semibold text-neutral-950">Attendance Summary</h3>
            <p className="text-[12.5px] text-neutral-500">
              Print the current daily register log for {assignment.className}.
            </p>
            <button
              type="button"
              onClick={handlePrintAttendance}
              className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200 text-neutral-900 text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>Print Attendance PDF</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
