import React, { useState } from 'react';
import { FileText, Printer, X, CalendarCheck, FileSpreadsheet } from 'lucide-react';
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
  generateCsvContent,
  printAttendanceRegisterSheet,
  printClassScoresSheet,
} from '../utils/marksCalculations';
import { formatAppError } from '../utils/portalLogic';
import { InlineAlertBanner } from './StateFeedback';

interface PdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: ClassAssignment | null;
  teacher: TeacherProfile;
  students: Student[];
  marks: StudentMarkEntry[];
  assessments: AssessmentDef[];
  gradingBands: GradingBand[];
  dailyRegister: DailyRegister | null;
  onNotify: (msg: string) => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  isOpen,
  onClose,
  assignment,
  teacher,
  students,
  marks,
  assessments,
  gradingBands,
  dailyRegister,
  onNotify,
}) => {
  const [selectedReportType, setSelectedReportType] = useState<'scores' | 'attendance' | 'csv'>(
    'scores',
  );
  const [exportError, setExportError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleExport = () => {
    setExportError(null);
    if (!assignment) {
      setExportError('Assign a class and subject first before exporting.');
      return;
    }
    try {
      if (selectedReportType === 'scores') {
        printClassScoresSheet({
          assignment,
          teacher,
          students,
          marks,
          assessments,
          bands: gradingBands,
        });
        onNotify(`Opened print/PDF sheet for ${assignment.className} · ${assignment.subjectName}.`);
        onClose();
      } else if (selectedReportType === 'attendance') {
        if (!dailyRegister) {
          setExportError('Daily register data is only available for assigned classes.');
          return;
        }
        printAttendanceRegisterSheet({ assignment, teacher, students, register: dailyRegister });
        onNotify(`Opened attendance print/PDF ledger for ${assignment.className}.`);
        onClose();
      } else {
        const csv = generateCsvContent(students, marks, assessments, gradingBands);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${assignment.className.replace(/\s+/g, '_')}_${assignment.subjectCode}_Marks.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        onNotify('Class marks CSV downloaded.');
        onClose();
      }
    } catch (err) {
      setExportError(formatAppError(err, 'Unable to generate export. Please try again.'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-[28px] max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 teacher-modal-transition">
        <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
          <div>
            <h3 className="text-[17px] font-semibold text-neutral-950">Export Teacher Report</h3>
            <p className="text-[12px] text-neutral-500 mt-0.5">
              {assignment
                ? `${assignment.className} · ${assignment.subjectName}`
                : 'No class selected'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 rounded-full text-neutral-500 hover:bg-neutral-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {exportError && <InlineAlertBanner tone="error" message={exportError} />}

        <div className="space-y-2.5">
          {[
            {
              key: 'scores' as const,
              title: 'Class Subject Score Sheet (PDF / Print)',
              desc: 'Printable matrix of assessment scores, truncated totals, and grades.',
              icon: FileText,
            },
            {
              key: 'attendance' as const,
              title: 'Daily Attendance Register (PDF / Print)',
              desc: 'Printable class register ledger for the selected date.',
              icon: CalendarCheck,
            },
            {
              key: 'csv' as const,
              title: 'Marks Spreadsheet (.csv)',
              desc: 'Structured CSV export of marks and subject remarks (contacts excluded).',
              icon: FileSpreadsheet,
            },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = selectedReportType === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSelectedReportType(opt.key)}
                className={`w-full p-3.5 rounded-[18px] border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'border-black bg-neutral-50'
                    : 'border-neutral-200 hover:border-neutral-300 bg-white'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${active ? 'bg-black text-white' : 'bg-[#f5f6f7] text-neutral-700'}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-neutral-950">{opt.title}</div>
                  <div className="text-[12px] text-neutral-500 mt-0.5">{opt.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-neutral-900 text-[12.5px] font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={!assignment}
            className="px-5 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-50 text-white text-[12.5px] font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Generate Export</span>
          </button>
        </div>
      </div>
    </div>
  );
};
