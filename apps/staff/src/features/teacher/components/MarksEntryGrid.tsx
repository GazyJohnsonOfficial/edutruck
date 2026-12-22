import React, { useState } from 'react';
import {
  Save,
  Send,
  Download,
  Upload,
  AlertTriangle,
  RotateCcw,
  RotateCw,
  FileSpreadsheet,
  X,
  Lock,
} from 'lucide-react';
import type {
  AssessmentDef,
  ClassAssignment,
  GradingBand,
  MarkCode,
  MarksSet,
  Student,
  StudentMarkEntry,
} from '../types/teacher';
import {
  calculateClassStats,
  calculateStudentScore,
  parsePastedMarks,
  validateForSubmission,
  validateScore,
} from '../utils/marksCalculations';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

interface MarksEntryGridProps {
  assignment: ClassAssignment | null;
  students: Student[];
  assessments: AssessmentDef[];
  gradingBands: GradingBand[];
  marks: StudentMarkEntry[];
  marksSet: MarksSet | null;
  canEdit: boolean;
  saving?: boolean;
  submitting?: boolean;
  lastSavedTime: string | null;
  onUpdateMark: (studentId: string, assessmentId: string, value: MarkCode) => void;
  onBulkUpdateAssessment: (
    assessmentId: string,
    rows: Array<{ studentId: string; value: MarkCode }>,
  ) => void;
  onSaveDraft: () => Promise<void> | void;
  onUpdateSubjectRemark: (studentId: string, remark: string) => void;
  onSaveSubjectRemark: (studentId: string, remark: string) => Promise<void> | void;
  onSubmitSet: () => Promise<void> | void;
  onSelectStudent: (student: Student) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

export const MarksEntryGrid: React.FC<MarksEntryGridProps> = ({
  assignment,
  students,
  assessments,
  gradingBands,
  marks,
  marksSet,
  canEdit,
  saving = false,
  submitting = false,
  lastSavedTime,
  onUpdateMark,
  onBulkUpdateAssessment,
  onSaveDraft,
  onUpdateSubjectRemark,
  onSaveSubjectRemark,
  onSubmitSet,
  onSelectStudent,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
}) => {
  const [filterBlanksOnly, setFilterBlanksOnly] = useState(false);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [validationError, setValidationError] = useState<{
    studentId: string;
    col: string;
    message: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pastedInput, setPastedInput] = useState('');
  const [importSelectedAssessment, setImportSelectedAssessment] = useState<string>(
    assessments[0]?.id ?? '',
  );
  const [importPreview, setImportPreview] = useState<{
    validRows: { admissionNo: string; score: number | 'AB' | 'EX' }[];
    errors: string[];
  } | null>(null);

  if (!assignment) {
    return (
      <div className="bg-white rounded-[24px] p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <EmptyStateCard
          icon={<FileSpreadsheet className="w-5 h-5" />}
          title="No assigned class selected"
          description="Select an assigned class and subject or wait for Administration to assign subjects to your profile."
        />
      </div>
    );
  }

  if (assessments.length === 0) {
    return (
      <div className="bg-white rounded-[24px] p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <EmptyStateCard
          icon={<FileSpreadsheet className="w-5 h-5" />}
          title={`No assessments configured for ${assignment.className} · ${assignment.subjectName}`}
          description="Ask your School Administrator to set up assessment types, weights, and due dates for the current term."
        />
      </div>
    );
  }

  const isLocked = !canEdit;
  const stats = calculateClassStats(students, marks, assessments, gradingBands);
  const submissionValidation = validateForSubmission(students, marks, assessments);

  const displayedStudents = students.filter((student) => {
    if (!filterBlanksOnly) return true;
    const entry = marks.find((m) => m.studentId === student.id) ?? {
      studentId: student.id,
      scores: {},
    };
    return calculateStudentScore(entry, assessments, gradingBands).hasBlank;
  });

  const handleScoreInput = (
    studentId: string,
    assessmentId: string,
    rawVal: string,
    maxScore: number,
  ) => {
    if (isLocked) return;
    const trimmed = rawVal.trim().toUpperCase();
    if (trimmed === '') {
      onUpdateMark(studentId, assessmentId, undefined);
      setValidationError(null);
      return;
    }
    if (trimmed === 'AB' || trimmed === 'EX') {
      onUpdateMark(studentId, assessmentId, trimmed);
      setValidationError(null);
      return;
    }
    const err = validateScore(trimmed, maxScore);
    if (err) {
      setValidationError({ studentId, col: assessmentId, message: err });
      return;
    }
    onUpdateMark(studentId, assessmentId, Number(trimmed));
    setValidationError(null);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colId: string,
  ) => {
    const colOrder = assessments.map((a) => a.id);
    const colIdx = colOrder.indexOf(colId);

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = document.querySelector<HTMLInputElement>(
        `input[data-row="${rowIndex + 1}"][data-col="${colId}"]`,
      );
      next?.focus();
      next?.select();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = document.querySelector<HTMLInputElement>(
        `input[data-row="${rowIndex - 1}"][data-col="${colId}"]`,
      );
      prev?.focus();
      prev?.select();
    } else if (e.key === 'ArrowRight' && colIdx < colOrder.length - 1) {
      const target = e.currentTarget;
      if (target.selectionStart === target.value.length) {
        e.preventDefault();
        const right = document.querySelector<HTMLInputElement>(
          `input[data-row="${rowIndex}"][data-col="${colOrder[colIdx + 1]}"]`,
        );
        right?.focus();
        right?.select();
      }
    } else if (e.key === 'ArrowLeft' && colIdx > 0) {
      const target = e.currentTarget;
      if (target.selectionStart === 0) {
        e.preventDefault();
        const left = document.querySelector<HTMLInputElement>(
          `input[data-row="${rowIndex}"][data-col="${colOrder[colIdx - 1]}"]`,
        );
        left?.focus();
        left?.select();
      }
    }
  };

