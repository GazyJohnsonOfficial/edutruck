/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Printer,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { todayLabel } from '../data/schoolData';
import type {
  AcademicTerm,
  GradingBand,
  MarksSubmission,
  SchoolClass,
  StudentRecord,
  SubjectAssignment,
} from '../data/schoolData';

interface BroadsheetsViewProps {
  terms: AcademicTerm[];
  classes: SchoolClass[];
  subjects: SubjectAssignment[];
  gradingBands: GradingBand[];
  marksSubmissions: MarksSubmission[];
  students: StudentRecord[];
  schoolName?: string | undefined;
  onToast: (msg: string) => void;
}

type BroadsheetMode = 'class' | 'subject';
type SortKey = 'pos-asc' | 'pos-desc' | 'name-asc' | 'score-desc';

interface SubjectScoreDetail {
  subject: string;
  classWork: number;
  test: number;
  exam: number;
  total: number;
  grade: string;
  remark: string;
}

interface ClassBroadsheetRow {
  student: StudentRecord;
  fullName: string;
  scoresBySubject: Record<string, SubjectScoreDetail>;
  totalScore: number;
  average: number;
  overallGrade: string;
  overallRemark: string;
  positionNum: number;
  positionLabel: string;
}

interface SubjectBroadsheetRow {
  student: StudentRecord;
  fullName: string;
  classWork: number;
  test: number;
  exam: number;
  total: number;
  grade: string;
  remark: string;
  positionNum: number;
  positionLabel: string;
}

const CORE_SUBJECT_LIST = [
  'Mathematics',
  'English Language',
  'Integrated Science',
  'Computing & Coding',
  'World History',
];

function ordinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function getGradeForScore(score: number, bands: GradingBand[]): { grade: string; remark: string } {
  const rounded = Math.round(score);
  const found = bands.find((b) => rounded >= b.from && rounded <= b.to);
  if (found) return { grade: found.grade, remark: found.remark };
  if (rounded >= 85) return { grade: 'A', remark: 'Distinction' };
  if (rounded >= 75) return { grade: 'B+', remark: 'Very Good' };
  if (rounded >= 65) return { grade: 'B', remark: 'Good' };
  if (rounded >= 50) return { grade: 'C', remark: 'Credit' };
  return { grade: 'F', remark: 'Needs Support' };
}

function deterministicHash(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) % 997;
  }
  return h;
}

