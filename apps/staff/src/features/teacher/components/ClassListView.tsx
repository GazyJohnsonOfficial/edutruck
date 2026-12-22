import React, { useState } from 'react';
import {
  Users,
  Search,
  Printer,
  ChevronRight,
  ShieldCheck,
  FileSpreadsheet,
  Download,
} from 'lucide-react';
import type { ClassAssignment, Student, TeacherProfile } from '../types/teacher';
import { generateRosterCsvContent, printClassRosterSheet } from '../utils/marksCalculations';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

interface ClassListViewProps {
  assignments: ClassAssignment[];
  currentAssignment: ClassAssignment | null;
  teacher: TeacherProfile;
  onSelectAssignment: (asg: ClassAssignment) => void;
  students: Student[];
  onSelectStudent: (student: Student) => void;
  onNavigateToMarks: () => void;
  isClassTeacher: boolean;
  onNotify?: (msg: string) => void;
}

export const ClassListView: React.FC<ClassListViewProps> = ({
  assignments,
  currentAssignment,
  teacher,
  onSelectAssignment,
  students,
  onSelectStudent,
  onNavigateToMarks,
  isClassTeacher,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'M' | 'F'>('all');
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'adm_asc'>('name_asc');
  const [exportError, setExportError] = useState<string | null>(null);

  const filtered = students
    .filter((s) => {
      const q = search.toLowerCase();
      const matchesSearch =
        s.firstName.toLowerCase().includes(q) ||
        s.lastName.toLowerCase().includes(q) ||
        `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q);
      const g = (s.gender ?? '').toUpperCase().slice(0, 1);
      const matchesGender = genderFilter === 'all' || g === genderFilter;
      return matchesSearch && matchesGender;
    })
    .sort((a, b) => {
      if (sortBy === 'name_desc') {
        return `${b.firstName} ${b.lastName}`.localeCompare(`${a.firstName} ${a.lastName}`);
      }
      if (sortBy === 'adm_asc') {
        return a.admissionNo.localeCompare(b.admissionNo);
      }
      return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
    });

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
          Your Teaching Assignments ({assignments.length})
        </h2>

        {assignments.length === 0 ? (
          <div className="bg-white rounded-[24px] p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <EmptyStateCard
              icon={<Users className="w-5 h-5" />}
              title="No classes assigned yet"
              description="Once your School Administrator assigns classes and subjects to your profile, your class rosters and mark sheets will appear here."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {assignments.map((asg) => {
              const isSelected = asg.id === currentAssignment?.id;
              return (
                <button
                  key={asg.id}
                  type="button"
                  onClick={() => onSelectAssignment(asg)}
                  className={`p-5 rounded-2xl border text-left transition-all cursor-pointer shadow-xs ${
                    isSelected
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white border-neutral-200 hover:border-neutral-300 text-neutral-950'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm">{asg.className}</span>
                        {asg.isClassTeacher && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              isSelected
                                ? 'bg-amber-400 text-neutral-950'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            Form Teacher
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs font-semibold mt-0.5 ${isSelected ? 'text-neutral-300' : 'text-neutral-600'}`}
                      >
                        {asg.subjectName} ({asg.subjectCode})
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono font-bold ${isSelected ? 'text-neutral-300' : 'text-neutral-500'}`}
                    >
                      {asg.studentCount} students
                    </span>
                  </div>

                  <div
                    className={`mt-4 pt-3 border-t flex items-center justify-between text-[11px] ${
                      isSelected
                        ? 'border-white/15 text-neutral-300'
                        : 'border-neutral-100 text-neutral-500'
                    }`}
                  >
                    <span>Marks Status:</span>
                    <span className="font-bold capitalize">
                      {asg.marksStatus.replace('_', ' ')}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {currentAssignment && (
        <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-neutral-950">
                {currentAssignment.className} Roster ({filtered.length})
              </h2>
              <p className="text-[12px] text-neutral-500 mt-0.5 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {isClassTeacher
                    ? 'Form Teacher view: academic profile and verified guardian contacts visible.'
                    : 'Subject Teacher view: student names and admission numbers only.'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onNavigateToMarks}
                className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 text-white text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Open Marks Grid</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportError(null);
                  try {
                    const csv = generateRosterCsvContent(filtered, isClassTeacher);
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `${currentAssignment.className.replace(/\s+/g, '_')}_Roster.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                    onNotify?.(`Exported ${filtered.length} student(s) to CSV.`);
                  } catch (err) {
                    setExportError(
                      err instanceof Error ? err.message : 'Unable to export roster CSV.',
                    );
                  }
                }}
                className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-neutral-900 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportError(null);
                  try {
                    printClassRosterSheet({
                      assignment: currentAssignment,
                      teacher,
                      students: filtered,
                      isClassTeacher,
                    });
                  } catch (err) {
                    setExportError(
                      err instanceof Error ? err.message : 'Unable to open print preview.',
                    );
                  }
                }}
                className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-neutral-900 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Class List</span>
              </button>
            </div>
          </div>

          {exportError && (
            <InlineAlertBanner
              tone="error"
              message={exportError}
              onDismiss={() => setExportError(null)}
            />
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name or admission number..."
                className="w-full pl-10 pr-4 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] text-neutral-900 outline-hidden"
              />
            </div>

            <select
              aria-label="Filter by gender"
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value as 'all' | 'M' | 'F')}
              className="px-3.5 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] font-medium text-neutral-800 outline-hidden cursor-pointer"
            >
              <option value="all">All Genders</option>
              <option value="M">Male</option>
              <option value="F">Female</option>
            </select>

            <select
              aria-label="Sort class list"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'name_asc' | 'name_desc' | 'adm_asc')}
              className="px-3.5 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] font-medium text-neutral-800 outline-hidden cursor-pointer"
            >
              <option value="name_asc">Name (A → Z)</option>
              <option value="name_desc">Name (Z → A)</option>
              <option value="adm_asc">Admission Number</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyStateCard
              icon={<Users className="w-5 h-5" />}
              title="No students found"
              description={
                students.length === 0
                  ? 'No students are actively enrolled in this class yet.'
                  : 'No students match your current search or gender filter.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="text-neutral-400 text-[12px] font-medium border-b border-neutral-100">
                    <th className="py-2.5 pr-3">Adm No</th>
                    <th className="py-2.5 pr-3">Student</th>
                    <th className="py-2.5 pr-3">Gender</th>
                    {isClassTeacher && <th className="py-2.5 pr-3">Verified Guardians</th>}
                    <th className="py-2.5 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered.map((st) => (
                    <tr
                      key={st.id}
                      onClick={() => onSelectStudent(st)}
                      className="hover:bg-neutral-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-3 font-mono text-[12px] text-neutral-500">
                        {st.admissionNo}
                      </td>
                      <td className="py-3 pr-3 font-semibold text-neutral-950">
                        {st.firstName} {st.lastName}
                      </td>
                      <td className="py-3 pr-3 text-neutral-600">{st.gender ?? '—'}</td>
                      {isClassTeacher && (
                        <td className="py-3 pr-3 text-neutral-600 text-[12px]">
                          {st.guardians.length > 0
                            ? st.guardians.map((g) => `${g.name} (${g.relation})`).join(', ')
                            : 'None verified'}
                        </td>
                      )}
                      <td className="py-3 text-right">
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-neutral-700">
                          <span>Open</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
