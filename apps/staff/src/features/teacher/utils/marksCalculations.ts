import type {
  AssessmentDef,
  ClassAssignment,
  DailyRegister,
  GradingBand,
  Student,
  StudentMarkEntry,
  TeacherProfile,
} from '../types/teacher';

export interface CalculatedScore {
  total: number;
  percentage: number;
  percentageDisplay: string;
  grade: string;
  gradeRemark: string;
  isComplete: boolean;
  hasBlank: boolean;
  hasAbsent: boolean;
  hasExempt: boolean;
  isOutlier: boolean;
}

export interface ClassStats {
  totalStudents: number;
  enteredCount: number;
  blankCount: number;
  absentCount: number;
  exemptCount: number;
  classAverage: number;
  classAverageDisplay: string;
  passRate: number;
  highestScore: number;
  lowestScore: number;
  gradeDistribution: Record<string, number>;
}

/** Exact truncation to 2 decimal places — never rounds. */
export function truncateTwoDecimals(value: number): number {
  return Math.trunc(value * 100) / 100;
}

export function formatScoreTruncated(value: number): string {
  return truncateTwoDecimals(value).toFixed(2);
}

/** Maps a numeric score against active school grading bands (or default fallback when none configured). */
export function getGradeBand(
  score: number,
  bands: GradingBand[] = [],
): { grade: string; remark: string } {
  if (bands.length > 0) {
    const match = bands.find((b) => score >= b.from && score <= b.to);
    if (match) return { grade: match.grade, remark: match.remark ?? '' };
  }
  if (score >= 80) return { grade: 'A1', remark: 'Excellent' };
  if (score >= 75) return { grade: 'B2', remark: 'Very Good' };
  if (score >= 70) return { grade: 'B3', remark: 'Good' };
  if (score >= 65) return { grade: 'C4', remark: 'Credit' };
  if (score >= 60) return { grade: 'C5', remark: 'Credit' };
  if (score >= 55) return { grade: 'C6', remark: 'Credit' };
  if (score >= 50) return { grade: 'D7', remark: 'Pass' };
  if (score >= 45) return { grade: 'E8', remark: 'Weak Pass' };
  return { grade: 'F9', remark: 'Fail' };
}

export function validateScore(value: string | number, maxScore: number): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim().toUpperCase();
    if (trimmed === '' || trimmed === 'AB' || trimmed === 'EX') {
      return null;
    }
    const num = Number(trimmed);
    if (Number.isNaN(num)) {
      return 'Enter a valid number, AB, or EX';
    }
    if (num < 0) return 'Score cannot be negative';
    if (num > maxScore) return `Score exceeds maximum of ${maxScore}`;
    return null;
  }
  if (value < 0) return 'Score cannot be negative';
  if (value > maxScore) return `Score exceeds maximum of ${maxScore}`;
  return null;
}

export function calculateStudentScore(
  entry: StudentMarkEntry,
  assessments: AssessmentDef[],
  bands: GradingBand[] = [],
): CalculatedScore {
  let weightedSum = 0;
  let weightActive = 0;
  let hasBlank = false;
  let hasAbsent = false;
  let hasExempt = false;

  if (assessments.length === 0) {
    return {
      total: 0,
      percentage: 0,
      percentageDisplay: '0.00',
      grade: '—',
      gradeRemark: '',
      isComplete: false,
      hasBlank: true,
      hasAbsent: false,
      hasExempt: false,
      isOutlier: false,
    };
  }

  for (const a of assessments) {
    const val = entry.scores[a.id];
    if (val === undefined) {
      hasBlank = true;
    } else if (val === 'AB') {
      hasAbsent = true;
      weightActive += a.weightPct;
    } else if (val === 'EX') {
      hasExempt = true;
    } else if (typeof val === 'number') {
      weightedSum += (val / Math.max(1, a.maxScore)) * a.weightPct;
      weightActive += a.weightPct;
    }
  }

  const totalWeight = assessments.reduce((sum, a) => sum + a.weightPct, 0);
  let percentage = 0;
  if (weightActive > 0) {
    percentage =
      hasExempt && weightActive < totalWeight
        ? (weightedSum / weightActive) * 100
        : totalWeight > 0
          ? (weightedSum / totalWeight) * 100
          : weightedSum;
  }

  const truncatedPct = truncateTwoDecimals(percentage);
  const { grade, remark } = getGradeBand(percentage, bands);

  const isOutlier =
    entry.lastTermTotal != null &&
    !hasBlank &&
    weightActive > 0 &&
    Math.abs(truncatedPct - entry.lastTermTotal) >= 22;

  return {
    total: truncateTwoDecimals(weightedSum),
    percentage: truncatedPct,
    percentageDisplay: formatScoreTruncated(percentage),
    grade: hasBlank && weightActive === 0 ? '—' : grade,
    gradeRemark: remark,
    isComplete: !hasBlank,
    hasBlank,
    hasAbsent,
    hasExempt,
    isOutlier,
  };
}