export function BroadsheetsView({
  terms,
  classes,
  subjects,
  gradingBands,
  marksSubmissions,
  students,
  schoolName,
  onToast,
}: BroadsheetsViewProps) {
  const defaultTermId = terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id ?? '';

  const [mode, setMode] = useState<BroadsheetMode>('class');
  const [selectedTermId, setSelectedTermId] = useState<string>(defaultTermId);
  const [selectedClassId, setSelectedClassId] = useState<string>('All');
  const [selectedSubject, setSelectedSubject] = useState<string>(CORE_SUBJECT_LIST[0]);
  const [sortBy, setSortBy] = useState<SortKey>('pos-asc');
  const [subjectSortCol, setSubjectSortCol] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightExtremes, setHighlightExtremes] = useState(true);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);

  const activeTerm = terms.find((t) => t.id === selectedTermId) ?? terms[0];
  const isUpcomingEmptyTerm =
    Boolean(activeTerm) && !activeTerm.isCurrent && !activeTerm.locked;

  const subjectNames = useMemo(() => {
    const fromProps = subjects.map((s) => s.name);
    const merged = Array.from(new Set([...CORE_SUBJECT_LIST, ...fromProps]));
    return merged;
  }, [subjects]);

  // Build deterministic, submission-synced marks per student per subject per term
  const baseStudentRows: ClassBroadsheetRow[] = useMemo(() => {
    if (isUpcomingEmptyTerm) return [];

    const activePool = students.filter(
      (s) =>
        s.status !== 'Withdrawn' &&
        (selectedClassId === 'All' || s.classId === selectedClassId) &&
        s.termAverage > 0
    );

    const termOffset = activeTerm?.locked ? -2.8 : 0;

    const computed = activePool.map((student) => {
      const fullName = `${student.firstName} ${student.lastName}`;
      const baseAvg = Math.max(40, Math.min(98, student.termAverage + termOffset));
      const scoresBySubject: Record<string, SubjectScoreDetail> = {};

      let runningTotal = 0;

      subjectNames.forEach((subjName, sIdx) => {
        // Check if marksSubmissions has an actual record for this student + subject in current term
        const matchingSub = !activeTerm?.locked
          ? marksSubmissions.find(
              (ms) =>
                ms.subject === subjName &&
                ms.scores.some((sc) => sc.studentName.toLowerCase() === fullName.toLowerCase())
            )
          : undefined;
        const explicitScore = matchingSub?.scores.find(
          (sc) => sc.studentName.toLowerCase() === fullName.toLowerCase()
        );

        let classWork: number;
        let test: number;
        let exam: number;
        let total: number;

        if (explicitScore) {
          classWork = explicitScore.classWork;
          test = explicitScore.test;
          exam = explicitScore.exam;
          total = explicitScore.total;
        } else {
          const variance = ((deterministicHash(`${student.id}-${subjName}-${selectedTermId}`) % 15) - 7) + (sIdx % 2 === 0 ? 1 : -1);
          total = Math.max(38, Math.min(99, Math.round(baseAvg + variance)));
          classWork = Math.min(20, Math.max(8, Math.round(total * 0.2)));
          test = Math.min(30, Math.max(10, Math.round(total * 0.3)));
          exam = Math.min(50, Math.max(15, total - classWork - test));
          total = classWork + test + exam;
        }

        const { grade, remark } = getGradeForScore(total, gradingBands);
        scoresBySubject[subjName] = {
          subject: subjName,
          classWork,
          test,
          exam,
          total,
          grade,
          remark,
        };
        runningTotal += total;
      });

      const average = Number((runningTotal / subjectNames.length).toFixed(1));
      const overall = getGradeForScore(average, gradingBands);

      return {
        student,
        fullName,
        scoresBySubject,
        totalScore: runningTotal,
        average,
        overallGrade: overall.grade,
        overallRemark: overall.remark,
        positionNum: 1,
        positionLabel: '1st',
      };
    });

    // Standard competition ranking (1, 1, 3) on average descending
    const rankedByAvg = [...computed].sort((a, b) => b.average - a.average);
    const totalCount = rankedByAvg.length;
    rankedByAvg.forEach((row, idx) => {
      if (idx > 0 && rankedByAvg[idx - 1].average === row.average) {
        row.positionNum = rankedByAvg[idx - 1].positionNum;
      } else {
        row.positionNum = idx + 1;
      }
      row.positionLabel = `${ordinalSuffix(row.positionNum)} / ${totalCount}`;
    });

    return computed;
  }, [
    isUpcomingEmptyTerm,
    students,
    selectedClassId,
    activeTerm,
    subjectNames,
    marksSubmissions,
    selectedTermId,
    gradingBands,
  ]);

  // Filtered + Sorted Class Broadsheet rows
  const classBroadsheetRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = baseStudentRows.filter(
      (r) =>
        !q ||
        r.fullName.toLowerCase().includes(q) ||
        r.student.admissionNo.toLowerCase().includes(q) ||
        r.student.className.toLowerCase().includes(q)
    );

    return [...filtered].sort((a, b) => {
      if (subjectSortCol) {
        return (
          (b.scoresBySubject[subjectSortCol]?.total ?? 0) -
          (a.scoresBySubject[subjectSortCol]?.total ?? 0)
        );
      }
      switch (sortBy) {
        case 'pos-asc':
          return a.positionNum - b.positionNum || b.average - a.average;
        case 'pos-desc':
          return b.positionNum - a.positionNum || a.average - b.average;
        case 'name-asc':
          return a.fullName.localeCompare(b.fullName);
        case 'score-desc':
          return b.average - a.average;
        default:
          return a.positionNum - b.positionNum;
      }
    });
  }, [baseStudentRows, searchQuery, sortBy, subjectSortCol]);

  // Subject Broadsheet rows (ranked specifically within selectedSubject)
  const subjectBroadsheetRows: SubjectBroadsheetRow[] = useMemo(() => {
    const mapped = baseStudentRows.map((r) => {
      const sc = r.scoresBySubject[selectedSubject];
      return {
        student: r.student,
        fullName: r.fullName,
        classWork: sc?.classWork ?? 0,
        test: sc?.test ?? 0,
        exam: sc?.exam ?? 0,
        total: sc?.total ?? 0,
        grade: sc?.grade ?? '—',
        remark: sc?.remark ?? '—',
        positionNum: 1,
        positionLabel: '1st',
      };
    });

    const ranked = [...mapped].sort((a, b) => b.total - a.total);
    ranked.forEach((row, idx) => {
      if (idx > 0 && ranked[idx - 1].total === row.total) {
        row.positionNum = ranked[idx - 1].positionNum;
      } else {
        row.positionNum = idx + 1;
      }
      row.positionLabel = `${ordinalSuffix(row.positionNum)} / ${ranked.length}`;
    });

    const q = searchQuery.trim().toLowerCase();
    const filtered = ranked.filter(
      (r) =>
        !q ||
        r.fullName.toLowerCase().includes(q) ||
        r.student.admissionNo.toLowerCase().includes(q) ||
        r.student.className.toLowerCase().includes(q)
    );

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'pos-asc':
          return a.positionNum - b.positionNum || b.total - a.total;
        case 'pos-desc':
          return b.positionNum - a.positionNum || a.total - b.total;
        case 'name-asc':
          return a.fullName.localeCompare(b.fullName);
        case 'score-desc':
          return b.total - a.total;
        default:
          return a.positionNum - b.positionNum;
      }
    });
  }, [baseStudentRows, selectedSubject, searchQuery, sortBy]);

  // Subject Summary Metrics for Class Matrix Footer
  const subjectStats = useMemo(() => {
    const stats: Record<string, { mean: number; high: number; passRate: number }> = {};
    subjectNames.forEach((subj) => {
      const vals = classBroadsheetRows.map((r) => r.scoresBySubject[subj]?.total ?? 0);
      if (vals.length === 0) {
        stats[subj] = { mean: 0, high: 0, passRate: 0 };
        return;
      }
      const sum = vals.reduce((acc, v) => acc + v, 0);
      const passed = vals.filter((v) => v >= 50).length;
      stats[subj] = {
        mean: Number((sum / vals.length).toFixed(1)),
        high: Math.max(...vals),
        passRate: Math.round((passed / vals.length) * 100),
      };
    });
    return stats;
  }, [classBroadsheetRows, subjectNames]);

  const activeSubjectSubmission = useMemo(
    () =>
      marksSubmissions.find(
        (m) =>
          m.subject === selectedSubject &&
          (selectedClassId === 'All' ||
            classes.find((c) => c.id === selectedClassId)?.name === m.className)
      ),
    [marksSubmissions, selectedSubject, selectedClassId, classes]
  );

  const selectedClassName =
    selectedClassId === 'All'
      ? 'All Classes'
      : classes.find((c) => c.id === selectedClassId)?.name ?? 'Selected Class';

  const overallSubjectMean = useMemo(() => {
    if (subjectBroadsheetRows.length === 0) return 0;
    const sum = subjectBroadsheetRows.reduce((a, b) => a + b.total, 0);
    return Number((sum / subjectBroadsheetRows.length).toFixed(1));
  }, [subjectBroadsheetRows]);

  const overallClassMean = useMemo(() => {
    if (classBroadsheetRows.length === 0) return 0;
    const sum = classBroadsheetRows.reduce((a, b) => a + b.average, 0);
    return Number((sum / classBroadsheetRows.length).toFixed(1));
  }, [classBroadsheetRows]);

  // Export directly to Excel (.xls Spreadsheet HTML Workbook)
  const handleExportExcel = () => {
    if (
      (mode === 'class' && classBroadsheetRows.length === 0) ||
      (mode === 'subject' && subjectBroadsheetRows.length === 0)
    ) {
      onToast('No broadsheet rows available to export for this term.');
      return;
    }

    const escHtml = (val: string | number) =>
      String(val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    let tableHtml = '';

    if (mode === 'class') {
      const headers = [
        'Position',
        'Admission #',
        'Student Name',
        'Class',
        ...subjectNames,
        'Total',
        'Average %',
        'Grade',
        'Standing',
      ];
      const bodyRows = classBroadsheetRows
        .map(
          (r) => `
          <tr>
            <td>${escHtml(r.positionLabel)}</td>
            <td>${escHtml(r.student.admissionNo)}</td>
            <td>${escHtml(r.fullName)}</td>
            <td>${escHtml(r.student.className)}</td>
            ${subjectNames
              .map((s) => `<td>${r.scoresBySubject[s]?.total ?? 0}</td>`)
              .join('')}
            <td><b>${r.totalScore}</b></td>
            <td><b>${r.average}%</b></td>
            <td>${escHtml(r.overallGrade)}</td>
            <td>${escHtml(r.overallRemark)}</td>
          </tr>`
        )
        .join('');

      const meanRow = `
        <tr style="background:#f4f5f8;font-weight:bold;">
          <td colspan="4">Class Subject Mean</td>
          ${subjectNames.map((s) => `<td>${subjectStats[s]?.mean ?? 0}%</td>`).join('')}
          <td>—</td>
          <td>${overallClassMean}%</td>
          <td colspan="2"></td>
        </tr>`;

      tableHtml = `
        <table>
          <thead>
            <tr><th colspan="${headers.length}" style="font-size:15px;text-align:left;">${escHtml(schoolName ?? 'School')} — Class Broadsheet</th></tr>
            <tr><th colspan="${headers.length}" style="font-size:12px;text-align:left;font-weight:normal;">Term: ${escHtml(activeTerm?.year ?? '')} ${escHtml(activeTerm?.name ?? '')} | Scope: ${escHtml(selectedClassName)}</th></tr>
            <tr style="background:#0d0c22;color:#ffffff;font-weight:bold;">
              ${headers.map((h) => `<th>${escHtml(h)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${bodyRows}
            ${meanRow}
          </tbody>
        </table>`;
    } else {
      const headers = [
        'Position',
        'Admission #',
        'Student Name',
        'Class',
        'Class Work (20%)',
        'Mid-Term Test (30%)',
        'Exam (50%)',
        'Total (100%)',
        'Grade',
        'Remark',
      ];
      const bodyRows = subjectBroadsheetRows
        .map(
          (r) => `
          <tr>
            <td>${escHtml(r.positionLabel)}</td>
            <td>${escHtml(r.student.admissionNo)}</td>
            <td>${escHtml(r.fullName)}</td>
            <td>${escHtml(r.student.className)}</td>
            <td>${r.classWork}</td>
            <td>${r.test}</td>
            <td>${r.exam}</td>
            <td><b>${r.total}</b></td>
            <td>${escHtml(r.grade)}</td>
            <td>${escHtml(r.remark)}</td>
          </tr>`
        )
        .join('');

      tableHtml = `
        <table>
          <thead>
            <tr><th colspan="${headers.length}" style="font-size:15px;text-align:left;">${escHtml(schoolName ?? 'School')} — Subject Broadsheet (${escHtml(selectedSubject)})</th></tr>
            <tr><th colspan="${headers.length}" style="font-size:12px;text-align:left;font-weight:normal;">Term: ${escHtml(activeTerm?.year ?? '')} ${escHtml(activeTerm?.name ?? '')} | Scope: ${escHtml(selectedClassName)} | Subject Mean: ${overallSubjectMean}%</th></tr>
            <tr style="background:#0d0c22;color:#ffffff;font-weight:bold;">
              ${headers.map((h) => `<th>${escHtml(h)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>`;
    }

    const excelDoc = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head><meta charset="UTF-8" /></head>
        <body>${tableHtml}</body>
      </html>`;

    const blob = new Blob([excelDoc], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slugClass = selectedClassName.toLowerCase().replace(/\s+/g, '-');
    const slugMode =
      mode === 'class' ? 'class-broadsheet' : `${selectedSubject.toLowerCase().replace(/\s+/g, '-')}-broadsheet`;
    a.download = `scholaris-${slugMode}-${slugClass}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Exported ${mode === 'class' ? 'Class' : selectedSubject} Broadsheet to Excel (.xls)`);
  };

  // Export CSV fallback
  const handleExportCsv = () => {
    if (
      (mode === 'class' && classBroadsheetRows.length === 0) ||
      (mode === 'subject' && subjectBroadsheetRows.length === 0)
    ) {
      onToast('No broadsheet rows available to export for this term.');
      return;
    }

    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    let csv = '';

    if (mode === 'class') {
      const header = [
        'Position',
        'AdmissionNo',
        'Student',
        'Class',
        ...subjectNames,
        'Total',
        'Average%',
        'Grade',
        'Remark',
      ].join(',');
      const lines = classBroadsheetRows.map((r) =>
        [
          esc(r.positionLabel),
          esc(r.student.admissionNo),
          esc(r.fullName),
          esc(r.student.className),
          ...subjectNames.map((s) => r.scoresBySubject[s]?.total ?? 0),
          r.totalScore,
          r.average,
          esc(r.overallGrade),
          esc(r.overallRemark),
        ].join(',')
      );
      csv = [header, ...lines].join('\n');
    } else {
      const header = 'Position,AdmissionNo,Student,Class,ClassWork(20),Test(30),Exam(50),Total(100),Grade,Remark';
      const lines = subjectBroadsheetRows.map((r) =>
        [
          esc(r.positionLabel),
          esc(r.student.admissionNo),
          esc(r.fullName),
          esc(r.student.className),
          r.classWork,
          r.test,
          r.exam,
          r.total,
          esc(r.grade),
          esc(r.remark),
        ].join(',')
      );
      csv = [header, ...lines].join('\n');
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scholaris-${mode}-broadsheet.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('Exported broadsheet (CSV)');
  };

  const renderScoreBadge = (score: number) => {
    if (!highlightExtremes) {
      return <span className="font-medium text-[#111827] tabular-nums">{score}</span>;
    }
    if (score >= 85) {
      return (
        <span className="inline-flex items-center justify-center min-w-[34px] px-1.5 py-0.5 rounded-[8px] bg-[#ECFDF5] text-[#059669] font-semibold tabular-nums">
          {score}
        </span>
      );
    }
    if (score < 50) {
      return (
        <span className="inline-flex items-center justify-center min-w-[34px] px-1.5 py-0.5 rounded-[8px] bg-[#FFF1F2] text-[#E11D48] font-semibold tabular-nums">
          {score}
        </span>
      );
    }
    return <span className="font-medium text-[#111827] tabular-nums">{score}</span>;
  };

  return (
    <div className="space-y-4">
      {/* Main Broadsheet Workspace Card */}
      <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 shadow-[0_1px_3px_rgba(15,23,42,0.02)]">
        {/* Header Row + Mode Switcher + Export Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#F3F4F6]">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-[#111827]">
                Class &amp; Subject Broadsheets
              </h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5">
                {activeTerm?.year} · {activeTerm?.name} · {selectedClassName}
                {activeTerm?.locked ? ' (Locked Archive)' : ''}
              </p>
            </div>

            <div className="flex items-center gap-1 bg-[#F4F5F8] p-1 rounded-full">
              <button
                type="button"
                onClick={() => {
                  setMode('class');
                  setSubjectSortCol(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                  mode === 'class'
                    ? 'bg-[#0D0C22] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Class Matrix
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('subject');
                  setSubjectSortCol(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                  mode === 'subject'
                    ? 'bg-[#0D0C22] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Subject Breakdown
              </button>
            </div>
          </div>

          {/* Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintPreviewOpen(true)}
              className="px-3.5 py-2 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#111827] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Printer-Friendly Sheet
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#111827] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-4 py-2 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export to Excel
            </button>
          </div>
        </div>

        {/* Filter & Sort Toolbar */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {/* Term Filter */}
          <div className="flex items-center gap-1.5 bg-[#F4F5F8] px-3 py-1.5 rounded-full">
            <Filter className="w-3.5 h-3.5 text-[#6B7280]" />
            <span className="text-[11.5px] text-[#6B7280] font-medium">Term:</span>
            <select
              aria-label="Filter by term"
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              className="bg-transparent text-[12.5px] font-medium text-[#111827] focus:outline-none cursor-pointer"
            >
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.year} · {t.name} {t.isCurrent ? '(Current)' : t.locked ? '(Locked)' : '(Upcoming)'}
                </option>
              ))}
            </select>
          </div>

          {/* Class Filter */}
          <div className="flex items-center gap-1.5 bg-[#F4F5F8] px-3 py-1.5 rounded-full">
            <span className="text-[11.5px] text-[#6B7280] font-medium">Class:</span>
            <select
              aria-label="Filter by class"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="bg-transparent text-[12.5px] font-medium text-[#111827] focus:outline-none cursor-pointer"
            >
              <option value="All">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Subject Filter (shown in Subject Breakdown mode) */}
          {mode === 'subject' && (
            <div className="flex items-center gap-1.5 bg-[#F1EFFD] px-3 py-1.5 rounded-full">
              <span className="text-[11.5px] text-[#5B3DF5] font-medium">Subject:</span>
              <select
                aria-label="Select subject"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="bg-transparent text-[12.5px] font-semibold text-[#5B3DF5] focus:outline-none cursor-pointer"
              >
                {subjectNames.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Sort by Position / Name / Score */}
          <div className="flex items-center gap-1.5 bg-[#F4F5F8] px-3 py-1.5 rounded-full">
            <ArrowDownUp className="w-3.5 h-3.5 text-[#6B7280]" />
            <span className="text-[11.5px] text-[#6B7280] font-medium">Sort:</span>
            <select
              aria-label="Sort broadsheet"
              value={subjectSortCol ? 'custom-subject' : sortBy}
              onChange={(e) => {
                setSubjectSortCol(null);
                setSortBy(e.target.value as SortKey);
              }}
              className="bg-transparent text-[12.5px] font-medium text-[#111827] focus:outline-none cursor-pointer"
            >
              <option value="pos-asc">Position (1st → Last)</option>
              <option value="pos-desc">Position (Last → 1st)</option>
              <option value="score-desc">Score / Average (High → Low)</option>
              <option value="name-asc">Student Name (A → Z)</option>
              {subjectSortCol && (
                <option value="custom-subject">Sorted by {subjectSortCol}</option>
              )}
            </select>
          </div>

          {/* Search Student */}
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student or Adm #..."
              className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C47FF]"
            />
          </div>

          {/* Highlight Threshold Toggle */}
          <button
            type="button"
            onClick={() => setHighlightExtremes((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
              highlightExtremes
                ? 'bg-[#F1EFFD] text-[#5B3DF5]'
                : 'bg-[#F4F5F8] text-[#6B7280]'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Highlight Bands
          </button>
        </div>

        {/* Summary Strip */}
        {!isUpcomingEmptyTerm && (
          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
              <p className="text-[11px] font-medium text-[#6B7280]">Students Ranked</p>
              <p className="mt-1 text-[22px] font-semibold text-[#111827] tabular-nums">
                {mode === 'class' ? classBroadsheetRows.length : subjectBroadsheetRows.length}
              </p>
            </div>
            <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
              <p className="text-[11px] font-medium text-[#6B7280]">
                {mode === 'class' ? 'Cohort Mean Average' : `${selectedSubject} Mean`}
              </p>
              <p className="mt-1 text-[22px] font-semibold text-[#111827] tabular-nums">
                {mode === 'class' ? overallClassMean : overallSubjectMean}%
              </p>
            </div>
            <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
              <p className="text-[11px] font-medium text-[#6B7280]">Top Performer</p>
              <p className="mt-1 text-[14px] font-semibold text-[#111827] truncate">
                {mode === 'class'
                  ? [...baseStudentRows].sort((a, b) => a.positionNum - b.positionNum)[0]?.fullName ?? '—'
                  : [...subjectBroadsheetRows].sort((a, b) => a.positionNum - b.positionNum)[0]
                      ?.fullName ?? '—'}
              </p>
              <p className="text-[11px] text-[#059669] font-medium tabular-nums">
                {mode === 'class'
                  ? `${[...baseStudentRows].sort((a, b) => a.positionNum - b.positionNum)[0]?.average ?? 0}% overall`
                  : `${[...subjectBroadsheetRows].sort((a, b) => a.positionNum - b.positionNum)[0]?.total ?? 0}% in ${selectedSubject}`}
              </p>
            </div>
            <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
              <p className="text-[11px] font-medium text-[#6B7280]">
                {mode === 'class' ? 'Distinction Count (≥85%)' : 'Subject Approval Status'}
              </p>
              {mode === 'class' ? (
                <p className="mt-1 text-[22px] font-semibold text-[#059669] tabular-nums">
                  {classBroadsheetRows.filter((r) => r.average >= 85).length}
                </p>
              ) : (
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-medium ${
                      activeSubjectSubmission?.status === 'Approved'
                        ? 'bg-[#ECFDF5] text-[#059669]'
                        : activeSubjectSubmission?.status === 'Late'
                        ? 'bg-[#FFF1F2] text-[#E11D48]'
                        : 'bg-[#EEF2FF] text-[#4F46E5]'
                    }`}
                  >
                    {activeSubjectSubmission?.status ?? 'Synced'}
                  </span>
                  {activeSubjectSubmission && (
                    <span className="text-[11.5px] text-[#6B7280] truncate">
                      {activeSubjectSubmission.teacher}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Empty State for Upcoming Term */}
        {isUpcomingEmptyTerm ? (
          <div className="mt-5 p-8 rounded-[18px] bg-[#F4F5F8] text-center">
            <Award className="w-8 h-8 text-[#6C47FF] mx-auto" />
            <h3 className="mt-2.5 text-[15px] font-semibold text-[#111827]">
              No Marks Entered for {activeTerm?.name}
            </h3>
            <p className="mt-1 text-[12.5px] text-[#6B7280] max-w-md mx-auto">
              This academic term begins on {activeTerm?.startDate}. Select the current term or a locked historical term to review broadsheet results.
            </p>
            <button
              type="button"
              onClick={() => setSelectedTermId(defaultTermId)}
              className="mt-4 px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
            >
              Switch to Current Term
            </button>
          </div>
        ) : mode === 'class' ? (
          /* CLASS MULTI-SUBJECT BROADSHEET MATRIX */
          <div className="mt-4 overflow-x-auto border border-[#ECEEF2] rounded-[18px]">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#F4F5F8] text-[#4B5563] font-medium">
                  <th className="py-3 px-3 whitespace-nowrap">Pos</th>
                  <th className="py-3 px-3 whitespace-nowrap">Student</th>
                  <th className="py-3 px-3 whitespace-nowrap">Class</th>
                  {subjectNames.map((subj) => (
                    <th key={subj} className="py-3 px-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setSubjectSortCol((prev) => (prev === subj ? null : subj))
                        }
                        title={`Sort by ${subj}`}
                        className={`inline-flex items-center gap-1 cursor-pointer hover:text-[#111827] ${
                          subjectSortCol === subj ? 'text-[#5B3DF5] font-semibold' : ''
                        }`}
                      >
                        <span>{subj.split(' ')[0]}</span>
                        <ArrowDownUp className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                  ))}
                  <th className="py-3 px-3 text-right whitespace-nowrap">Total</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Avg %</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Grade</th>
                  <th className="py-3 px-3 whitespace-nowrap">Standing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {classBroadsheetRows.length === 0 ? (
                  <tr>
                    <td colSpan={subjectNames.length + 7} className="py-8 text-center text-[#6B7280]">
                      No scored students match the selected class or search filter.
                    </td>
                  </tr>
                ) : (
                  classBroadsheetRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-[#FAFBFD]">
                      <td className="py-3 px-3 font-semibold text-[#5B3DF5] tabular-nums whitespace-nowrap">
                        {row.positionLabel}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-semibold text-[#111827]">{row.fullName}</p>
                        <p className="text-[11px] text-[#6B7280] tabular-nums">
                          {row.student.admissionNo}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-[#4B5563] whitespace-nowrap">
                        {row.student.className}
                      </td>
                      {subjectNames.map((subj) => {
                        const score = row.scoresBySubject[subj]?.total ?? 0;
                        return (
                          <td key={subj} className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSubject(subj);
                                setMode('subject');
                              }}
                              title={`Inspect ${subj} assessment breakdown`}
                              className="cursor-pointer hover:opacity-80"
                            >
                              {renderScoreBadge(score)}
                            </button>
                          </td>
                        );
                      })}
                      <td className="py-3 px-3 text-right font-semibold text-[#111827] tabular-nums">
                        {row.totalScore}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-[#111827] tabular-nums">
                        {row.average}%
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            row.overallGrade === 'A'
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : row.overallGrade === 'F'
                              ? 'bg-[#FFF1F2] text-[#E11D48]'
                              : 'bg-[#F4F5F8] text-[#111827]'
                          }`}
                        >
                          {row.overallGrade}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[12px] text-[#4B5563] whitespace-nowrap">
                        {row.overallRemark}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {classBroadsheetRows.length > 0 && (
                <tfoot className="bg-[#FAFBFD] border-t-2 border-[#E8EAF0] text-[12px]">
                  <tr>
                    <td colSpan={3} className="py-2.5 px-3 font-semibold text-[#111827]">
                      Subject Mean Average
                    </td>
                    {subjectNames.map((subj) => (
                      <td
                        key={subj}
                        className="py-2.5 px-3 text-center font-semibold text-[#111827] tabular-nums"
                      >
                        {subjectStats[subj]?.mean ?? 0}%
                      </td>
                    ))}
                    <td className="py-2.5 px-3 text-right text-[#6B7280]">—</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#5B3DF5] tabular-nums">
                      {overallClassMean}%
                    </td>
                    <td colSpan={2} className="py-2.5 px-3 text-[#6B7280]">
                      Cohort Mean
                    </td>
                  </tr>
                  <tr className="border-t border-[#F3F4F6]">
                    <td colSpan={3} className="py-2 px-3 font-medium text-[#6B7280]">
                      Pass Rate (≥ 50%)
                    </td>
                    {subjectNames.map((subj) => (
                      <td
                        key={subj}
                        className="py-2 px-3 text-center text-[#059669] font-medium tabular-nums"
                      >
                        {subjectStats[subj]?.passRate ?? 0}%
                      </td>
                    ))}
                    <td colSpan={4} className="py-2 px-3 text-[#6B7280] text-[11px]">
                      Click any subject score cell to open full assessment breakdown
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          /* SUBJECT ASSESSMENT BREAKDOWN BROADSHEET */
          <div className="mt-4 overflow-x-auto border border-[#ECEEF2] rounded-[18px]">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#F4F5F8] text-[#4B5563] font-medium">
                  <th className="py-3 px-3 whitespace-nowrap">Subject Pos</th>
                  <th className="py-3 px-3 whitespace-nowrap">Admission #</th>
                  <th className="py-3 px-3 whitespace-nowrap">Student</th>
                  <th className="py-3 px-3 whitespace-nowrap">Class</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Class Work (20%)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Mid-Term (30%)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Exam (50%)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Total (100%)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">vs Mean</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Grade</th>
                  <th className="py-3 px-3 whitespace-nowrap">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {subjectBroadsheetRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-[#6B7280]">
                      No subject records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  subjectBroadsheetRows.map((r) => {
                    const delta = Number((r.total - overallSubjectMean).toFixed(1));
                    return (
                      <tr key={r.student.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-3 px-3 font-semibold text-[#5B3DF5] tabular-nums whitespace-nowrap">
                          {r.positionLabel}
                        </td>
                        <td className="py-3 px-3 text-[#6B7280] tabular-nums whitespace-nowrap">
                          {r.student.admissionNo}
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#111827] whitespace-nowrap">
                          {r.fullName}
                        </td>
                        <td className="py-3 px-3 text-[#4B5563] whitespace-nowrap">
                          {r.student.className}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#374151]">
                          {r.classWork}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#374151]">
                          {r.test}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#374151]">
                          {r.exam}
                        </td>
                        <td className="py-3 px-3 text-right">{renderScoreBadge(r.total)}</td>
                        <td
                          className={`py-3 px-3 text-right font-medium tabular-nums ${
                            delta >= 0 ? 'text-[#059669]' : 'text-[#D97706]'
                          }`}
                        >
                          {delta >= 0 ? `+${delta}` : delta}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              r.grade === 'A'
                                ? 'bg-[#ECFDF5] text-[#059669]'
                                : r.grade === 'F'
                                ? 'bg-[#FFF1F2] text-[#E11D48]'
                                : 'bg-[#F4F5F8] text-[#111827]'
                            }`}
                          >
                            {r.grade}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[#4B5563] whitespace-nowrap">
                          {r.remark}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Printer-Friendly Broadsheet Preview Modal */}
      {printPreviewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-start justify-center p-4 sm:p-6 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible print:block"
          role="dialog"
          aria-modal="true"
          aria-label="Printer-Friendly Broadsheet Preview"
        >
          <div className="bg-white rounded-[22px] w-full max-w-5xl border border-[#E8EAF0] shadow-xl overflow-hidden print:max-w-none print:rounded-none print:border-0 print:shadow-none print:overflow-visible">
            {/* Modal Control Bar (Hidden when printing) */}
            <div className="px-6 py-4 bg-[#F4F5F8] border-b border-[#E8EAF0] flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                <span className="text-[13px] font-semibold text-[#111827]">
                  Printer-Friendly Broadsheet Layout (Landscape A4 Ready)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3.5 py-1.5 rounded-full bg-white border border-[#E2E4EC] text-[12px] font-medium text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Excel (.xls)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.print();
                    onToast('Opened system print / Save as PDF dialog');
                  }}
                  className="px-4 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save as PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  aria-label="Close print preview"
                  className="p-1.5 rounded-full hover:bg-[#EAECEF] text-[#4B5563] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Sheet Surface */}
            <div id="broadsheet-print-sheet" className="p-6 sm:p-8 space-y-5 bg-white text-[#111827]">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b-2 border-[#111827]">
                <div>
                  <h3 className="text-[20px] font-bold tracking-tight">
                    SCHOLARIS INTERNATIONAL ACADEMY
                  </h3>
                  <p className="text-[12.5px] text-[#4B5563] mt-0.5">
                    Official {mode === 'class' ? 'Class Master Broadsheet' : `Subject Broadsheet — ${selectedSubject}`}
                  </p>
                </div>
                <div className="text-right text-[12px] space-y-0.5 tabular-nums">
                  <p>
                    <strong>Academic Term:</strong> {activeTerm?.year} · {activeTerm?.name}
                  </p>
                  <p>
                    <strong>Class Scope:</strong> {selectedClassName} ·{' '}
                    <strong>Cohort Mean:</strong>{' '}
                    {mode === 'class' ? overallClassMean : overallSubjectMean}%
                  </p>
                  <p className="text-[#6B7280]">Generated: {todayLabel()}</p>
                </div>
              </div>

              {mode === 'class' ? (
                <table className="w-full text-left border-collapse text-[11.5px] border border-[#D1D5DB]">
                  <thead>
                    <tr className="bg-[#F3F4F6] text-[#111827] font-semibold">
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Pos</th>
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Adm #</th>
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Student Name</th>
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Class</th>
                      {subjectNames.map((s) => (
                        <th key={s} className="py-2 px-2 text-center border border-[#D1D5DB]">
                          {s.split(' ')[0]}
                        </th>
                      ))}
                      <th className="py-2 px-2 text-right border border-[#D1D5DB]">Total</th>
                      <th className="py-2 px-2 text-right border border-[#D1D5DB]">Avg %</th>
                      <th className="py-2 px-2 text-center border border-[#D1D5DB]">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classBroadsheetRows.map((row) => (
                      <tr key={row.student.id}>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB] font-semibold tabular-nums">
                          {row.positionLabel}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB] tabular-nums">
                          {row.student.admissionNo}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB] font-medium">
                          {row.fullName}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB]">
                          {row.student.className}
                        </td>
                        {subjectNames.map((s) => (
                          <td key={s} className="py-1.5 px-2 text-center border border-[#D1D5DB] tabular-nums">
                            {row.scoresBySubject[s]?.total ?? 0}
                          </td>
                        ))}
                        <td className="py-1.5 px-2 text-right border border-[#D1D5DB] font-semibold tabular-nums">
                          {row.totalScore}
                        </td>
                        <td className="py-1.5 px-2 text-right border border-[#D1D5DB] font-semibold tabular-nums">
                          {row.average}%
                        </td>
                        <td className="py-1.5 px-2 text-center border border-[#D1D5DB] font-semibold">
                          {row.overallGrade}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-[11.5px] border border-[#D1D5DB]">
                  <thead>
                    <tr className="bg-[#F3F4F6] text-[#111827] font-semibold">
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Pos</th>
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Adm #</th>
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Student Name</th>
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Class</th>
                      <th className="py-2 px-2 text-right border border-[#D1D5DB]">CW (20%)</th>
                      <th className="py-2 px-2 text-right border border-[#D1D5DB]">Test (30%)</th>
                      <th className="py-2 px-2 text-right border border-[#D1D5DB]">Exam (50%)</th>
                      <th className="py-2 px-2 text-right border border-[#D1D5DB]">Total (100%)</th>
                      <th className="py-2 px-2 text-center border border-[#D1D5DB]">Grade</th>
                      <th className="py-2 px-2.5 border border-[#D1D5DB]">Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjectBroadsheetRows.map((r) => (
                      <tr key={r.student.id}>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB] font-semibold tabular-nums">
                          {r.positionLabel}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB] tabular-nums">
                          {r.student.admissionNo}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB] font-medium">
                          {r.fullName}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB]">
                          {r.student.className}
                        </td>
                        <td className="py-1.5 px-2 text-right border border-[#D1D5DB] tabular-nums">
                          {r.classWork}
                        </td>
                        <td className="py-1.5 px-2 text-right border border-[#D1D5DB] tabular-nums">
                          {r.test}
                        </td>
                        <td className="py-1.5 px-2 text-right border border-[#D1D5DB] tabular-nums">
                          {r.exam}
                        </td>
                        <td className="py-1.5 px-2 text-right border border-[#D1D5DB] font-semibold tabular-nums">
                          {r.total}
                        </td>
                        <td className="py-1.5 px-2 text-center border border-[#D1D5DB] font-semibold">
                          {r.grade}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#D1D5DB]">{r.remark}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Official Sign-Off Footer */}
              <div className="pt-6 grid grid-cols-3 gap-6 text-[11.5px] text-[#4B5563]">
                <div className="pt-6 border-t border-[#9CA3AF]">
                  <p className="font-semibold text-[#111827]">Academic Coordinator</p>
                  <p>Verified &amp; Collated</p>
                </div>
                <div className="pt-6 border-t border-[#9CA3AF]">
                  <p className="font-semibold text-[#111827]">Headteacher / Principal</p>
                  <p>Signature &amp; School Stamp</p>
                </div>
                <div className="pt-6 border-t border-[#9CA3AF] text-right">
                  <p className="font-semibold text-[#111827]">Grading Key</p>
                  <p>A ≥85 · B+ ≥75 · B ≥65 · C ≥50 · F &lt;50</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
