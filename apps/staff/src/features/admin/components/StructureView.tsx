import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, Lock, Trash2 } from 'lucide-react';
import {
  todayIso,
  type AcademicTerm,
  type AcademicYearItem,
  type AssessmentTypeItem,
  type CalendarEventItem,
  type HouseGroupItem,
  type MarksSubmission,
  type SchoolClass,
  type StaffMember,
  type SubjectAssignment,
} from '../data/schoolData';

interface StructureViewProps {
  initialSubTab?: string | undefined;
  academicYears: AcademicYearItem[];
  terms: AcademicTerm[];
  classes: SchoolClass[];
  subjects: SubjectAssignment[];
  assessments: AssessmentTypeItem[];
  marksSubmissions: MarksSubmission[];
  staff: StaffMember[];
  events: CalendarEventItem[];
  housesGroups: HouseGroupItem[];
  onCreateAcademicYear: (yr: Omit<AcademicYearItem, 'id' | 'locked'>) => void;
  onSetCurrentYear: (id: string) => void;
  onCreateTerm: (term: Omit<AcademicTerm, 'id' | 'isCurrent' | 'locked'>) => void;
  onSetCurrentTerm: (id: string) => void;
  onCreateClass: (cls: SchoolClass) => void;
  onArchiveClass: (classId: string, archived: boolean) => void;
  onCopyPreviousClasses: () => void;
  onCreateSubjectAssignment: (sub: SubjectAssignment, needsHeadteacherReview: boolean) => void;
  onCreateAssessment: (a: AssessmentTypeItem) => void;
  onCreateEvent: (ev: Omit<CalendarEventItem, 'id'>) => void;
  onUpsertHouseGroup: (input: {
    kind: 'house' | 'club' | 'group';
    name: string;
    patron?: string;
    description?: string;
  }) => void;
  onDeleteHouseGroup: (id: string) => void;
  onToast: (msg: string) => void;
}

type StructureSubTab =
  'years' | 'classes' | 'subjects' | 'assignments' | 'assessments' | 'calendar' | 'houses';