export function calculateClassStats(
  students: Student[],
  entries: StudentMarkEntry[],
  assessments: AssessmentDef[],
  bands: GradingBand[] = [],
): ClassStats {
  let enteredCount = 0;
  let blankCount = 0;
  let absentCount = 0;
  let exemptCount = 0;
  let scoreSum = 0;
  let countForAverage = 0;
  let highestScore = 0;
  let lowestScore = 100;
  let passCount = 0;
  const gradeDistribution: Record<string, number> = {};

  students.forEach((student) => {
    const entry = entries.find((m) => m.studentId === student.id) ?? {
      studentId: student.id,
      scores: {},
    };
    const calc = calculateStudentScore(entry, assessments, bands);
    if (calc.hasBlank) blankCount += 1;
    else enteredCount += 1;
    if (calc.hasAbsent) absentCount += 1;
    if (calc.hasExempt) exemptCount += 1;

    if (!calc.hasBlank && assessments.length > 0) {
      scoreSum += calc.percentage;
      countForAverage += 1;
      if (calc.percentage > highestScore) highestScore = calc.percentage;
      if (calc.percentage < lowestScore) lowestScore = calc.percentage;
      if (calc.percentage >= 50) passCount += 1;
      gradeDistribution[calc.grade] = (gradeDistribution[calc.grade] ?? 0) + 1;
    }
  });

  const avg = countForAverage > 0 ? scoreSum / countForAverage : 0;
  const passRate = countForAverage > 0 ? Math.round((passCount / countForAverage) * 100) : 0;

  return {
    totalStudents: students.length,
    enteredCount,
    blankCount,
    absentCount,
    exemptCount,
    classAverage: truncateTwoDecimals(avg),
    classAverageDisplay: countForAverage > 0 ? formatScoreTruncated(avg) : '0.00',
    passRate,
    highestScore: countForAverage > 0 ? highestScore : 0,
    lowestScore: countForAverage > 0 ? lowestScore : 0,
    gradeDistribution,
  };
}

export function validateForSubmission(
  students: Student[],
  entries: StudentMarkEntry[],
  assessments: AssessmentDef[],
): {
  canSubmit: boolean;
  blankCount: number;
  outlierCount: number;
  issues: string[];
} {
  const issues: string[] = [];
  if (assessments.length === 0) {
    issues.push('No assessments configured for this subject and term yet.');
    return { canSubmit: false, blankCount: students.length, outlierCount: 0, issues };
  }
  if (students.length === 0) {
    issues.push('No actively enrolled students in this class yet.');
    return { canSubmit: false, blankCount: 0, outlierCount: 0, issues };
  }

  let blankCount = 0;
  let outlierCount = 0;
  students.forEach((student) => {
    const entry = entries.find((m) => m.studentId === student.id) ?? {
      studentId: student.id,
      scores: {},
    };
    const calc = calculateStudentScore(entry, assessments);
    if (calc.hasBlank) blankCount += 1;
    if (calc.isOutlier) outlierCount += 1;
  });

  if (blankCount > 0) {
    issues.push(
      `${blankCount} student(s) still have blank assessment cells. Enter a numeric score, AB (Absent), or EX (Exempt) before submitting.`,
    );
  }

  return {
    canSubmit: blankCount === 0,
    blankCount,
    outlierCount,
    issues,
  };
}

