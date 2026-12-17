/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { todayLabel } from '../data/schoolData';
import type { SchoolClass, StudentRecord } from '../data/schoolData';

interface StudentImportWizardProps {
  classes: SchoolClass[];
  existingStudents: StudentRecord[];
  onCommitImport: (newStudents: StudentRecord[]) => void;
  onUndoImport: (importedIds: string[]) => void;
  onToast: (msg: string) => void;
}

type WizardStep = 1 | 2 | 3 | 4;

type TargetFieldKey =
  | 'firstName'
  | 'lastName'
  | 'dob'
  | 'gender'
  | 'className'
  | 'guardianName'
  | 'guardianPhone'
  | 'previousSchool';

interface TargetFieldSpec {
  key: TargetFieldKey;
  label: string;
  required: boolean;
}

const TARGET_FIELDS: TargetFieldSpec[] = [
  { key: 'firstName', label: 'First Name', required: true },
  { key: 'lastName', label: 'Last Name', required: true },
  { key: 'dob', label: 'Date of Birth (YYYY-MM-DD)', required: true },
  { key: 'gender', label: 'Gender (Female/Male)', required: true },
  { key: 'className', label: 'Class Name', required: false },
  { key: 'guardianName', label: 'Guardian Name', required: false },
  { key: 'guardianPhone', label: 'Guardian Phone', required: true },
  { key: 'previousSchool', label: 'Previous School', required: false },
];

interface EditableImportRow {
  rowNum: number;
  firstName: string;
  lastName: string;
  dob: string;
  gender: string;
  className: string;
  guardianName: string;
  guardianPhone: string;
  previousSchool: string;
}

interface ValidatedImportRow extends EditableImportRow {
  errors: string[];
  warnings: string[];
}

const SAMPLE_HEADERS = [
  'Student_First',
  'Student_Last',
  'Birth_Date',
  'Sex',
  'Target_Class',
  'Parent_Name',
  'Parent_Mobile',
  'Prior_School',
];

const SAMPLE_RAW_ROWS: Record<string, string>[] = [
  {
    Student_First: 'Kofi',
    Student_Last: 'Danso',
    Birth_Date: '2013-04-11',
    Sex: 'Male',
    Target_Class: 'Grade 7A',
    Parent_Name: 'Ama Danso',
    Parent_Mobile: '+233 24 712 9080',
    Prior_School: 'Sunrise Prep',
  },
  {
    Student_First: 'Sena',
    Student_Last: 'Torgbor',
    Birth_Date: '2012-09-20',
    Sex: 'Female',
    Target_Class: 'Grade 8B',
    Parent_Name: 'Peter Torgbor',
    Parent_Mobile: '',
    Prior_School: 'Beacon Primary',
  },
  {
    Student_First: 'Tariq',
    Student_Last: 'Iddrisu',
    Birth_Date: '2013-01-08',
    Sex: 'Male',
    Target_Class: 'Grade 7C',
    Parent_Name: 'Halima Iddrisu',
    Parent_Mobile: '+233 20 551 3344',
    Prior_School: 'Northern Star',
  },
  {
    Student_First: 'Amara',
    Student_Last: 'Kofi',
    Birth_Date: '2013-05-14',
    Sex: 'Female',
    Target_Class: 'Grade 7A',
    Parent_Name: 'Daniel Kofi',
    Parent_Mobile: '+233 24 510 8821',
    Prior_School: 'Sunrise Preparatory',
  },
  {
    Student_First: 'Mina',
    Student_Last: '',
    Birth_Date: '14-05-2013',
    Sex: 'Female',
    Target_Class: 'Grade 7B',
    Parent_Name: 'Grace Boateng',
    Parent_Mobile: '02411',
    Prior_School: 'Ridge Basic',
  },
  {
    Student_First: 'Jonas',
    Student_Last: 'Ofori',
    Birth_Date: '2012-07-29',
    Sex: 'Male',
    Target_Class: 'Grade 8A',
    Parent_Name: 'Samuel Ofori',
    Parent_Mobile: '+233 54 902 1188',
    Prior_School: 'Hilltop Academy',
  },
];