  const targetAssessment =
    assessments.find((a) => a.id === importSelectedAssessment) ?? assessments[0]!;

  const handleDownloadTemplate = () => {
    const header = `AdmissionNo,StudentName,${targetAssessment.name} (Max ${targetAssessment.maxScore})\n`;
    const body = students
      .map((s) => `"${s.admissionNo}","${s.firstName} ${s.lastName}",`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${assignment.className.replace(/\s+/g, '_')}_${assignment.subjectCode}_Template.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setImportError(
        'Please select a .csv or .txt spreadsheet file (or paste directly from Excel).',
      );
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setPastedInput(content);
      setImportPreview(null);
    };
    reader.onerror = () => {
      setImportError('Unable to read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePreviewPaste = () => {
    setImportError(null);
    if (!pastedInput.trim()) {
      setImportError('Paste Excel/CSV rows or upload a CSV file first.');
      return;
    }
    const parsed = parsePastedMarks(pastedInput, targetAssessment.maxScore);
    const matchedRows: { admissionNo: string; score: number | 'AB' | 'EX' }[] = [];
    const errors = [...parsed.errors];
    parsed.validRows.forEach((r) => {
      const st = students.find((s) => s.admissionNo.toLowerCase() === r.admissionNo.toLowerCase());
      if (!st) {
        errors.push(`Unknown admission number in this class: ${r.admissionNo}`);
      } else {
        matchedRows.push(r);
      }
    });
    setImportPreview({ validRows: matchedRows, errors });
  };

  const handleConfirmImport = () => {
    if (!importPreview || importPreview.validRows.length === 0) return;
    const mapped = importPreview.validRows
      .map((r) => {
        const st = students.find(
          (s) => s.admissionNo.toLowerCase() === r.admissionNo.toLowerCase(),
        );
        return st ? { studentId: st.id, value: r.score as MarkCode } : null;
      })
      .filter((x): x is { studentId: string; value: MarkCode } => x !== null);
    onBulkUpdateAssessment(targetAssessment.id, mapped);
    setIsImportModalOpen(false);
    setPastedInput('');
    setImportPreview(null);
  };

  return (
    <div className="space-y-4">
      {marksSet?.status === 'returned' && marksSet.reviewComment && (
        <InlineAlertBanner
          tone="warning"
          title="Mark sheet returned for revision"
          message={marksSet.reviewComment}
        />
      )}

      {isLocked && (
        <InlineAlertBanner
          tone="info"
          title={`Mark sheet locked (${marksSet?.status ?? 'read-only'})`}
          message="Cells cannot be edited directly while submitted or approved. Use Correction Requests for post-approval edits."
        />
      )}

      {/* Header Action Bar */}
      <div className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[17px] font-semibold text-neutral-950">
              {assignment.className} · {assignment.subjectName}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[#f5f6f7] text-[11px] font-semibold text-neutral-800 capitalize">
              {marksSet?.status ?? 'draft'}
            </span>
          </div>
          <p className="text-[12px] text-neutral-500 mt-1 tabular-nums">
            Class Mean: <strong>{stats.classAverageDisplay}%</strong> · Complete:{' '}
            <strong>
              {stats.enteredCount}/{students.length}
            </strong>{' '}
            · Blanks: <strong>{stats.blankCount}</strong> · AB: <strong>{stats.absentCount}</strong>{' '}
            · EX: <strong>{stats.exemptCount}</strong>
            {lastSavedTime ? ` · Saved ${lastSavedTime}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterBlanksOnly((p) => !p)}
            className={`px-3.5 py-2 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
              filterBlanksOnly
                ? 'bg-amber-100 text-amber-900 font-semibold'
                : 'bg-[#f5f6f7] text-neutral-800 hover:bg-neutral-200/70'
            }`}
          >
            {filterBlanksOnly ? 'Showing Blanks Only' : `Blanks Only (${stats.blankCount})`}
          </button>

          {!isLocked && (
            <>
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                title="Undo"
                className="p-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                title="Redo"
                className="p-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 disabled:opacity-40 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="px-3.5 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Paste / Import</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void onSaveDraft()}
                className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 disabled:opacity-50 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving…' : 'Save Draft'}</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsSubmitModalOpen(true)}
                className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-50 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Marks</span>
              </button>
            </>
          )}
          {isLocked && (
            <span className="px-3.5 py-2 rounded-full bg-neutral-100 text-neutral-600 text-[12px] font-medium inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>Locked</span>
            </span>
          )}
        </div>
      </div>

      {validationError && (
        <InlineAlertBanner
          tone="error"
          title="Invalid Score Entry"
          message={validationError.message}
        />
      )}

      {/* Marks Spreadsheet Table */}
      {displayedStudents.length === 0 ? (
        <div className="bg-white rounded-[24px] p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <EmptyStateCard
            icon={<FileSpreadsheet className="w-5 h-5" />}
            title={
              students.length === 0
                ? 'No students enrolled in this class yet'
                : 'No blank marks remaining'
            }
            description={
              students.length === 0
                ? 'Enrolled students will appear as rows in this grid automatically.'
                : 'Every student in this class has an entered score, AB, or EX status.'
            }
          />
        </div>
      ) : (
        <div className="bg-white rounded-[24px] shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-neutral-100 text-[12px] text-neutral-500 font-medium bg-neutral-50/70">
                <th className="py-3 px-4 sticky left-0 bg-neutral-50 z-10">Adm #</th>
                <th className="py-3 px-3">Student</th>
                {assessments.map((a) => (
                  <th key={a.id} className="py-3 px-3 text-center whitespace-nowrap">
                    <div>{a.name}</div>
                    <div className="text-[10.5px] text-neutral-400 font-normal">
                      /{a.maxScore} · {a.weightPct}% wt
                    </div>
                  </th>
                ))}
                <th className="py-3 px-3 text-right whitespace-nowrap">Total (2 dp)</th>
                <th className="py-3 px-3 text-center">Grade</th>
                <th className="py-3 px-4">Subject Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {displayedStudents.map((st, rowIdx) => {
                const entry = marks.find((m) => m.studentId === st.id) ?? {
                  studentId: st.id,
                  scores: {},
                };
                const calc = calculateStudentScore(entry, assessments, gradingBands);
                return (
                  <tr key={st.id} className="hover:bg-neutral-50/60">
                    <td className="py-2.5 px-4 font-mono text-[12px] text-neutral-500 sticky left-0 bg-white">
                      {st.admissionNo}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectStudent(st)}
                        className="font-semibold text-neutral-950 hover:underline cursor-pointer text-left"
                      >
                        {st.firstName} {st.lastName}
                      </button>
                      {calc.isOutlier && (
                        <span
                          title="Differs by >=22 pts from prior term"
                          className="ml-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          Outlier
                        </span>
                      )}
                    </td>

                    {assessments.map((a) => {
                      const val = entry.scores[a.id];
                      const hasErr =
                        validationError?.studentId === st.id && validationError?.col === a.id;
                      return (
                        <td key={a.id} className="py-2 px-2 text-center">
                          <input
                            type="text"
                            data-row={rowIdx}
                            data-col={a.id}
                            disabled={isLocked}
                            value={val === undefined ? '' : String(val)}
                            placeholder="—"
                            onChange={(e) =>
                              handleScoreInput(st.id, a.id, e.target.value, a.maxScore)
                            }
                            onKeyDown={(e) => handleKeyDown(e, rowIdx, a.id)}
                            className={`w-20 h-9 rounded-xl border text-center font-mono text-[13px] outline-hidden transition-colors ${
                              hasErr
                                ? 'border-rose-500 bg-rose-50 text-rose-900'
                                : val === 'AB'
                                  ? 'border-amber-300 bg-amber-50 text-amber-900 font-semibold'
                                  : val === 'EX'
                                    ? 'border-slate-300 bg-slate-100 text-slate-700 font-semibold'
                                    : 'border-neutral-200 bg-[#f8f9fa] focus:bg-white focus:border-black'
                            }`}
                          />
                        </td>
                      );
                    })}

                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-neutral-950 tabular-nums">
                      {calc.hasBlank ? '—' : `${calc.percentageDisplay}%`}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#f5f6f7] text-[11px] font-semibold text-neutral-900">
                        {calc.grade}
                      </span>
                    </td>
                    <td className="py-2 px-4">
                      <input
                        type="text"
                        disabled={isLocked}
                        value={entry.subjectRemark ?? ''}
                        placeholder="Optional comment..."
                        onChange={(e) => onUpdateSubjectRemark(st.id, e.target.value)}
                        onBlur={(e) => void onSaveSubjectRemark(st.id, e.target.value)}
                        className="w-48 px-3 py-1.5 rounded-xl border border-neutral-200 bg-[#f8f9fa] focus:bg-white focus:border-black text-[12px] outline-hidden"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Submit Check Modal */}
      {isSubmitModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setIsSubmitModalOpen(false)}
        >
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 shadow-2xl space-y-4 teacher-modal-transition">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-semibold text-neutral-950">
                Submit Marks for Review
              </h3>
              <button
                type="button"
                onClick={() => setIsSubmitModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!submissionValidation.canSubmit ? (
              <InlineAlertBanner
                tone="error"
                title="Submission blocked"
                message={submissionValidation.issues.join(' ')}
              />
            ) : (
              <div className="space-y-2 text-[13px] text-neutral-600">
                <p>
                  All <strong>{students.length}</strong> enrolled students have scores or explicit
                  AB/EX statuses across all <strong>{assessments.length}</strong> assessment(s).
                </p>
                {submissionValidation.outlierCount > 0 && (
                  <InlineAlertBanner
                    tone="warning"
                    message={`${submissionValidation.outlierCount} outlier score(s) flagged (>=22 pt change vs last term). Please double-check before locking.`}
                  />
                )}
              </div>
            )}

            {submitError && <InlineAlertBanner tone="error" message={submitError} />}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSubmitError(null);
                  setIsSubmitModalOpen(false);
                }}
                className="px-4 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!submissionValidation.canSubmit || submitting}
                onClick={async () => {
                  setSubmitError(null);
                  try {
                    await onSaveDraft();
                    await onSubmitSet();
                    setIsSubmitModalOpen(false);
                  } catch (err) {
                    setSubmitError(
                      err instanceof Error ? err.message : 'Unable to submit mark sheet.',
                    );
                  }
                }}
                className="px-5 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[12.5px] font-semibold cursor-pointer"
              >
                {submitting ? 'Submitting…' : 'Confirm & Lock Sheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paste / CSV Import Modal */}
      {isImportModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setIsImportModalOpen(false)}
        >
          <div className="bg-white rounded-[28px] max-w-lg w-full p-6 shadow-2xl space-y-4 teacher-modal-transition">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-semibold text-neutral-950">
                Import / Paste Assessment Marks
              </h3>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={targetAssessment.id}
                onChange={(e) => {
                  setImportSelectedAssessment(e.target.value);
                  setImportPreview(null);
                }}
                className="px-3.5 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] font-medium outline-hidden"
              >
                {assessments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} (Max {a.maxScore})
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3.5 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload CSV</span>
                  <input
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template CSV</span>
                </button>
              </div>
            </div>

            {importError && <InlineAlertBanner tone="error" message={importError} />}

            <textarea
              rows={6}
              value={pastedInput}
              onChange={(e) => {
                setPastedInput(e.target.value);
                setImportPreview(null);
              }}
              placeholder="Paste rows from Excel/CSV as: AdmissionNo, Score (or AB / EX)"
              className="w-full p-3.5 rounded-2xl border border-neutral-200 text-[12.5px] font-mono outline-hidden focus:border-black"
            />

            {importPreview && (
              <div className="space-y-2 text-[12px]">
                <div className="text-emerald-700 font-semibold">
                  Ready to import: {importPreview.validRows.length} matched student(s)
                </div>
                {importPreview.errors.length > 0 && (
                  <InlineAlertBanner
                    tone="warning"
                    title={`${importPreview.errors.length} row issue(s) skipped`}
                    message={importPreview.errors.slice(0, 3).join(' · ')}
                  />
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handlePreviewPaste}
                className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12.5px] font-medium cursor-pointer"
              >
                Preview &amp; Validate
              </button>
              <button
                type="button"
                disabled={!importPreview || importPreview.validRows.length === 0}
                onClick={handleConfirmImport}
                className="px-5 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[12.5px] font-semibold cursor-pointer"
              >
                Apply to Draft Grid
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