export function parsePastedMarks(
  text: string,
  maxScore: number,
): {
  success: boolean;
  validRows: { admissionNo: string; score: number | 'AB' | 'EX' }[];
  errors: string[];
} {
  const lines = text.trim().split(/\r?\n/);
  const validRows: { admissionNo: string; score: number | 'AB' | 'EX' }[] = [];
  const errors: string[] = [];

  const unquote = (s: string) =>
    s
      .trim()
      .replace(/^"(.*)"$/, '$1')
      .trim();

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const parts = trimmed.split(/[\t,]/).map(unquote);
    if (parts.length < 2) {
      errors.push(`Row ${index + 1}: Expected admission number and score, got "${line}"`);
      return;
    }
    const admissionNo = parts[0]!;
    if (index === 0 && /^(adm|admission|student\s*id|id)/i.test(admissionNo)) {
      return; // Skip CSV header row automatically
    }
    // Support both 2-column (AdmNo, Score) and 3-column template (AdmNo, StudentName, Score)
    const rawCandidate = parts.length >= 3 && parts[2] !== '' ? parts[2]! : parts[1]!;
    const rawVal = rawCandidate.toUpperCase();
    if (rawVal === '') return;
    if (rawVal === 'AB' || rawVal === 'EX') {
      validRows.push({ admissionNo, score: rawVal });
      return;
    }
    const num = Number(rawVal);
    if (Number.isNaN(num)) {
      errors.push(`Row ${index + 1} (${admissionNo}): Invalid mark value "${rawVal}"`);
      return;
    }
    if (num < 0 || num > maxScore) {
      errors.push(
        `Row ${index + 1} (${admissionNo}): Score ${num} is out of range (0 to ${maxScore})`,
      );
      return;
    }
    validRows.push({ admissionNo, score: num });
  });

  return { success: errors.length === 0, validRows, errors };
}

export function generateCsvContent(
  students: Student[],
  marks: StudentMarkEntry[],
  assessments: AssessmentDef[],
  bands: GradingBand[] = [],
): string {
  const headers = [
    'Admission Number',
    'Student Name',
    ...assessments.map((a) => `${a.name} (/${a.maxScore})`),
    'Total (%)',
    'Grade',
    'Subject Remark',
  ];
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(',')];

  students.forEach((s) => {
    const entry = marks.find((m) => m.studentId === s.id) ?? { studentId: s.id, scores: {} };
    const calc = calculateStudentScore(entry, assessments, bands);
    const cols = assessments.map((a) => {
      const v = entry.scores[a.id];
      return v === undefined ? '' : String(v);
    });
    const row = [
      s.admissionNo,
      `${s.firstName} ${s.lastName}`,
      ...cols,
      !calc.hasBlank ? calc.percentageDisplay : '',
      !calc.hasBlank ? calc.grade : '',
      entry.subjectRemark ?? '',
    ];
    lines.push(row.map(esc).join(','));
  });

  return lines.join('\n');
}