function parseCsvText(csv: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };

  const splitRow = (line: string) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitRow(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const vals = splitRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

function autoMapHeaders(headers: string[]): Record<TargetFieldKey, string> {
  const findMatch = (patterns: string[]) =>
    headers.find((h) => patterns.some((p) => h.toLowerCase().includes(p))) ?? '';

  return {
    firstName: findMatch(['first', 'given']),
    lastName: findMatch(['last', 'surname', 'family']),
    dob: findMatch(['dob', 'birth']),
    gender: findMatch(['gender', 'sex']),
    className: findMatch(['class', 'grade']),
    guardianName: findMatch(['guardian_name', 'parent_name', 'guardian', 'parent']),
    guardianPhone: findMatch(['phone', 'mobile', 'tel']),
    previousSchool: findMatch(['prev', 'prior', 'school']),
  };
}

export function StudentImportWizard({
  classes,
  existingStudents,
  onCommitImport,
  onUndoImport,
  onToast,
}: StudentImportWizardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<WizardStep>(1);
  const [fileName, setFileName] = useState<string>('');
  const [sourceHeaders, setSourceHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [columnMap, setColumnMap] = useState<Record<TargetFieldKey, string>>({
    firstName: '',
    lastName: '',
    dob: '',
    gender: '',
    className: '',
    guardianName: '',
    guardianPhone: '',
    previousSchool: '',
  });
  const [editableRows, setEditableRows] = useState<EditableImportRow[]>([]);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'errors' | 'warnings' | 'valid'>('all');
  const [skipInvalidOnCommit, setSkipInvalidOnCommit] = useState(true);
  const [committedBatch, setCommittedBatch] = useState<{ ids: string[]; count: number } | null>(null);

  const loadWorkbookData = (name: string, headers: string[], rows: Record<string, string>[]) => {
    setFileName(name);
    setSourceHeaders(headers);
    setRawRows(rows);
    setColumnMap(autoMapHeaders(headers));
    setCommittedBatch(null);
    setStep(2);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        onToast('Could not parse rows. Try downloading the CSV template or loading the sample sheet.');
        return;
      }
      loadWorkbookData(file.name, parsed.headers, parsed.rows);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadTemplate = () => {
    const csv = [
      SAMPLE_HEADERS.join(','),
      'Kofi,Danso,2013-04-11,Male,Grade 7A,Ama Danso,+233 24 712 9080,Sunrise Prep',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'EduTrack_Student_Import_Template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('Downloaded EduTrack_Student_Import_Template.csv');
  };

  const requiredMappingsComplete = TARGET_FIELDS.filter((f) => f.required).every(
    (f) => Boolean(columnMap[f.key])
  );

  const proceedToPreview = () => {
    if (!requiredMappingsComplete) {
      onToast('Map all required (*) columns before previewing rows.');
      return;
    }
    const mapped: EditableImportRow[] = rawRows.map((raw, idx) => ({
      rowNum: idx + 2,
      firstName: raw[columnMap.firstName] ?? '',
      lastName: raw[columnMap.lastName] ?? '',
      dob: raw[columnMap.dob] ?? '',
      gender: raw[columnMap.gender] ?? '',
      className: columnMap.className ? raw[columnMap.className] ?? '' : '',
      guardianName: columnMap.guardianName ? raw[columnMap.guardianName] ?? '' : '',
      guardianPhone: raw[columnMap.guardianPhone] ?? '',
      previousSchool: columnMap.previousSchool ? raw[columnMap.previousSchool] ?? '' : '',
    }));
    setEditableRows(mapped);
    setStep(3);
  };

  const validatedRows: ValidatedImportRow[] = useMemo(() => {
    const knownClassNames = classes.map((c) => c.name.toLowerCase());
    return editableRows.map((row) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      if (!row.firstName.trim()) errors.push('Missing first name');
      if (!row.lastName.trim()) errors.push('Missing last name');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.dob.trim())) {
        errors.push('DOB must be YYYY-MM-DD');
      }
      const normGender = row.gender.trim().toLowerCase();
      if (normGender !== 'female' && normGender !== 'male') {
        errors.push('Gender must be Female or Male');
      }
      const phoneDigits = row.guardianPhone.replace(/\D/g, '');
      if (phoneDigits.length < 8) {
        errors.push('Guardian phone missing or too short');
      }

      const duplicate = existingStudents.find(
        (s) =>
          s.firstName.toLowerCase() === row.firstName.trim().toLowerCase() &&
          s.lastName.toLowerCase() === row.lastName.trim().toLowerCase() &&
          s.dob === row.dob.trim()
      );
      if (duplicate) {
        errors.push(`Duplicate of ${duplicate.admissionNo}`);
      }

      if (!row.className.trim() || !knownClassNames.includes(row.className.trim().toLowerCase())) {
        warnings.push('Class not matched (will import as Unassigned)');
      }
      if (!row.guardianName.trim()) {
        warnings.push('Guardian name blank (will store phone only)');
      }

      return { ...row, errors, warnings };
    });
  }, [editableRows, classes, existingStudents]);

  const errorRows = validatedRows.filter((r) => r.errors.length > 0);
  const warningRows = validatedRows.filter((r) => r.errors.length === 0 && r.warnings.length > 0);
  const cleanValidRows = validatedRows.filter((r) => r.errors.length === 0);

  const visiblePreviewRows = validatedRows.filter((r) => {
    if (previewFilter === 'errors') return r.errors.length > 0;
    if (previewFilter === 'warnings') return r.warnings.length > 0;
    if (previewFilter === 'valid') return r.errors.length === 0;
    return true;
  });

  const updateEditableCell = (
    rowNum: number,
    field: keyof EditableImportRow,
    value: string
  ) => {
    setEditableRows((prev) =>
      prev.map((r) => (r.rowNum === rowNum ? { ...r, [field]: value } : r))
    );
  };

  const removeRow = (rowNum: number) => {
    setEditableRows((prev) => prev.filter((r) => r.rowNum !== rowNum));
  };

  const handleDownloadErrorReport = () => {
    const rowsToExport = validatedRows.filter((r) => r.errors.length > 0 || r.warnings.length > 0);
    if (rowsToExport.length === 0) {
      onToast('No row errors or warnings to export.');
      return;
    }
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = [
      'Row,FirstName,LastName,DOB,Gender,Class,GuardianPhone,Errors,Warnings',
      ...rowsToExport.map(
        (r) =>
          `${r.rowNum},${esc(r.firstName)},${esc(r.lastName)},${esc(r.dob)},${esc(r.gender)},${esc(r.className)},${esc(r.guardianPhone)},${esc(r.errors.join('; '))},${esc(r.warnings.join('; '))}`
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scholaris-import-error-report.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Downloaded error report (${rowsToExport.length} flagged rows)`);
  };

  const handleFinalCommit = () => {
    if (cleanValidRows.length === 0) {
      onToast('No valid rows ready to commit.');
      return;
    }
    const created: StudentRecord[] = cleanValidRows.map((r, idx) => {
      const cls = classes.find(
        (c) => c.name.toLowerCase() === r.className.trim().toLowerCase()
      );
      const admSeq = 240 + existingStudents.length + idx;
      return {
        id: `st-imp-${Date.now()}-${idx}`,
        admissionNo: `SCH-2026-0${admSeq}`,
        firstName: r.firstName.trim(),
        lastName: r.lastName.trim(),
        gender: r.gender.trim().toLowerCase() === 'female' ? 'Female' : 'Male',
        dob: r.dob.trim(),
        classId: cls?.id ?? '',
        className: cls?.name ?? 'Unassigned',
        stream: cls?.stream ?? '-',
        status: 'Active',
        admissionDate: todayLabel(),
        address: 'Imported via Excel Wizard',
        previousSchool: r.previousSchool.trim() || 'Direct Entry',
        newIntake: true,
        feeCleared: false,
        feeBilled: 2400,
        feePaid: 0,
        attendanceRate: 100,
        presentDays: 0,
        lateDays: 0,
        absentDays: 0,
        termAverage: 0,
        classPosition: 'New',
        guardians: [
          {
            guardianId: `g-imp-${Date.now()}-${idx}`,
            name: r.guardianName.trim() || 'Guardian (Pending Name)',
            relationship: 'Guardian',
            phone: r.guardianPhone.trim(),
            verified: false,
            mayCollect: true,
            receivesAlerts: true,
            primaryContact: true,
          },
        ],
        documents: [],
        notes: [],
        history: [
          {
            id: `h-imp-${Date.now()}-${idx}`,
            date: todayLabel(),
            actor: 'Headteacher',
            action: 'Excel Import',
            detail: `Imported from ${fileName} (Row #${r.rowNum})`,
          },
        ],
      };
    });

    onCommitImport(created);
    setCommittedBatch({ ids: created.map((c) => c.id), count: created.length });
  };

  const stepsMeta = [
    { num: 1, title: 'Upload Workbook' },
    { num: 2, title: 'Map Columns' },
    { num: 3, title: 'Validate & Fix Errors' },
    { num: 4, title: 'Confirm & Commit' },
  ] as const;

  return (
    <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 shadow-[0_1px_3px_rgba(15,23,42,0.02)]">
      {/* Header & Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#F3F4F6]">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-[12px] bg-[#F1EFFD] text-[#5B3DF5] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-[16px] font-semibold text-[#111827]">
              Excel / CSV Student Import Wizard
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              {fileName ? `Active sheet: ${fileName}` : 'Upload a CSV/Excel workbook or load the sample sheet to begin.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {stepsMeta.map((s) => {
            const isCurrent = step === s.num;
            const isDone = step > s.num || Boolean(committedBatch);
            return (
              <div
                key={s.num}
                className={`px-3 py-1.5 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1.5 ${
                  isCurrent
                    ? 'bg-[#0D0C22] text-white'
                    : isDone
                    ? 'bg-[#ECFDF5] text-[#059669]'
                    : 'bg-[#F4F5F8] text-[#6B7280]'
                }`}
              >
                <span className="tabular-nums font-semibold">
                  {isDone && !isCurrent ? <Check className="w-3 h-3" /> : `${s.num}.`}
                </span>
                <span>{s.title}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* STEP 1: UPLOAD WORKBOOK */}
      {step === 1 && (
        <div className="mt-5 space-y-4">
          <div className="rounded-[18px] border-2 border-dashed border-[#D7DAE4] bg-[#FAFBFD] p-8 text-center">
            <Upload className="w-8 h-8 text-[#6C47FF] mx-auto" />
            <h3 className="mt-3 text-[15px] font-semibold text-[#111827]">
              Drop your student CSV workbook here or browse
            </h3>
            <p className="mt-1 text-[12.5px] text-[#6B7280]">
              Supports UTF-8 CSV exports from Excel or Google Sheets with custom column headers.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-4 py-2 rounded-full bg-white border border-[#E2E4EC] hover:bg-[#F4F5F8] text-[12.5px] font-medium text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download CSV Template
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose CSV File
              </button>

              <button
                type="button"
                onClick={() =>
                  loadWorkbookData(
                    'Term1_New_Intake_Batch.csv (Sample)',
                    SAMPLE_HEADERS,
                    SAMPLE_RAW_ROWS
                  )
                }
                className="px-4 py-2 rounded-full bg-[#F1EFFD] hover:bg-[#E5E0FC] text-[#5B3DF5] text-[12.5px] font-medium cursor-pointer"
              >
                Load Sample Workbook (6 Rows)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: COLUMN MAPPING */}
      {step === 2 && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14.5px] font-semibold text-[#111827]">
                Map Spreadsheet Columns to EduTrack Fields
              </h3>
              <p className="text-[12px] text-[#6B7280]">
                Detected {sourceHeaders.length} columns and {rawRows.length} student rows. Fields marked * are required.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-[12px] font-medium text-[#6B7280] hover:text-[#111827] inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Change File
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {TARGET_FIELDS.map((field) => {
              const selectedSource = columnMap[field.key];
              const sampleVal = selectedSource ? rawRows[0]?.[selectedSource] ?? '' : '';
              return (
                <div
                  key={field.key}
                  className="p-3.5 rounded-[14px] bg-[#F4F5F8] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-[12.5px] font-semibold text-[#111827]">
                      {field.label}
                      {field.required && <span className="text-[#E11D48] ml-0.5">*</span>}
                    </p>
                    <p className="text-[11px] text-[#6B7280] truncate max-w-[200px]">
                      Sample: {sampleVal || '—'}
                    </p>
                  </div>

                  <select
                    value={selectedSource}
                    onChange={(e) =>
                      setColumnMap((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className={`px-3 py-1.5 rounded-[10px] bg-white border text-[12.5px] min-w-[170px] ${
                      field.required && !selectedSource
                        ? 'border-[#E11D48]'
                        : 'border-[#E2E4EC]'
                    }`}
                  >
                    <option value="">-- Not Mapped --</option>
                    {sourceHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 rounded-full bg-[#F4F5F8] text-[12.5px] font-medium text-[#374151] cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              onClick={proceedToPreview}
              className="px-5 py-2 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              Validate & Preview Rows
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: ROW-LEVEL ERROR CHECKING & INLINE FIXES */}
      {step === 3 && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${validatedRows.length})` },
                  { id: 'errors', label: `Errors (${errorRows.length})` },
                  { id: 'warnings', label: `Warnings (${warningRows.length})` },
                  { id: 'valid', label: `Ready (${cleanValidRows.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPreviewFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-medium cursor-pointer ${
                    previewFilter === f.id
                      ? 'bg-[#0D0C22] text-white'
                      : 'bg-[#F4F5F8] text-[#4B5563] hover:bg-[#EAECEF]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDownloadErrorReport}
              className="px-3.5 py-1.5 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#E11D48] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Error Report ({errorRows.length + warningRows.length})
            </button>
          </div>

          <p className="text-[12px] text-[#6B7280]">
            Edit any highlighted cell directly below to fix row errors in real time, or remove invalid rows.
          </p>

          <div className="overflow-x-auto border border-[#ECEEF2] rounded-[16px]">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#F4F5F8] text-[#4B5563] font-medium">
                  <th className="py-2.5 px-3">Row</th>
                  <th className="py-2.5 px-3">First Name</th>
                  <th className="py-2.5 px-3">Last Name</th>
                  <th className="py-2.5 px-3">DOB</th>
                  <th className="py-2.5 px-3">Gender</th>
                  <th className="py-2.5 px-3">Class</th>
                  <th className="py-2.5 px-3">Guardian Phone</th>
                  <th className="py-2.5 px-3">Validation Status</th>
                  <th className="py-2.5 px-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {visiblePreviewRows.map((r) => {
                  const hasErr = r.errors.length > 0;
                  const hasWarn = !hasErr && r.warnings.length > 0;
                  return (
                    <tr
                      key={r.rowNum}
                      className={
                        hasErr ? 'bg-[#FFF1F2]/50' : hasWarn ? 'bg-[#FEFCE8]/70' : 'bg-white'
                      }
                    >
                      <td className="py-2.5 px-3 font-medium text-[#6B7280] tabular-nums">
                        #{r.rowNum}
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={r.firstName}
                          onChange={(e) =>
                            updateEditableCell(r.rowNum, 'firstName', e.target.value)
                          }
                          className="w-24 px-2 py-1 rounded-[8px] border border-[#E2E4EC] bg-white text-[12px]"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={r.lastName}
                          onChange={(e) =>
                            updateEditableCell(r.rowNum, 'lastName', e.target.value)
                          }
                          className={`w-24 px-2 py-1 rounded-[8px] border bg-white text-[12px] ${
                            !r.lastName.trim() ? 'border-[#E11D48]' : 'border-[#E2E4EC]'
                          }`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={r.dob}
                          onChange={(e) => updateEditableCell(r.rowNum, 'dob', e.target.value)}
                          placeholder="YYYY-MM-DD"
                          className={`w-28 px-2 py-1 rounded-[8px] border bg-white text-[12px] tabular-nums ${
                            !/^\d{4}-\d{2}-\d{2}$/.test(r.dob.trim())
                              ? 'border-[#E11D48]'
                              : 'border-[#E2E4EC]'
                          }`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          value={r.gender}
                          onChange={(e) => updateEditableCell(r.rowNum, 'gender', e.target.value)}
                          className={`px-2 py-1 rounded-[8px] border bg-white text-[12px] ${
                            r.gender.trim().toLowerCase() !== 'female' &&
                            r.gender.trim().toLowerCase() !== 'male'
                              ? 'border-[#E11D48]'
                              : 'border-[#E2E4EC]'
                          }`}
                        >
                          {r.gender !== 'Female' && r.gender !== 'Male' && (
                            <option value={r.gender}>{r.gender || '-- Select --'}</option>
                          )}
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={r.className}
                          onChange={(e) =>
                            updateEditableCell(r.rowNum, 'className', e.target.value)
                          }
                          className="w-24 px-2 py-1 rounded-[8px] border border-[#E2E4EC] bg-white text-[12px]"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={r.guardianPhone}
                          onChange={(e) =>
                            updateEditableCell(r.rowNum, 'guardianPhone', e.target.value)
                          }
                          placeholder="+233..."
                          className={`w-36 px-2 py-1 rounded-[8px] border bg-white text-[12px] tabular-nums ${
                            r.guardianPhone.replace(/\D/g, '').length < 8
                              ? 'border-[#E11D48]'
                              : 'border-[#E2E4EC]'
                          }`}
                        />
                      </td>
                      <td className="py-2 px-3 min-w-[200px]">
                        {hasErr ? (
                          <span className="text-[11.5px] font-medium text-[#E11D48] inline-flex items-start gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{r.errors.join(' · ')}</span>
                          </span>
                        ) : hasWarn ? (
                          <span className="text-[11.5px] font-medium text-[#B45309] inline-flex items-start gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{r.warnings.join(' · ')}</span>
                          </span>
                        ) : (
                          <span className="text-[11.5px] font-medium text-[#059669] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Ready
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeRow(r.rowNum)}
                          title="Skip / remove row"
                          className="p-1.5 rounded-full hover:bg-[#FEE2E2] text-[#6B7280] hover:text-[#E11D48] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 rounded-full bg-[#F4F5F8] text-[12.5px] font-medium text-[#374151] cursor-pointer"
            >
              Back to Mapping
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="px-5 py-2 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              Continue to Commit ({cleanValidRows.length} Valid)
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: COMMIT CONFIRMATION & UNDO */}
      {step === 4 && (
        <div className="mt-5 space-y-4">
          {!committedBatch ? (
            <div className="p-5 rounded-[18px] bg-[#F4F5F8] border border-[#E8EAF0] space-y-4">
              <h3 className="text-[16px] font-semibold text-[#111827]">
                Confirm Student Import Batch
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-[14px] p-4 border border-[#E8EAF0]">
                  <p className="text-[11.5px] text-[#6B7280]">Valid Students to Enroll</p>
                  <p className="mt-1 text-[26px] font-semibold text-[#059669] tabular-nums">
                    {cleanValidRows.length}
                  </p>
                </div>
                <div className="bg-white rounded-[14px] p-4 border border-[#E8EAF0]">
                  <p className="text-[11.5px] text-[#6B7280]">Rows with Warnings</p>
                  <p className="mt-1 text-[26px] font-semibold text-[#D97706] tabular-nums">
                    {warningRows.length}
                  </p>
                </div>
                <div className="bg-white rounded-[14px] p-4 border border-[#E8EAF0]">
                  <p className="text-[11.5px] text-[#6B7280]">Rows with Errors (Excluded)</p>
                  <p className="mt-1 text-[26px] font-semibold text-[#E11D48] tabular-nums">
                    {errorRows.length}
                  </p>
                </div>
              </div>

              {errorRows.length > 0 && (
                <label className="flex items-center gap-2 text-[12.5px] text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipInvalidOnCommit}
                    onChange={(e) => setSkipInvalidOnCommit(e.target.checked)}
                  />
                  <span>
                    Proceed by importing {cleanValidRows.length} valid row(s) and excluding{' '}
                    {errorRows.length} row(s) with errors (error report remains downloadable).
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="px-4 py-2 rounded-full bg-white border border-[#E2E4EC] text-[12.5px] font-medium text-[#374151] cursor-pointer"
                  >
                    Back to Fix Rows
                  </button>
                  {errorRows.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadErrorReport}
                      className="px-4 py-2 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Error Report
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={cleanValidRows.length === 0 || (errorRows.length > 0 && !skipInvalidOnCommit)}
                  onClick={handleFinalCommit}
                  className={`px-5 py-2.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 ${
                    cleanValidRows.length > 0 && (errorRows.length === 0 || skipInvalidOnCommit)
                      ? 'bg-[#0D0C22] hover:bg-[#1E1C3A] text-white cursor-pointer'
                      : 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  Commit {cleanValidRows.length} Students
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-[18px] bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-[16px] font-semibold text-[#065F46] flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#059669]" />
                  Successfully Imported {committedBatch.count} Student(s)
                </h3>
                <p className="text-[12.5px] text-[#047857] mt-1">
                  Admission numbers assigned automatically and recorded in the Audit Log. Undo window is open below.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onUndoImport(committedBatch.ids);
                    setCommittedBatch(null);
                    setStep(3);
                  }}
                  className="px-4 py-2 rounded-full bg-white text-[#E11D48] text-[12.5px] font-medium inline-flex items-center gap-1.5 border border-[#FECDD3] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Undo This Import
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCommittedBatch(null);
                    setStep(1);
                    setFileName('');
                    setRawRows([]);
                  }}
                  className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium cursor-pointer"
                >
                  Start Another Import
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