export function StructureView({
  initialSubTab,
  academicYears,
  terms,
  classes,
  subjects,
  assessments,
  marksSubmissions,
  staff,
  events,
  housesGroups,
  onCreateAcademicYear,
  onSetCurrentYear,
  onCreateTerm,
  onSetCurrentTerm,
  onCreateClass,
  onArchiveClass,
  onCopyPreviousClasses,
  onCreateSubjectAssignment,
  onCreateAssessment,
  onCreateEvent,
  onUpsertHouseGroup,
  onDeleteHouseGroup,
  onToast,
}: StructureViewProps) {
  const resolveTab = (s?: string): StructureSubTab => {
    if (s === 'classes') return 'classes';
    if (s === 'subjects') return 'subjects';
    if (s === 'assignments') return 'assignments';
    if (s === 'assessments') return 'assessments';
    if (s === 'calendar') return 'calendar';
    if (s === 'houses') return 'houses';
    return 'years';
  };

  const [subTab, setSubTab] = useState<StructureSubTab>(resolveTab(initialSubTab));

  // Years & Terms form
  const [yrLabel, setYrLabel] = useState('2026/2027');
  const [yrStart, setYrStart] = useState(todayIso());
  const [yrEnd, setYrEnd] = useState('2027-07-31');
  const [termName, setTermName] = useState('Term 1');
  const [termYear, setTermYear] = useState(academicYears[0]?.year ?? '2026/2027');
  const [termStart, setTermStart] = useState(todayIso());
  const [termEnd, setTermEnd] = useState('2027-03-31');

  // Classes form
  const [clsName, setClsName] = useState('');
  const [clsLevel, setClsLevel] = useState('Primary');
  const [clsStream, setClsStream] = useState('A');
  const [clsCap, setClsCap] = useState(35);
  const [clsTeacher, setClsTeacher] = useState(staff[0]?.name ?? 'Unassigned');

  // Subjects & Assignments form
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subType, setSubType] = useState<'Core' | 'Elective'>('Core');
  const [subClass, setSubClass] = useState(classes[0]?.name ?? '');
  const [subTeacher, setSubTeacher] = useState(staff[0]?.name ?? '');
  const [subWeight, setSubWeight] = useState(100);
  const [effectiveDate, setEffectiveDate] = useState(todayIso());
  const [markForHeadteacherReview, setMarkForHeadteacherReview] = useState(false);

  // Assessment form
  const [assessName, setAssessName] = useState('');
  const [assessMax, setAssessMax] = useState(30);
  const [assessWeight, setAssessWeight] = useState(30);
  const [assessDue, setAssessDue] = useState(todayIso());

  // Calendar event form
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayIso());
  const [evCategory, setEvCategory] = useState<CalendarEventItem['category']>('Academic');
  const [evAudience, setEvAudience] = useState<CalendarEventItem['audience']>('Parents & Staff');

  // Houses & groups form
  const [hgKind, setHgKind] = useState<'house' | 'club' | 'group'>('house');
  const [hgName, setHgName] = useState('');
  const [hgPatron, setHgPatron] = useState('');
  const [hgDesc, setHgDesc] = useState('');

  const marksExistInCurrentTerm = marksSubmissions.some((m) => m.studentsScored > 0);
  const totalAssessmentWeight = assessments.reduce((acc, a) => acc + a.weight, 0);

  // Teacher load & gaps calculation (Section 6)
  const teacherLoads = useMemo(() => {
    const map: Record<string, number> = {};
    subjects.forEach((s) => {
      if (s.teacher && s.teacher !== 'Unassigned') {
        map[s.teacher] = (map[s.teacher] ?? 0) + 1;
      }
    });
    return map;
  }, [subjects]);

  const unassignedClasses = classes.filter(
    (c) => !c.archived && (!c.classTeacher || c.classTeacher === 'Unassigned'),
  );
  const unassignedSubjects = subjects.filter((s) => !s.teacher || s.teacher === 'Unassigned');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#64748B]">
            Academic Years, Terms, Classes, Subjects, Assignments, Assessments &amp; Calendar
          </p>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight">
            School Structure
          </h1>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#EEF2FF] text-[#4338CA] text-[13px] font-medium inline-flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          Structure follows Headteacher academic policy (Admin never locks terms or approves marks)
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            { id: 'years', label: `Years & Terms (${terms.length})` },
            { id: 'classes', label: `Classes & Streams (${classes.length})` },
            { id: 'subjects', label: `Subjects (${subjects.length})` },
            { id: 'assignments', label: 'Teacher Assignments' },
            { id: 'assessments', label: `Assessment Entry (${assessments.length})` },
            { id: 'calendar', label: `Calendar (${events.length})` },
            { id: 'houses', label: `Houses & Groups (${housesGroups.length})` },
          ] as { id: StructureSubTab; label: string }[]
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

      {/* 1. Academic Years & Terms */}
      {subTab === 'years' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-4">
            <div>
              <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
                Create Academic Year
              </h2>
              <div className="mt-3 space-y-2">
                <input
                  type="text"
                  value={yrLabel}
                  onChange={(e) => setYrLabel(e.target.value)}
                  placeholder="e.g. 2026/2027"
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={yrStart}
                    onChange={(e) => setYrStart(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
                  />
                  <input
                    type="date"
                    value={yrEnd}
                    onChange={(e) => setYrEnd(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!yrLabel.trim()) return;
                    onCreateAcademicYear({
                      year: yrLabel.trim(),
                      startDate: yrStart,
                      endDate: yrEnd,
                      isCurrent: true,
                    });
                  }}
                  className="w-full py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
                >
                  Create Academic Year
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-[#F1F5F9]">
              <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">Add Term</h2>
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={termYear}
                    onChange={(e) => setTermYear(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.year}>
                        {y.year}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={termName}
                    onChange={(e) => setTermName(e.target.value)}
                    placeholder="Term 1"
                    className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={termStart}
                    onChange={(e) => setTermStart(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
                  />
                  <input
                    type="date"
                    value={termEnd}
                    onChange={(e) => setTermEnd(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!termName.trim()) return;
                    onCreateTerm({
                      year: termYear,
                      name: termName.trim(),
                      startDate: termStart,
                      endDate: termEnd,
                    });
                  }}
                  className="w-full py-2 rounded-xl bg-[#5B3DF5] text-white text-sm font-medium cursor-pointer"
                >
                  Create Term
                </button>
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-4">
            <div className="p-3 rounded-xl bg-[#FEF3C7] text-[#92400E] text-[13px]">
              Note: Term closing &amp; locking belongs strictly to the <strong>Headteacher</strong>;
              unlocking a locked term requires <strong>Owner</strong> approval.
            </div>

            <div>
              <h3 className="text-[14px] font-semibold text-[#0F172A] mb-2">Academic Years</h3>
              <div className="divide-y divide-[#F1F5F9]">
                {academicYears.map((y) => (
                  <div
                    key={y.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-[#0F172A]">{y.year}</span>
                      <span className="text-[#64748B] ml-2">
                        {y.startDate} → {y.endDate}
                      </span>
                    </div>
                    {y.isCurrent ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] text-xs font-semibold">
                        Current Year
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSetCurrentYear(y.id)}
                        className="px-3 py-1 rounded-lg bg-[#F4F5F8] text-[#0F172A] text-xs font-medium cursor-pointer"
                      >
                        Set Current
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[#F1F5F9]">
              <h3 className="text-[14px] font-semibold text-[#0F172A] mb-2">Academic Terms</h3>
              <div className="divide-y divide-[#F1F5F9]">
                {terms.map((t) => (
                  <div
                    key={t.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-[#0F172A]">
                        {t.year} · {t.name}
                      </span>
                      <span className="text-[#64748B] ml-2">
                        {t.startDate} → {t.endDate}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {t.locked && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#E11D48] text-xs font-semibold">
                          Locked (Headteacher)
                        </span>
                      )}
                      {t.isCurrent ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] text-xs font-semibold">
                          Current
                        </span>
                      ) : !t.locked ? (
                        <button
                          type="button"
                          onClick={() => onSetCurrentTerm(t.id)}
                          className="px-3 py-1 rounded-lg bg-[#F4F5F8] text-[#0F172A] text-xs font-medium cursor-pointer"
                        >
                          Make Current
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 2. Classes & Streams */}
      {subTab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-4 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Create Class / Stream
            </h2>
            <input
              type="text"
              value={clsName}
              onChange={(e) => setClsName(e.target.value)}
              placeholder="Class name (e.g. Primary 4A)..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={clsLevel}
                onChange={(e) => setClsLevel(e.target.value)}
                placeholder="Level (Primary/JHS)"
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
              <input
                type="text"
                value={clsStream}
                onChange={(e) => setClsStream(e.target.value)}
                placeholder="Stream (A/B)"
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={clsCap}
                onChange={(e) => setClsCap(Number(e.target.value) || 30)}
                placeholder="Capacity"
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
              <select
                value={clsTeacher}
                onChange={(e) => setClsTeacher(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                <option value="Unassigned">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!clsName.trim()) {
                  onToast('Enter a class name.');
                  return;
                }
                onCreateClass({
                  id: '',
                  name: clsName.trim(),
                  level: clsLevel.trim() || 'Primary',
                  stream: clsStream.trim() || 'A',
                  capacity: clsCap,
                  enrolled: 0,
                  classTeacher: clsTeacher,
                  room: '',
                  registerMarkedToday: false,
                });
                setClsName('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Create Class
            </button>
            <button
              type="button"
              onClick={onCopyPreviousClasses}
              className="w-full py-2 rounded-xl bg-[#F4F5F8] text-[#334155] text-sm font-medium cursor-pointer"
            >
              Copy Last Year’s Classes
            </button>
          </section>

          <section className="lg:col-span-8 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Active &amp; Archived Classes
            </h2>
            {classes.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">No classes created yet.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {classes.map((c) => (
                  <div
                    key={c.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-[14.5px] font-semibold text-[#0F172A]">
                        {c.name}{' '}
                        <span className="text-[#64748B] font-normal">
                          ({c.level} · Stream {c.stream})
                        </span>
                      </p>
                      <p className="text-[13px] text-[#64748B]">
                        Teacher: {c.classTeacher || 'Unassigned'} · Enrolled: {c.enrolled}/
                        {c.capacity}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onArchiveClass(c.id, !c.archived)}
                      className={`px-3 py-1.5 rounded-lg text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                        c.archived ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#F4F5F8] text-[#334155]'
                      }`}
                    >
                      <Archive className="w-3.5 h-3.5" />
                      {c.archived ? 'Restore Class' : 'Archive Class'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 3. Subjects & 4. Teacher Assignments */}
      {(subTab === 'subjects' || subTab === 'assignments') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              {subTab === 'subjects'
                ? 'Add Subject to Class'
                : 'Assign Teacher with Effective Date'}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={subCode}
                onChange={(e) => setSubCode(e.target.value)}
                placeholder="Code (MATH)"
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
              <select
                value={subType}
                onChange={(e) => setSubType(e.target.value as 'Core' | 'Elective')}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                <option value="Core">Core Subject</option>
                <option value="Elective">Elective Subject</option>
              </select>
            </div>
            <input
              type="text"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="Subject Name (e.g. Mathematics)"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={subClass}
                onChange={(e) => setSubClass(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={subTeacher}
                onChange={(e) => setSubTeacher(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
              <input
                type="number"
                value={subWeight}
                onChange={(e) => setSubWeight(Number(e.target.value) || 100)}
                placeholder="Weight %"
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-[13px] text-[#475569] cursor-pointer">
              <input
                type="checkbox"
                checked={markForHeadteacherReview}
                onChange={(e) => setMarkForHeadteacherReview(e.target.checked)}
              />
              Flag assignment change for Headteacher review (where required by school)
            </label>
            <button
              type="button"
              onClick={() => {
                if (!subName.trim() || !subClass) {
                  onToast('Enter subject name and select a class.');
                  return;
                }
                onCreateSubjectAssignment(
                  {
                    id: '',
                    code: (subCode || subName.slice(0, 4)).toUpperCase(),
                    name: subName.trim(),
                    type: subType,
                    className: subClass,
                    teacher: subTeacher || 'Unassigned',
                    weighting: subWeight,
                  },
                  markForHeadteacherReview,
                );
                setSubName('');
                setSubCode('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Save Subject Assignment
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-4">
            {(unassignedClasses.length > 0 || unassignedSubjects.length > 0) && (
              <div className="p-3 rounded-xl bg-[#FEF3C7] text-[#92400E] text-[13px] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Coverage gaps: {unassignedClasses.length} class(es) without class teacher ·{' '}
                  {unassignedSubjects.length} subject(s) without assigned teacher.
                </span>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-[14px] font-semibold text-[#0F172A]">
                Subject &amp; Teaching Scope Matrix
              </h3>
              {subjects.length === 0 ? (
                <p className="text-sm text-[#64748B] py-6">No subjects assigned yet.</p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {subjects.map((sub) => {
                    const load = teacherLoads[sub.teacher] ?? 0;
                    return (
                      <div
                        key={sub.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#0F172A]">
                            {sub.name} ({sub.code}) · {sub.className}
                          </p>
                          <p className="text-[#64748B]">
                            Teacher: {sub.teacher} · {sub.type} · Effective {effectiveDate}
                          </p>
                        </div>
                        {load >= 4 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-semibold">
                            Heavy Load ({load})
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* 5. Assessment Setup (Entry only, locked once marks exist) */}
      {subTab === 'assessments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Assessment Components (Entry)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              Enter assessment types, maximum scores, and weights decided by the Headteacher. Locked
              once marks exist.
            </p>
            {marksExistInCurrentTerm && (
              <div className="p-3 rounded-xl bg-[#FFF1F2] text-[#9F1239] text-[13px]">
                Marks already exist in the current term. Changes require Headteacher request (or
                Owner unlock if locked).
              </div>
            )}
            <input
              type="text"
              value={assessName}
              onChange={(e) => setAssessName(e.target.value)}
              placeholder="Component (e.g. Classwork 1)"
              disabled={marksExistInCurrentTerm}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm disabled:opacity-50"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={assessMax}
                onChange={(e) => setAssessMax(Number(e.target.value) || 100)}
                placeholder="Max Score"
                disabled={marksExistInCurrentTerm}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm disabled:opacity-50"
              />
              <input
                type="number"
                value={assessWeight}
                onChange={(e) => setAssessWeight(Number(e.target.value) || 10)}
                placeholder="Weight %"
                disabled={marksExistInCurrentTerm}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm disabled:opacity-50"
              />
              <input
                type="date"
                value={assessDue}
                onChange={(e) => setAssessDue(e.target.value)}
                disabled={marksExistInCurrentTerm}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm disabled:opacity-50"
              />
            </div>
            <button
              type="button"
              disabled={marksExistInCurrentTerm}
              onClick={() => {
                if (!assessName.trim()) return;
                onCreateAssessment({
                  id: '',
                  name: assessName.trim(),
                  maxScore: assessMax,
                  weight: assessWeight,
                  dueDate: assessDue,
                });
                setAssessName('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] disabled:opacity-40 text-white text-sm font-medium cursor-pointer"
            >
              Add Assessment Component
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F172A]">Configured Assessments</h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${totalAssessmentWeight === 100 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FEF3C7] text-[#B45309]'}`}
              >
                Total Weight: {totalAssessmentWeight}%
              </span>
            </div>
            {assessments.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">
                No assessment components configured yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {assessments.map((a) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="font-semibold text-[#0F172A]">{a.name}</span>
                    <span className="text-[#64748B] tabular-nums">
                      Max: {a.maxScore} · Weight: {a.weight}% · Due {a.dueDate}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 6. Calendar */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Add Calendar Event / Holiday
            </h2>
            <input
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event title (e.g. PTA Meeting, Mid-Term Break)"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
              <select
                value={evCategory}
                onChange={(e) => setEvCategory(e.target.value as CalendarEventItem['category'])}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                <option value="Academic">Academic</option>
                <option value="Holiday">Holiday</option>
                <option value="Exam">Exam Week</option>
                <option value="Meeting">Meeting</option>
              </select>
            </div>
            <select
              value={evAudience}
              onChange={(e) => setEvAudience(e.target.value as CalendarEventItem['audience'])}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            >
              <option value="Parents & Staff">Parents &amp; Staff</option>
              <option value="All School">All School</option>
              <option value="Staff Only">Staff Only</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!evTitle.trim()) return;
                onCreateEvent({
                  title: evTitle.trim(),
                  date: evDate,
                  category: evCategory,
                  audience: evAudience,
                });
                setEvTitle('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Publish to School Calendar
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Scheduled Events ({events.length})
            </h2>
            {events.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">
                No calendar events created yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {events.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-[#0F172A]">{ev.title}</p>
                      <p className="text-[13px] text-[#64748B]">
                        {ev.category} · Audience: {ev.audience}
                      </p>
                    </div>
                    <span className="text-[#475569] tabular-nums">{ev.date}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 7. Houses & Groups */}
      {subTab === 'houses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Add House, Club or Group
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={hgKind}
                onChange={(e) => setHgKind(e.target.value as 'house' | 'club' | 'group')}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                <option value="house">School House</option>
                <option value="club">Club / Society</option>
                <option value="group">Activity Group</option>
              </select>
              <input
                type="text"
                value={hgPatron}
                onChange={(e) => setHgPatron(e.target.value)}
                placeholder="Patron / Teacher"
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
            </div>
            <input
              type="text"
              value={hgName}
              onChange={(e) => setHgName(e.target.value)}
              placeholder="Name (e.g. Aggrey House, Science Club)"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <input
              type="text"
              value={hgDesc}
              onChange={(e) => setHgDesc(e.target.value)}
              placeholder="Description..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (!hgName.trim()) return;
                onUpsertHouseGroup({
                  kind: hgKind,
                  name: hgName.trim(),
                  ...(hgPatron.trim() ? { patron: hgPatron.trim() } : {}),
                  ...(hgDesc.trim() ? { description: hgDesc.trim() } : {}),
                });
                setHgName('');
                setHgPatron('');
                setHgDesc('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Save House / Group
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Houses, Clubs &amp; Groups ({housesGroups.length})
            </h2>
            {housesGroups.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">
                No houses, clubs or groups configured yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {housesGroups.map((hg) => (
                  <div
                    key={hg.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[#0F172A]">
                        {hg.name}{' '}
                        <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-[#F4F5F8] text-[#475569] ml-1">
                          {hg.kind}
                        </span>
                      </p>
                      <p className="text-[13px] text-[#64748B]">
                        {hg.patronName ? `Patron: ${hg.patronName} · ` : ''}
                        {hg.description || 'Active school group'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteHouseGroup(hg.id)}
                      className="p-1.5 rounded-lg text-[#E11D48] hover:bg-[#FFF1F2] cursor-pointer"
                      aria-label={`Remove ${hg.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