export function printClassScoresSheet({
  assignment,
  teacher,
  students,
  marks,
  assessments,
  bands = [],
}: {
  assignment: ClassAssignment;
  teacher: TeacherProfile;
  students: Student[];
  marks: StudentMarkEntry[];
  assessments: AssessmentDef[];
  bands?: GradingBand[];
}): void {
  const stats = calculateClassStats(students, marks, assessments, bands);
  const esc = (s: string | number) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rowsHtml = students
    .map((st, idx) => {
      const entry = marks.find((m) => m.studentId === st.id) ?? { studentId: st.id, scores: {} };
      const calc = calculateStudentScore(entry, assessments, bands);
      const cells = assessments
        .map((a) => {
          const v = entry.scores[a.id];
          return `<td>${esc(v === undefined ? '—' : v)}</td>`;
        })
        .join('');
      return `<tr>
        <td>${idx + 1}</td>
        <td>${esc(st.admissionNo)}</td>
        <td>${esc(`${st.firstName} ${st.lastName}`)}</td>
        ${cells}
        <td><strong>${esc(!calc.hasBlank ? `${calc.percentageDisplay}%` : '—')}</strong></td>
        <td>${esc(!calc.hasBlank ? calc.grade : '—')}</td>
      </tr>`;
    })
    .join('');

  const w = window.open('', '_blank', 'width=960,height=720');
  if (!w) throw new Error('Pop-up blocked — allow pop-ups to print or save PDF.');
  w.document
    .write(`<!doctype html><html><head><title>${esc(assignment.className)} - ${esc(assignment.subjectName)} Scores</title>
    <style>body{font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#0f172a}h1{margin:0;font-size:18px}p{margin:4px 0;font-size:12px;color:#475569}table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f8fafc}</style>
    </head><body>
    <h1>${esc(teacher.schoolName.toUpperCase())}</h1>
    <p>${esc(teacher.currentTerm || 'Current Term')} · ${esc(assignment.className)} · ${esc(assignment.subjectName)} (${esc(assignment.subjectCode)})</p>
    <p>Teacher: ${esc(teacher.name)} · Class Mean: ${esc(stats.classAverageDisplay)}% · Pass Rate: ${esc(stats.passRate)}%</p>
    <table><thead><tr><th>#</th><th>Adm No</th><th>Student</th>${assessments.map((a) => `<th>${esc(a.name)} (/${esc(a.maxScore)})</th>`).join('')}<th>Total</th><th>Grade</th></tr></thead>
    <tbody>${rowsHtml}</tbody></table></body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

export function printAttendanceRegisterSheet({
  assignment,
  teacher,
  students,
  register,
}: {
  assignment: ClassAssignment;
  teacher: TeacherProfile;
  students: Student[];
  register: DailyRegister;
}): void {
  const esc = (s: string | number) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rowsHtml = students
    .map((st, idx) => {
      const rec = register.entries[st.id];
      return `<tr>
        <td>${idx + 1}</td>
        <td>${esc(st.admissionNo)}</td>
        <td>${esc(`${st.firstName} ${st.lastName}`)}</td>
        <td>${esc((rec?.status ?? 'unmarked').toUpperCase())}</td>
        <td>${esc(rec?.reason ?? '—')}</td>
      </tr>`;
    })
    .join('');

  const w = window.open('', '_blank', 'width=900,height=720');
  if (!w) throw new Error('Pop-up blocked — allow pop-ups to print or save PDF.');
  w.document
    .write(`<!doctype html><html><head><title>${esc(assignment.className)} Attendance (${esc(register.date)})</title>
    <style>body{font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#0f172a}h1{margin:0;font-size:18px}p{margin:4px 0;font-size:12px;color:#475569}table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f8fafc}</style>
    </head><body>
    <h1>${esc(teacher.schoolName.toUpperCase())}</h1>
    <p>Daily Attendance Register · ${esc(assignment.className)} · Date: ${esc(register.date)}</p>
    <p>Recorded by: ${esc(teacher.name)}</p>
    <table><thead><tr><th>#</th><th>Adm No</th><th>Student</th><th>Status</th><th>Note / Reason</th></tr></thead>
    <tbody>${rowsHtml}</tbody></table></body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

export function generateRosterCsvContent(students: Student[], isClassTeacher: boolean): string {
  const esc = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = isClassTeacher
    ? ['Admission Number', 'Student Name', 'Gender', 'Verified Guardians']
    : ['Admission Number', 'Student Name', 'Gender'];
  const lines = [headers.map(esc).join(',')];
  students.forEach((st) => {
    const base = [st.admissionNo, `${st.firstName} ${st.lastName}`, st.gender ?? ''];
    if (isClassTeacher) {
      base.push(
        st.guardians
          .map((g) => `${g.name} (${g.relation}${g.phone ? `: ${g.phone}` : ''})`)
          .join('; '),
      );
    }
    lines.push(base.map(esc).join(','));
  });
  return lines.join('\n');
}

export function printClassRosterSheet({
  assignment,
  teacher,
  students,
  isClassTeacher,
}: {
  assignment: ClassAssignment;
  teacher: TeacherProfile;
  students: Student[];
  isClassTeacher: boolean;
}): void {
  const esc = (s: string | number | null | undefined) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const rowsHtml = students
    .map(
      (st, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${esc(st.admissionNo)}</td>
        <td>${esc(`${st.firstName} ${st.lastName}`)}</td>
        <td>${esc(st.gender ?? '—')}</td>
        ${
          isClassTeacher
            ? `<td>${esc(
                st.guardians.length > 0
                  ? st.guardians.map((g) => `${g.name} (${g.relation})`).join(', ')
                  : 'None verified',
              )}</td>`
            : ''
        }
      </tr>`,
    )
    .join('');

  const w = window.open('', '_blank', 'width=920,height=720');
  if (!w) throw new Error('Pop-up blocked — allow pop-ups to print or save PDF.');
  w.document.write(`<!doctype html><html><head><title>${esc(assignment.className)} Roster</title>
    <style>body{font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#0f172a}h1{margin:0;font-size:18px}p{margin:4px 0;font-size:12px;color:#475569}table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f8fafc}</style>
    </head><body>
    <h1>${esc(teacher.schoolName.toUpperCase())}</h1>
    <p>Class Roster · ${esc(assignment.className)} · ${esc(assignment.subjectName)} (${students.length} students)</p>
    <p>Prepared by: ${esc(teacher.name)}</p>
    <table><thead><tr><th>#</th><th>Adm No</th><th>Student</th><th>Gender</th>${isClassTeacher ? '<th>Verified Guardians</th>' : ''}</tr></thead>
    <tbody>${rowsHtml}</tbody></table></body></html>`);
  w.document.close();
  w.focus();
  w.print();
}
