/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Download,
  Eye,
  FileText,
  Lock,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  X,
} from 'lucide-react';
import { getSignedDocumentUrl } from '@edutrack/api-client';
import {
  formatCurrency,
  isValidGhanaPhone,
  todayIso,
  todayLabel,
  type CollectorAuthorization,
  type GuardianRecord,
  type LinkVerificationItem,
  type SchoolClass,
  type StudentAcademicsTerm,
  type StudentAttendanceDay,
  type StudentDocument,
  type StudentRecord,
  type StudentStatus,
} from '../data/schoolData';
import { DataQualityView } from './DataQualityView';
import { StudentImportWizard } from './StudentImportWizard';

interface StudentsViewProps {
  initialSubTab?: string | undefined;
  students: StudentRecord[];
  classes: SchoolClass[];
  guardians: GuardianRecord[];
  linkQueue: LinkVerificationItem[];
  collectors: CollectorAuthorization[];
  passMarkPercent?: number;
  schoolName?: string | undefined;
  onCreateStudent: (student: StudentRecord) => void;
  onUpdateStudent: (student: StudentRecord, historyDetail: string) => void;
  onBulkUpdateClass: (ids: string[], classId: string) => void;
  onBulkUpdateStatus: (ids: string[], status: StudentStatus, reason: string) => void;
  onImportStudents: (newStudents: StudentRecord[]) => void;
  onUndoImport: (importedIds: string[]) => void;
  onVerifyLink: (id: string, approve: boolean, reason?: string) => void;
  onUnlinkGuardian: (studentId: string, guardianId: string, reason: string) => void;
  onToggleCollector: (id: string) => void;
  onRepairGuardianPhone: (id: string, newPhone: string, reason?: string) => void;
  onQuickLinkGuardian: (studentId: string, guardianId: string, relationship?: string) => void;
  onVerifyExistingGuardian: (studentId: string, guardianId: string) => void;
  onMergeDuplicate: (keepId: string, removeId: string) => void;
  onRenewDocument: (studentId: string, docId: string) => void;
  onRequestDocReupload: (studentName: string, docTitle: string) => void;
  fetchStudentAcademics?: ((studentId: string) => Promise<StudentAcademicsTerm[]>) | undefined;
  fetchStudentAttendance?: ((studentId: string) => Promise<StudentAttendanceDay[]>) | undefined;
  onBulkSendNotice?: (studentIds: string[]) => void;
  onToast: (msg: string) => void;
}

type StudentsSubTab = 'list' | 'create-import' | 'promotion-status' | 'guardians' | 'data-quality';
type ProfileTab =
  | 'Details'
  | 'Guardians'
  | 'Academics'
  | 'Attendance'
  | 'Fees'
  | 'Documents'
  | 'Notes'
  | 'History';

const STATUS_BADGE: Record<StudentStatus, string> = {
  Active: 'bg-[#ECFDF5] text-[#059669]',
  Suspended: 'bg-[#FEF3C7] text-[#B45309]',
  Withdrawn: 'bg-[#FFF1F2] text-[#E11D48]',
  Graduated: 'bg-[#EEF2FF] text-[#4F46E5]',
};

export function StudentsView({
  initialSubTab,
  students,
  classes,
  guardians,
  linkQueue,
  collectors,
  passMarkPercent = 50,
  schoolName,
  onCreateStudent,
  onUpdateStudent,
  onBulkUpdateClass,
  onBulkUpdateStatus,
  onImportStudents,
  onUndoImport,
  onVerifyLink,
  onUnlinkGuardian,
  onToggleCollector,
  onRepairGuardianPhone,
  onQuickLinkGuardian,
  onVerifyExistingGuardian,
  onMergeDuplicate,
  onRenewDocument,
  onRequestDocReupload,
  fetchStudentAcademics,
  fetchStudentAttendance,
  onBulkSendNotice,
  onToast,
}: StudentsViewProps) {
  const resolveTab = (s?: string): StudentsSubTab => {
    if (s === 'guardians') return 'guardians';
    if (s === 'create-import') return 'create-import';
    if (s === 'promotion-status') return 'promotion-status';
    if (s === 'data-quality') return 'data-quality';
    return 'list';
  };

  const [subTab, setSubTab] = useState<StudentsSubTab>(resolveTab(initialSubTab));

  // List filters & selection
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('All');
  const [classFilter, setClassFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | StudentStatus>('All');
  const [genderFilter, setGenderFilter] = useState<'All' | 'Female' | 'Male'>('All');
  const [intakeYearFilter, setIntakeYearFilter] = useState('All');
  const [feeClearedFilter, setFeeClearedFilter] = useState<'All' | 'Cleared' | 'Outstanding'>('All');
  const [missingPhotoOnly, setMissingPhotoOnly] = useState(false);
  const [savedView, setSavedView] = useState<string>('all');
  const [customViews, setCustomViews] = useState<
    {
      id: string;
      label: string;
      levelFilter: string;
      classFilter: string;
      statusFilter: 'All' | StudentStatus;
      feeClearedFilter: 'All' | 'Cleared' | 'Outstanding';
      missingPhotoOnly: boolean;
    }[]
  >([]);
  const [newViewName, setNewViewName] = useState('');
  const [pageSize, setPageSize] = useState<5 | 10 | 25>(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showCols, setShowCols] = useState({
    stream: true,
    guardian: true,
    attendance: true,
    fees: true,
  });
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Profile modal
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<ProfileTab>('Details');
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editPreferredName, setEditPreferredName] = useState('');
  const [editHouse, setEditHouse] = useState('');
  const [editNationality, setEditNationality] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editGender, setEditGender] = useState<'Female' | 'Male'>('Female');
  const [editPrevSchool, setEditPrevSchool] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [linkExistingGuardianId, setLinkExistingGuardianId] = useState(guardians[0]?.id ?? '');
  const [linkRelationship, setLinkRelationship] = useState('Guardian');
  const [unlinkTargetGuardianId, setUnlinkTargetGuardianId] = useState<string | null>(null);
  const [unlinkReason, setUnlinkReason] = useState('');
  const [acadTerms, setAcadTerms] = useState<StudentAcademicsTerm[] | null>(null);
  const [acadTermId, setAcadTermId] = useState<string>('');
  const [attDays, setAttDays] = useState<StudentAttendanceDay[] | null>(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteVis, setNewNoteVis] = useState<'Admin Only' | 'Class Teacher & Admin' | 'All Staff'>(
    'Class Teacher & Admin'
  );
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState<StudentDocument['type']>('Medical Form');
  const [newDocExpiry, setNewDocExpiry] = useState('');
  const [newDocVis, setNewDocVis] = useState<StudentDocument['visibility']>('Admin Only');
  const [newDocFile, setNewDocFile] = useState<File | null>(null);
  const [previewDoc, setPreviewDoc] = useState<StudentDocument | null>(null);
  const [statusLetterOpen, setStatusLetterOpen] = useState(false);

  // Create student form
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<'Female' | 'Male'>('Female');
  const [dob, setDob] = useState('');
  const [newClassId, setNewClassId] = useState(classes[0]?.id ?? '');
  const [gName, setGName] = useState('');
  const [gPhone, setGPhone] = useState('');
  const [intlPhoneException, setIntlPhoneException] = useState(false);
  const [intlPhoneReason, setIntlPhoneReason] = useState('');
  const [prevSchool, setPrevSchool] = useState('');

  // Promotion & Status
  const [promoSourceClass, setPromoSourceClass] = useState(classes[0]?.id ?? '');
  const [promoTargetClass, setPromoTargetClass] = useState(classes[1]?.id ?? classes[0]?.id ?? '');
  const [promoExceptions, setPromoExceptions] = useState<string[]>([]);
  const [promoPreviewOpen, setPromoPreviewOpen] = useState(false);
  const [statusTargetId, setStatusTargetId] = useState(students[0]?.id ?? '');
  const [statusNextState, setStatusNextState] = useState<StudentStatus>('Suspended');
  const [statusDate, setStatusDate] = useState(() => todayIso());
  const [statusReason, setStatusReason] = useState('');

  // Guardians sub-views
  const [guardianSearch, setGuardianSearch] = useState('');
  const [repairDrafts, setRepairDrafts] = useState<Record<string, string>>({});
  const [repairIntlException, setRepairIntlException] = useState<Record<string, boolean>>({});
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});
  const [activeGuardianId, setActiveGuardianId] = useState<string | null>(null);
  const [guardianModalPhone, setGuardianModalPhone] = useState('');
  const [guardianModalReason, setGuardianModalReason] = useState('');
  const [guardianModalIntl, setGuardianModalIntl] = useState(false);

  const activeStudent = students.find((s) => s.id === activeStudentId) ?? null;

  useEffect(() => {
    const id = activeStudent?.id;
    if (!id || !fetchStudentAcademics) {
      setAcadTerms(null);
      setAcadTermId('');
      return;
    }
    let cancelled = false;
    setAcadTerms(null);
    void fetchStudentAcademics(id)
      .then((terms) => {
        if (cancelled) return;
        setAcadTerms(terms);
        setAcadTermId((prev) =>
          terms.some((t) => t.id === prev) ? prev : (terms[terms.length - 1]?.id ?? '')
        );
      })
      .catch(() => {
        if (!cancelled) setAcadTerms([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeStudent?.id, fetchStudentAcademics]);

  useEffect(() => {
    const id = activeStudent?.id;
    if (!id || !fetchStudentAttendance) {
      setAttDays(null);
      return;
    }
    let cancelled = false;
    void fetchStudentAttendance(id)
      .then((days) => {
        if (!cancelled) setAttDays(days);
      })
      .catch(() => {
        if (!cancelled) setAttDays([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeStudent?.id, fetchStudentAttendance]);
  const activeGuardian = guardians.find((g) => g.id === activeGuardianId) ?? null;

  const uniqueLevels = useMemo(
    () => Array.from(new Set(classes.map((c) => c.level))),
    [classes]
  );

  const uniqueIntakeYears = useMemo(
    () =>
      Array.from(
        new Set(students.map((s) => s.intakeYear || s.admissionDate.slice(0, 4)).filter(Boolean))
      ).sort((a, b) => b.localeCompare(a)),
    [students]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const fullName = `${s.firstName} ${s.lastName} ${s.preferredName ?? ''}`.toLowerCase();
      const guardianMatch = s.guardians.some(
        (g) => g.phone.toLowerCase().includes(q) || g.name.toLowerCase().includes(q)
      );
      const clsObj = classes.find((c) => c.id === s.classId);
      const studentIntake = s.intakeYear || s.admissionDate.slice(0, 4);
      const matchesQuery =
        !q || fullName.includes(q) || s.admissionNo.toLowerCase().includes(q) || guardianMatch;
      const matchesLevel = levelFilter === 'All' || clsObj?.level === levelFilter;
      const matchesClass =
        classFilter === 'All' ||
        (classFilter === 'Unassigned' ? !s.classId : s.classId === classFilter);
      const matchesStatus = statusFilter === 'All' || s.status === statusFilter;
      const matchesGender = genderFilter === 'All' || s.gender === genderFilter;
      const matchesIntake = intakeYearFilter === 'All' || studentIntake === intakeYearFilter;
      const matchesFee =
        feeClearedFilter === 'All' ||
        (feeClearedFilter === 'Cleared' ? s.feeCleared : !s.feeCleared);
      const matchesPhoto = !missingPhotoOnly || !s.photoUrl;

      const matchesSaved =
        savedView === 'all' ||
        (savedView === 'missing' &&
          (!s.classId || s.guardians.length === 0 || s.guardians.some((g) => !g.verified))) ||
        (savedView === 'intake' && s.newIntake) ||
        (savedView === 'unpaid' && !s.feeCleared) ||
        !['all', 'missing', 'intake', 'unpaid'].includes(savedView);

      return (
        matchesQuery &&
        matchesLevel &&
        matchesClass &&
        matchesStatus &&
        matchesGender &&
        matchesIntake &&
        matchesFee &&
        matchesPhoto &&
        matchesSaved
      );
    });
  }, [
    students,
    classes,
    search,
    levelFilter,
    classFilter,
    statusFilter,
    genderFilter,
    intakeYearFilter,
    feeClearedFilter,
    missingPhotoOnly,
    savedView,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedStudents = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, safePage, pageSize]);

  const duplicateMatches = useMemo(() => {
    const fn = firstName.trim().toLowerCase();
    const ln = lastName.trim().toLowerCase();
    const gp = gPhone.trim().toLowerCase();
    if (!fn && !ln && !gp) return [];
    return students.filter(
      (s) =>
        (fn && ln && s.firstName.toLowerCase() === fn && s.lastName.toLowerCase() === ln) ||
        (dob && fn && s.dob === dob && s.firstName.toLowerCase() === fn) ||
        (gp && s.guardians.some((g) => g.phone.toLowerCase() === gp))
    );
  }, [firstName, lastName, dob, gPhone, students]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      onToast('Please enter student first and last name.');
      return;
    }
    const cleanPhone = gPhone.trim();
    if (cleanPhone && !isValidGhanaPhone(cleanPhone) && !intlPhoneException) {
      onToast('Enter a valid Ghana phone (+233 / 02x / 05x) or enable International number exception.');
      return;
    }
    if (cleanPhone && !isValidGhanaPhone(cleanPhone) && intlPhoneException && !intlPhoneReason.trim()) {
      onToast('Record a reason for the international phone exception.');
      return;
    }
    const cls = classes.find((c) => c.id === newClassId);
    const student: StudentRecord = {
      id: `st-${Date.now()}`,
      admissionNo: `PENDING-${Date.now()}`,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      intakeYear: String(new Date().getFullYear()),
      gender,
      dob,
      classId: cls?.id ?? '',
      className: cls?.name ?? 'Unassigned',
      stream: cls?.stream ?? '-',
      status: 'Active',
      admissionDate: todayLabel(),
      address: 'Pending address verification',
      previousSchool: prevSchool.trim() || 'Direct Entry',
      newIntake: true,
      feeCleared: false,
      feeBilled: 0,
      feePaid: 0,
      attendanceRate: 0,
      presentDays: 0,
      lateDays: 0,
      absentDays: 0,
      termAverage: 0,
      classPosition: 'New',
      guardians: gName.trim()
        ? [
            {
              guardianId: `g-${Date.now()}`,
              name: gName.trim(),
              relationship: 'Guardian',
              phone: cleanPhone || 'Pending phone',
              verified: false,
              mayCollect: true,
              receivesAlerts: true,
              primaryContact: true,
            },
          ]
        : [],
      documents: [],
      notes: [],
      history: [
        {
          id: `h-${Date.now()}`,
          date: todayLabel(),
          actor: 'Headteacher',
          action: 'Enrolled',
          detail: `Assigned admission number (generated on save) (${cls?.name ?? 'Unassigned'})${
            intlPhoneException ? ` · Intl phone exception: ${intlPhoneReason}` : ''
          }`,
        },
      ],
    };
    onCreateStudent(student);
    setFirstName('');
    setLastName('');
    setGName('');
    setGPhone('');
    setIntlPhoneException(false);
    setIntlPhoneReason('');
    setPrevSchool('');
    setSubTab('list');
  };

  const promoCandidates = students.filter((s) => s.classId === promoSourceClass && s.status === 'Active');

  const openStudentProfile = (s: StudentRecord) => {
    setActiveStudentId(s.id);
    setEditFirstName(s.firstName);
    setEditLastName(s.lastName);
    setEditPreferredName(s.preferredName ?? '');
    setEditHouse(s.house ?? '');
    setEditNationality(s.nationality ?? 'Ghanaian');
    setEditDob(s.dob);
    setEditGender(s.gender);
    setEditPrevSchool(s.previousSchool);
    setEditAddress(s.address);
    setUnlinkTargetGuardianId(null);
    setUnlinkReason('');
    setPreviewDoc(null);
    setProfileTab('Details');
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation Segmented Rail */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E4E7EC] overflow-x-auto max-w-full">
          {(
            [
              { id: 'list', label: 'Student List' },
              { id: 'create-import', label: 'New & Excel Import' },
              { id: 'promotion-status', label: 'Promotion & Status' },
              {
                id: 'guardians',
                label: `Guardians & Links (${linkQueue.filter((l) => l.status === 'Pending').length})`,
              },
              {
                id: 'data-quality',
                label: 'Data Quality',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[34px] px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === tab.id
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#64748B] hover:bg-[#F3F4F8] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setSubTab('create-import')}
          className="h-9 px-4 rounded-lg bg-[#5B3DF5] hover:bg-[#4B2FE0] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          Enroll / Import
        </button>
      </div>

      {/* 1. STUDENT LIST */}
      {subTab === 'list' && (
        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E4E7EC]">
          {/* Hairline-divided Summary Counts Strip */}
          <div className="rounded-xl border border-[#E4E7EC] bg-[#FAFBFD] grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#ECEEF2] mb-5 tabular-nums overflow-hidden">
            <div className="px-4 py-3">
              <p className="text-[11.5px] text-[#64748B]">Total Students</p>
              <p className="mt-0.5 text-[18px] font-semibold text-[#0F172A]">{students.length}</p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11.5px] text-[#059669] font-medium">Active</p>
              <p className="mt-0.5 text-[18px] font-semibold text-[#0F172A]">
                {students.filter((s) => s.status === 'Active').length}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11.5px] text-[#B45309] font-medium">Missing Photo</p>
              <p className="mt-0.5 text-[18px] font-semibold text-[#0F172A]">
                {students.filter((s) => !s.photoUrl).length}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11.5px] text-[#DC2626] font-medium">Unverified Links</p>
              <p className="mt-0.5 text-[18px] font-semibold text-[#0F172A]">
                {students.filter((s) => s.guardians.some((g) => !g.verified)).length}
              </p>
            </div>
            <div className="px-4 py-3 col-span-2 sm:col-span-1">
              <p className="text-[11.5px] text-[#5B3DF5] font-medium">Showing</p>
              <p className="mt-0.5 text-[18px] font-semibold text-[#5B3DF5]">
                {filteredStudents.length} / {students.length}
              </p>
            </div>
          </div>

          {/* Saved Views + Search + Column Chooser */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Students' },
                  { id: 'missing', label: 'Missing Data' },
                  { id: 'intake', label: 'New Intake' },
                  { id: 'unpaid', label: 'Fees Outstanding' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setSavedView(v.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    savedView === v.id
                      ? 'bg-[#F1EFFD] text-[#5B3DF5]'
                      : 'bg-[#F4F5F8] text-[#4B5563] hover:bg-[#EAECEF]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
              {customViews.map((cv) => (
                <button
                  key={cv.id}
                  type="button"
                  onClick={() => {
                    setSavedView(cv.id);
                    setLevelFilter(cv.levelFilter);
                    setClassFilter(cv.classFilter);
                    setStatusFilter(cv.statusFilter);
                    setFeeClearedFilter(cv.feeClearedFilter);
                    setMissingPhotoOnly(cv.missingPhotoOnly);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    savedView === cv.id
                      ? 'bg-[#0D0C22] text-white'
                      : 'bg-[#EEF2FF] text-[#4F46E5]'
                  }`}
                >
                  {cv.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Name, admission #, guardian phone..."
                  className="pl-9 pr-3.5 py-2.5 sm:py-2 rounded-full bg-[#F4F5F8] text-[12.5px] text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C47FF] w-full sm:w-64"
                />
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                className="sm:hidden min-h-[38px] px-3.5 py-2 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12.5px] font-medium text-[#374151] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filters
              </button>

              <div className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setColMenuOpen((v) => !v)}
                  className="px-3.5 py-2 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12.5px] font-medium text-[#374151] cursor-pointer"
                >
                  Columns
                </button>
                {colMenuOpen && (
                  <div className="absolute right-0 mt-2 w-44 bg-white rounded-[16px] border border-[#E8EAF0] shadow-lg p-2.5 z-20 space-y-1.5">
                    {(
                      [
                        { key: 'stream', label: 'Stream' },
                        { key: 'guardian', label: 'Guardian' },
                        { key: 'attendance', label: 'Attendance' },
                        { key: 'fees', label: 'Fees (Read-Only)' },
                      ] as const
                    ).map((c) => (
                      <label key={c.key} className="flex items-center gap-2 text-[12px] text-[#374151] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showCols[c.key]}
                          onChange={() =>
                            setShowCols((prev) => ({ ...prev, [c.key]: !prev[c.key] }))
                          }
                        />
                        <span>{c.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  window.print();
                  onToast(`Prepared printable class list (${filteredStudents.length} students)`);
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12.5px] font-medium text-[#374151] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print List
              </button>
            </div>
          </div>

          {/* Filter Bar (Collapsible on Mobile, Always Open on Tablet+) */}
          <div
            className={`${
              filtersOpen ? 'grid' : 'hidden sm:grid'
            } grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-4 p-3 rounded-[14px] bg-[#F4F5F8]`}
          >
            <select
              aria-label="Filter by level"
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-[10px] bg-white border border-[#E2E4EC] text-[12.5px] text-[#111827]"
            >
              <option value="All">All Levels</option>
              {uniqueLevels.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by class"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-[10px] bg-white border border-[#E2E4EC] text-[12.5px] text-[#111827]"
            >
              <option value="All">All Classes</option>
              <option value="Unassigned">Unassigned Class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | StudentStatus);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-[10px] bg-white border border-[#E2E4EC] text-[12.5px] text-[#111827]"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
              <option value="Withdrawn">Withdrawn</option>
              <option value="Graduated">Graduated</option>
            </select>

            <select
              aria-label="Filter by gender"
              value={genderFilter}
              onChange={(e) => {
                setGenderFilter(e.target.value as 'All' | 'Female' | 'Male');
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-[10px] bg-white border border-[#E2E4EC] text-[12.5px] text-[#111827]"
            >
              <option value="All">All Genders</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
            </select>

            <select
              aria-label="Filter by intake year"
              value={intakeYearFilter}
              onChange={(e) => {
                setIntakeYearFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-[10px] bg-white border border-[#E2E4EC] text-[12.5px] text-[#111827] tabular-nums"
            >
              <option value="All">All Intake Years</option>
              {uniqueIntakeYears.map((yr) => (
                <option key={yr} value={yr}>
                  Intake {yr}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by fee clearance"
              value={feeClearedFilter}
              onChange={(e) => {
                setFeeClearedFilter(e.target.value as 'All' | 'Cleared' | 'Outstanding');
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-[10px] bg-white border border-[#E2E4EC] text-[12.5px] text-[#111827]"
            >
              <option value="All">Fee Status: All</option>
              <option value="Cleared">Fee Cleared</option>
              <option value="Outstanding">Balance Due</option>
            </select>

            <label className="sm:col-span-2 lg:col-span-2 flex items-center gap-2 px-3 py-1.5 rounded-[10px] bg-white border border-[#E2E4EC] text-[12px] text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={missingPhotoOnly}
                onChange={(e) => {
                  setMissingPhotoOnly(e.target.checked);
                  setCurrentPage(1);
                }}
              />
              <span>Missing Photo Only</span>
            </label>

            <div className="sm:col-span-4 lg:col-span-4 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                placeholder="Save current filters as view..."
                className="flex-1 min-w-[160px] px-3 py-1.5 rounded-[10px] bg-white border border-[#E2E4EC] text-[12px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newViewName.trim()) return;
                  const viewId = `view-${Date.now()}`;
                  setCustomViews((prev) => [
                    ...prev,
                    {
                      id: viewId,
                      label: newViewName.trim(),
                      levelFilter,
                      classFilter,
                      statusFilter,
                      feeClearedFilter,
                      missingPhotoOnly,
                    },
                  ]);
                  setSavedView(viewId);
                  setNewViewName('');
                  onToast(`Saved view "${newViewName.trim()}"`);
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
              >
                Save View
              </button>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="mb-3 px-4 py-2.5 rounded-[12px] bg-[#0D0C22] text-white flex flex-wrap items-center justify-between gap-3">
              <span className="text-[12.5px] font-medium tabular-nums">
                {selectedIds.length} selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onBulkUpdateClass(selectedIds, classes[0]?.id ?? 'c-7a');
                    setSelectedIds([]);
                  }}
                  className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[12px] cursor-pointer"
                >
                  Move to {classes[0]?.name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onBulkUpdateStatus(selectedIds, 'Active', 'Bulk status reinstatement');
                    setSelectedIds([]);
                  }}
                  className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[12px] cursor-pointer"
                >
                  Mark Active
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onBulkSendNotice) {
                      onBulkSendNotice(selectedIds);
                    } else {
                      onToast(`Queued notice for guardians of ${selectedIds.length} selected students`);
                    }
                    setSelectedIds([]);
                  }}
                  className="px-3 py-1 rounded-full bg-[#6C47FF] hover:bg-[#5B3DF5] text-[12px] cursor-pointer"
                >
                  Send Notice
                </button>
              </div>
            </div>
          )}

          {/* Touch-Friendly Mobile Card List (< md) */}
          <div className="md:hidden space-y-2.5">
            {paginatedStudents.map((s) => {
              const primaryG = s.guardians[0];
              const balance = s.feeBilled - s.feePaid;
              return (
                <div
                  key={`mobile-${s.id}`}
                  onClick={() => openStudentProfile(s)}
                  className="p-3.5 rounded-[16px] border border-[#ECEEF2] bg-white active:bg-[#F8F9FC] transition-colors space-y-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelect(s.id)}
                        className="mt-1 w-4 h-4 shrink-0"
                        aria-label={`Select ${s.firstName} ${s.lastName}`}
                      />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#111827] truncate">
                          {s.firstName} {s.lastName}
                        </p>
                        <p className="text-[11.5px] text-[#6B7280] tabular-nums">
                          {s.admissionNo} · {s.classId ? s.className : 'Unassigned'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                        STATUS_BADGE[s.status]
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F3F4F6] text-[12px] text-[#4B5563]">
                    <span className="truncate">
                      {primaryG ? `${primaryG.name} · ${primaryG.phone}` : 'Missing guardian'}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums shrink-0">
                      <span>Att: {s.attendanceRate}%</span>
                      <span className={balance === 0 ? 'text-[#059669] font-medium' : 'text-[#D97706] font-medium'}>
                        {balance === 0 ? 'Cleared' : `${formatCurrency(balance)} due`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop & Tablet Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F5F8] text-[12px] font-medium text-[#4B5563]">
                  <th className="py-2.5 px-3 rounded-l-[10px] w-8">
                    <input
                      type="checkbox"
                      checked={
                        paginatedStudents.length > 0 &&
                        paginatedStudents.every((s) => selectedIds.includes(s.id))
                      }
                      onChange={(e) =>
                        setSelectedIds(
                          e.target.checked ? paginatedStudents.map((s) => s.id) : []
                        )
                      }
                    />
                  </th>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Class</th>
                  {showCols.stream && <th className="py-2.5 px-3">Stream</th>}
                  {showCols.guardian && <th className="py-2.5 px-3">Primary Guardian</th>}
                  {showCols.attendance && <th className="py-2.5 px-3">Attendance</th>}
                  {showCols.fees && <th className="py-2.5 px-3">Fee Status</th>}
                  <th className="py-2.5 px-3 rounded-r-[10px] text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] text-[13px]">
                {paginatedStudents.map((s) => {
                  const primaryG = s.guardians[0];
                  const balance = s.feeBilled - s.feePaid;
                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-[#FAFBFD] transition-colors cursor-pointer"
                      onClick={() => openStudentProfile(s)}
                    >
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(s.id)}
                          onChange={() => toggleSelect(s.id)}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#111827]">
                          {s.firstName} {s.lastName}
                          {s.preferredName ? (
                            <span className="text-[11.5px] font-normal text-[#6B7280] ml-1">
                              ({s.preferredName})
                            </span>
                          ) : null}
                        </p>
                        <p className="text-[11.5px] text-[#6B7280] tabular-nums">{s.admissionNo}</p>
                      </td>
                      <td className="py-3 px-3 font-medium text-[#1F2937]">
                        {s.classId ? (
                          s.className
                        ) : (
                          <span className="text-[#E11D48]">Unassigned</span>
                        )}
                      </td>
                      {showCols.stream && <td className="py-3 px-3 text-[#6B7280]">{s.stream}</td>}
                      {showCols.guardian && (
                        <td className="py-3 px-3">
                          {primaryG ? (
                            <div>
                              <span className="text-[#111827]">{primaryG.name}</span>
                              <span className="block text-[11px] text-[#6B7280] tabular-nums">
                                {primaryG.phone} {!primaryG.verified && '· Unverified'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[12px] text-[#D97706] font-medium">
                              Missing guardian
                            </span>
                          )}
                        </td>
                      )}
                      {showCols.attendance && (
                        <td className="py-3 px-3 tabular-nums text-[#374151]">
                          {s.attendanceRate}%
                        </td>
                      )}
                      {showCols.fees && (
                        <td className="py-3 px-3 tabular-nums">
                          {balance === 0 ? (
                            <span className="text-[#059669] font-medium">Cleared</span>
                          ) : (
                            <span className="text-[#D97706] font-medium">
                              {formatCurrency(balance)} due
                            </span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-3 text-right">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                            STATUS_BADGE[s.status]
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="mt-4 pt-3 border-t border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#4B5563] tabular-nums">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              {([5, 10, 25] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setPageSize(sz);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-full font-medium cursor-pointer ${
                    pageSize === sz ? 'bg-[#0D0C22] text-white' : 'bg-[#F4F5F8] text-[#374151]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-full bg-[#F4F5F8] disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-full bg-[#F4F5F8] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2. CREATE & EXCEL IMPORT */}
      {subTab === 'create-import' && (
        <div className="space-y-4">
          {/* Interactive 4-Step Excel / CSV Student Import Wizard */}
          <StudentImportWizard
            classes={classes}
            existingStudents={students}
            onCommitImport={onImportStudents}
            onUndoImport={onUndoImport}
            onToast={onToast}
          />

          {/* Guided Single Student Enrollment Form */}
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h2 className="text-[16px] font-semibold text-[#111827]">Enroll Single Student</h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Live duplicate check on name, date of birth, and guardian phone.
            </p>

            {duplicateMatches.length > 0 && (
              <div className="mt-3 p-3 rounded-[12px] bg-[#FEF3C7] border border-[#FDE68A] text-[12px] text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Potential duplicate found:</p>
                  {duplicateMatches.map((m) => (
                    <p key={m.id}>
                      {m.firstName} {m.lastName} ({m.admissionNo}, DOB {m.dob})
                    </p>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleCreateStudentSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Kwesi"
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#6C47FF]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Mensah"
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#6C47FF]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'Female' | 'Male')}
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    Assign Class
                  </label>
                  <select
                    value={newClassId}
                    onChange={(e) => setNewClassId(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                  >
                    <option value="">Unassigned</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    Guardian Name
                  </label>
                  <input
                    type="text"
                    value={gName}
                    onChange={(e) => setGName(e.target.value)}
                    placeholder="Primary contact name"
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    Guardian Phone (Ghana Format)
                  </label>
                  <input
                    type="text"
                    value={gPhone}
                    onChange={(e) => setGPhone(e.target.value)}
                    placeholder="+233 24 510 8821"
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                  />
                  {gPhone.trim() && !isValidGhanaPhone(gPhone.trim()) && (
                    <p className="mt-1 text-[11px] text-[#D97706]">
                      Non-Ghana format detected. Enable International exception below if applicable.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    Previous School (Optional)
                  </label>
                  <input
                    type="text"
                    value={prevSchool}
                    onChange={(e) => setPrevSchool(e.target.value)}
                    placeholder="Previous school name"
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                  />
                </div>
              </div>

              {gPhone.trim() && !isValidGhanaPhone(gPhone.trim()) && (
                <div className="p-3 rounded-[12px] bg-[#FEF3C7]/70 border border-[#FDE68A] flex flex-col sm:flex-row sm:items-center gap-2.5 text-[12px]">
                  <label className="inline-flex items-center gap-2 font-medium text-[#92400E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={intlPhoneException}
                      onChange={(e) => setIntlPhoneException(e.target.checked)}
                    />
                    International number exception
                  </label>
                  {intlPhoneException && (
                    <input
                      type="text"
                      value={intlPhoneReason}
                      onChange={(e) => setIntlPhoneReason(e.target.value)}
                      placeholder="Country & reason (e.g. UK guardian roaming line)..."
                      className="flex-1 px-3 py-1.5 rounded-[8px] bg-white text-[12px]"
                    />
                  )}
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[13px] font-medium cursor-pointer"
                >
                  Create Student & Assign Admission #
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* 3. PROMOTION & STATUS CHANGES */}
      {subTab === 'promotion-status' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Year-End Class Promotion */}
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h2 className="text-[16px] font-semibold text-[#111827]">Year-End Class Promotion</h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Promote an entire class up, mark repeaters/leavers as exceptions, and preview before commit.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  From Class
                </label>
                <select
                  value={promoSourceClass}
                  onChange={(e) => {
                    setPromoSourceClass(e.target.value);
                    setPromoExceptions([]);
                  }}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Promote To
                </label>
                <select
                  value={promoTargetClass}
                  onChange={(e) => setPromoTargetClass(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-[#4B5563]">
                  Students in source class ({promoCandidates.length}) — Pass mark rule:{' '}
                  <strong className="tabular-nums text-[#111827]">{passMarkPercent}%</strong>
                </p>
                <span className="text-[11px] text-[#6B7280]">
                  Suggested guidance only (never auto-moved)
                </span>
              </div>
              {promoCandidates.length === 0 ? (
                <p className="text-[12px] text-[#9CA3AF] py-4">No active students in selected class.</p>
              ) : (
                promoCandidates.map((s) => {
                  const meetsPass = s.termAverage >= passMarkPercent || s.termAverage === 0;
                  return (
                    <label
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px] cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[#111827]">
                          {s.firstName} {s.lastName} ({s.admissionNo})
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium tabular-nums ${
                            meetsPass
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : 'bg-[#FFF1F2] text-[#E11D48]'
                          }`}
                        >
                          {s.termAverage}% ·{' '}
                          {meetsPass ? 'Suggest: Promote' : 'Suggest: Hold / Repeat (Below Pass)'}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[#6B7280]">
                        <input
                          type="checkbox"
                          checked={promoExceptions.includes(s.id)}
                          onChange={(e) =>
                            setPromoExceptions((prev) =>
                              e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)
                            )
                          }
                        />
                        Exception (Hold)
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPromoPreviewOpen((v) => !v)}
                className="px-4 py-2 rounded-full bg-[#F4F5F8] text-[12.5px] font-medium text-[#111827] cursor-pointer"
              >
                {promoPreviewOpen ? 'Hide Preview' : 'Preview Promotion'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const idsToMove = promoCandidates
                    .filter((s) => !promoExceptions.includes(s.id))
                    .map((s) => s.id);
                  if (idsToMove.length === 0) {
                    onToast('No students eligible after exceptions.');
                    return;
                  }
                  onBulkUpdateClass(idsToMove, promoTargetClass);
                  setPromoPreviewOpen(false);
                }}
                className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium cursor-pointer"
              >
                Commit Promotion
              </button>
            </div>

            {promoPreviewOpen && (
              <div className="mt-3 p-3 rounded-[12px] bg-[#F1EFFD] text-[12px] text-[#4C1D95]">
                Will promote {promoCandidates.length - promoExceptions.length} student(s);{' '}
                {promoExceptions.length} held as exception(s).
              </div>
            )}
          </section>

          {/* Status Changes */}
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h2 className="text-[16px] font-semibold text-[#111827]">Student Status Changes</h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Suspend, withdraw, graduate, or reinstate with effective date, reason, and audit history.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Select Student
                </label>
                <select
                  value={statusTargetId}
                  onChange={(e) => setStatusTargetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.firstName} {s.lastName} ({s.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    New Status
                  </label>
                  <select
                    value={statusNextState}
                    onChange={(e) => setStatusNextState(e.target.value as StudentStatus)}
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                  >
                    <option value="Active">Reinstate (Active)</option>
                    <option value="Suspended">Suspend</option>
                    <option value="Withdrawn">Withdraw</option>
                    <option value="Graduated">Graduate</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                    Effective Date
                  </label>
                  <input
                    type="date"
                    value={statusDate}
                    onChange={(e) => setStatusDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Recorded Reason (Required)
                </label>
                <textarea
                  rows={2}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Reason for status change (logged in student history & audit log)..."
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#6C47FF]"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStatusLetterOpen(true)}
                  className="px-3.5 py-2 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12px] font-medium text-[#374151] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Generate Letter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!statusReason.trim()) {
                      onToast('Please record a reason for the status change.');
                      return;
                    }
                    onBulkUpdateStatus([statusTargetId], statusNextState, `${statusReason.trim()} (${statusDate})`);
                    setStatusReason('');
                  }}
                  className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium cursor-pointer"
                >
                  Apply Status Change
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 4. GUARDIANS & LINK VERIFICATION */}
      {subTab === 'guardians' && (
        <div className="space-y-4">
          {/* Link Verification Queue */}
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#111827]">
                  Guardian Link Verification Queue
                </h2>
                <p className="text-[12px] text-[#6B7280] mt-0.5">
                  Links are never made automatically. Compare supplied student DOB & details before approval.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {linkQueue.map((req) => (
                <div
                  key={req.id}
                  className="rounded-[16px] border border-[#ECEEF2] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#111827]">
                        {req.guardianName}
                      </span>
                      <span className="text-[12px] text-[#6B7280] tabular-nums">
                        {req.guardianPhone}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          req.status === 'Pending'
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : req.status === 'Approved'
                            ? 'bg-[#ECFDF5] text-[#059669]'
                            : 'bg-[#FFF1F2] text-[#E11D48]'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#374151] mt-1">
                      Requesting link to <strong>{req.requestedStudent}</strong> ({req.admissionNo}) as{' '}
                      <strong>{req.relationship}</strong>
                    </p>
                    <p className="text-[12px] text-[#059669] mt-1 tabular-nums">
                      Supplied DOB: {req.suppliedDob} · Record DOB: {req.actualDob} (Exact Match)
                    </p>
                  </div>

                  {req.status === 'Pending' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={rejectReasonMap[req.id] ?? ''}
                        onChange={(e) =>
                          setRejectReasonMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Reject reason (if rejecting)"
                        className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12px] w-48"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onVerifyLink(req.id, false, rejectReasonMap[req.id] || 'Details mismatch')
                        }
                        className="px-3.5 py-1.5 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[12px] font-medium cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => onVerifyLink(req.id, true)}
                        className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Verify & Link
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Guardian List & Contact Repair */}
            <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-[15px] font-semibold text-[#111827]">
                  Guardian Directory & Contact Repair
                </h3>
                <input
                  type="text"
                  value={guardianSearch}
                  onChange={(e) => setGuardianSearch(e.target.value)}
                  placeholder="Search name or phone..."
                  className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12px] w-44"
                />
              </div>

              <div className="divide-y divide-[#F3F4F6]">
                {guardians
                  .filter(
                    (g) =>
                      g.name.toLowerCase().includes(guardianSearch.toLowerCase()) ||
                      g.phone.includes(guardianSearch)
                  )
                  .map((g) => (
                    <div key={g.id} className="py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveGuardianId(g.id);
                            setGuardianModalPhone(g.phone);
                            setGuardianModalReason('');
                            setGuardianModalIntl(false);
                          }}
                          className="text-left group cursor-pointer"
                        >
                          <p className="text-[13px] font-semibold text-[#111827] group-hover:text-[#6C47FF]">
                            {g.name}
                          </p>
                          <p className="text-[11.5px] text-[#6B7280] tabular-nums">
                            {g.phone} · Children: {g.childrenNames.join(', ')}
                          </p>
                        </button>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                              g.appStatus === 'Active'
                                ? 'bg-[#ECFDF5] text-[#059669]'
                                : g.appStatus === 'Invited'
                                ? 'bg-[#EEF2FF] text-[#4F46E5]'
                                : 'bg-[#F4F5F8] text-[#4B5563]'
                            }`}
                          >
                            App: {g.appStatus}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveGuardianId(g.id);
                              setGuardianModalPhone(g.phone);
                              setGuardianModalReason('');
                              setGuardianModalIntl(false);
                            }}
                            className="px-2.5 py-0.5 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[11px] font-medium cursor-pointer"
                          >
                            Profile
                          </button>
                        </div>
                      </div>

                      {g.contactIssue && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] text-[#E11D48] font-medium">
                            {g.contactIssue}
                          </span>
                          <input
                            type="text"
                            value={repairDrafts[g.id] ?? ''}
                            onChange={(e) =>
                              setRepairDrafts((prev) => ({ ...prev, [g.id]: e.target.value }))
                            }
                            placeholder="+233 24 ..."
                            className="px-2.5 py-1 rounded-[8px] bg-[#F4F5F8] text-[11.5px] w-36 tabular-nums"
                          />
                          <label className="inline-flex items-center gap-1 text-[11px] text-[#4B5563] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(repairIntlException[g.id])}
                              onChange={(e) =>
                                setRepairIntlException((prev) => ({
                                  ...prev,
                                  [g.id]: e.target.checked,
                                }))
                              }
                            />
                            Intl
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPhone = repairDrafts[g.id]?.trim();
                              if (!nextPhone) return;
                              if (!isValidGhanaPhone(nextPhone) && !repairIntlException[g.id]) {
                                onToast('Use valid Ghana format (+233 / 02x / 05x) or check Intl exception.');
                                return;
                              }
                              onRepairGuardianPhone(
                                g.id,
                                nextPhone,
                                repairIntlException[g.id] ? 'International phone exception' : 'Contact repair'
                              );
                              setRepairDrafts((prev) => ({ ...prev, [g.id]: '' }));
                            }}
                            className="px-2.5 py-1 rounded-full bg-[#0D0C22] text-white text-[11px] font-medium cursor-pointer"
                          >
                            Update
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </section>

            {/* Collector Authorisations */}
            <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
              <h3 className="text-[15px] font-semibold text-[#111827]">
                Authorized Gate Collectors
              </h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5 mb-3">
                Verified adults permitted to collect students, with valid window dates.
              </p>

              <div className="space-y-2.5">
                {collectors.map((col) => (
                  <div
                    key={col.id}
                    className="rounded-[14px] border border-[#ECEEF2] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[12px] font-semibold flex items-center justify-center shrink-0">
                        {col.photoInitials}
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-[#111827]">
                          {col.collectorName} ({col.relationship})
                        </p>
                        <p className="text-[11.5px] text-[#6B7280] tabular-nums">
                          Collects: {col.studentName} · Valid {col.validFrom} to {col.validTo}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleCollector(col.id)}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-medium cursor-pointer ${
                        col.active
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#F4F5F8] text-[#6B7280]'
                      }`}
                    >
                      {col.active ? 'Authorized' : 'Revoked'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* 5. DATA QUALITY */}
      {subTab === 'data-quality' && (
        <DataQualityView
          students={students}
          classes={classes}
          guardians={guardians}
          onAssignClass={(studentId, classId) => onBulkUpdateClass([studentId], classId)}
          onQuickLinkGuardian={onQuickLinkGuardian}
          onVerifyExistingGuardian={onVerifyExistingGuardian}
          onMergeDuplicate={onMergeDuplicate}
          onRenewDocument={onRenewDocument}
          onRequestDocReupload={onRequestDocReupload}
        />
      )}

      {/* STUDENT PROFILE MODAL (8 TABS) */}
      {activeStudent && (
        <div
          className="fixed inset-0 z-50 bg-[#0D0C22]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveStudentId(null)}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E8EAF0] shadow-2xl p-4 sm:p-6 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#F3F4F6]">
              <div className="flex items-center gap-3.5">
                {activeStudent.photoUrl ? (
                  <img
                    src={activeStudent.photoUrl}
                    alt={`${activeStudent.firstName} ${activeStudent.lastName}`}
                    className="w-12 h-12 rounded-full object-cover border border-[#E8EAF0]"
                  />
                ) : (
                  <span className="w-12 h-12 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[15px] font-semibold flex items-center justify-center">
                    {activeStudent.firstName[0]}
                    {activeStudent.lastName[0]}
                  </span>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[18px] font-semibold text-[#111827]">
                      {activeStudent.firstName} {activeStudent.lastName}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        STATUS_BADGE[activeStudent.status]
                      }`}
                    >
                      {activeStudent.status}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-[#6B7280] tabular-nums">
                    {activeStudent.admissionNo} · {activeStudent.className} ({activeStudent.stream})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveStudentId(null)}
                className="w-8 h-8 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 8 Profile Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-3 border-b border-[#F3F4F6]">
              {(
                [
                  'Details',
                  'Guardians',
                  'Academics',
                  'Attendance',
                  'Fees',
                  'Documents',
                  'Notes',
                  'History',
                ] as const
              ).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setProfileTab(tab)}
                  className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                    profileTab === tab
                      ? 'bg-[#0D0C22] text-white'
                      : 'bg-[#F4F5F8] text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="mt-4">
              {profileTab === 'Details' && (
                <div className="space-y-4">
                  {/* Photo upload + Admission metadata */}
                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {activeStudent.photoUrl ? (
                        <img
                          src={activeStudent.photoUrl}
                          alt={`${activeStudent.firstName} ${activeStudent.lastName}`}
                          className="w-12 h-12 rounded-full object-cover border border-[#E8EAF0]"
                        />
                      ) : (
                        <span className="w-12 h-12 rounded-full bg-white text-[#5B3DF5] text-[14px] font-semibold flex items-center justify-center border border-[#E2E4EC]">
                          {activeStudent.firstName[0]}
                          {activeStudent.lastName[0]}
                        </span>
                      )}
                      <div>
                        <p className="text-[12.5px] font-semibold text-[#111827]">
                          Student ID Photo & Admission Record
                        </p>
                        <p className="text-[11.5px] text-[#6B7280] tabular-nums">
                          {activeStudent.admissionNo} · Admitted {activeStudent.admissionDate}
                        </p>
                      </div>
                    </div>
                    <label className="px-3.5 py-1.5 rounded-full bg-white border border-[#E2E4EC] hover:bg-[#FAFBFD] text-[12px] font-medium text-[#111827] inline-flex items-center gap-1.5 cursor-pointer">
                      <Camera className="w-3.5 h-3.5 text-[#6C47FF]" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              onUpdateStudent(
                                { ...activeStudent, photoUrl: reader.result },
                                `Uploaded new student photo (${file.name})`
                              );
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>

                  {/* Editable fields with field-level diff logging */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        First Name
                      </label>
                      <input
                        type="text"
                        value={editFirstName}
                        onChange={(e) => setEditFirstName(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        Last Name
                      </label>
                      <input
                        type="text"
                        value={editLastName}
                        onChange={(e) => setEditLastName(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        Preferred Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={editPreferredName}
                        onChange={(e) => setEditPreferredName(e.target.value)}
                        placeholder="e.g. Ami"
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        School House
                      </label>
                      <input
                        type="text"
                        value={editHouse}
                        onChange={(e) => setEditHouse(e.target.value)}
                        placeholder="e.g. Sapphire House"
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        Nationality
                      </label>
                      <input
                        type="text"
                        value={editNationality}
                        onChange={(e) => setEditNationality(e.target.value)}
                        placeholder="e.g. Ghanaian"
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        value={editDob}
                        onChange={(e) => setEditDob(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        Gender
                      </label>
                      <select
                        value={editGender}
                        onChange={(e) => setEditGender(e.target.value as 'Female' | 'Male')}
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                      >
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        Previous School
                      </label>
                      <input
                        type="text"
                        value={editPrevSchool}
                        onChange={(e) => setEditPrevSchool(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                        Residential Address
                      </label>
                      <input
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11.5px] text-[#6B7280]">
                      Every edited field writes an explicit old → new entry in Student History.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const diffs: string[] = [];
                        if (editFirstName.trim() !== activeStudent.firstName) {
                          diffs.push(`First Name: "${activeStudent.firstName}" -> "${editFirstName.trim()}"`);
                        }
                        if (editLastName.trim() !== activeStudent.lastName) {
                          diffs.push(`Last Name: "${activeStudent.lastName}" -> "${editLastName.trim()}"`);
                        }
                        if (editPreferredName.trim() !== (activeStudent.preferredName ?? '')) {
                          diffs.push(`Preferred Name: "${activeStudent.preferredName ?? ''}" -> "${editPreferredName.trim()}"`);
                        }
                        if (editHouse.trim() !== (activeStudent.house ?? '')) {
                          diffs.push(`House: "${activeStudent.house ?? ''}" -> "${editHouse.trim()}"`);
                        }
                        if (editNationality.trim() !== (activeStudent.nationality ?? '')) {
                          diffs.push(`Nationality: "${activeStudent.nationality ?? ''}" -> "${editNationality.trim()}"`);
                        }
                        if (editDob !== activeStudent.dob) {
                          diffs.push(`DOB: "${activeStudent.dob}" -> "${editDob}"`);
                        }
                        if (editGender !== activeStudent.gender) {
                          diffs.push(`Gender: "${activeStudent.gender}" -> "${editGender}"`);
                        }
                        if (editPrevSchool.trim() !== activeStudent.previousSchool) {
                          diffs.push(
                            `Previous School: "${activeStudent.previousSchool}" -> "${editPrevSchool.trim()}"`
                          );
                        }
                        if (editAddress.trim() !== activeStudent.address) {
                          diffs.push(`Address: "${activeStudent.address}" -> "${editAddress.trim()}"`);
                        }
                        if (diffs.length === 0) {
                          onToast('No profile detail changes detected.');
                          return;
                        }
                        onUpdateStudent(
                          {
                            ...activeStudent,
                            firstName: editFirstName.trim() || activeStudent.firstName,
                            lastName: editLastName.trim() || activeStudent.lastName,
                            preferredName: editPreferredName.trim() || undefined,
                            house: editHouse.trim() || undefined,
                            nationality: editNationality.trim() || undefined,
                            dob: editDob || activeStudent.dob,
                            gender: editGender,
                            previousSchool: editPrevSchool.trim() || activeStudent.previousSchool,
                            address: editAddress.trim() || activeStudent.address,
                          },
                          diffs.join('; ')
                        );
                      }}
                      className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium cursor-pointer"
                    >
                      Save Detail Changes
                    </button>
                  </div>
                </div>
              )}

              {profileTab === 'Guardians' && (
                <div className="space-y-3">
                  {/* Inline Link Existing Guardian */}
                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F8] flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select guardian to link"
                      value={linkExistingGuardianId}
                      onChange={(e) => setLinkExistingGuardianId(e.target.value)}
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-[8px] bg-white text-[12px]"
                    >
                      {guardians.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.phone})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Relationship"
                      value={linkRelationship}
                      onChange={(e) => setLinkRelationship(e.target.value)}
                      className="px-3 py-1.5 rounded-[8px] bg-white text-[12px]"
                    >
                      <option value="Mother">Mother</option>
                      <option value="Father">Father</option>
                      <option value="Guardian">Guardian</option>
                      <option value="Uncle / Aunt">Uncle / Aunt</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (!linkExistingGuardianId) return;
                        onQuickLinkGuardian(activeStudent.id, linkExistingGuardianId, linkRelationship);
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Link Guardian
                    </button>
                  </div>

                  {activeStudent.guardians.length === 0 ? (
                    <p className="text-[13px] text-[#D97706] py-6 text-center">
                      No guardians linked yet. Use the Link Guardian selector above or verify a request.
                    </p>
                  ) : (
                    activeStudent.guardians.map((g) => (
                      <div
                        key={g.guardianId}
                        className="p-3.5 rounded-[14px] border border-[#ECEEF2] space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[13.5px] font-semibold text-[#111827]">
                              {g.name} ({g.relationship})
                            </p>
                            <p className="text-[12px] text-[#6B7280] tabular-nums">{g.phone}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-medium ${
                                g.verified
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : 'bg-[#FEF3C7] text-[#B45309]'
                              }`}
                            >
                              {g.verified ? 'Verified' : 'Unverified'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = activeStudent.guardians.map((item) =>
                                  item.guardianId === g.guardianId
                                    ? { ...item, receivesAlerts: !item.receivesAlerts }
                                    : item
                                );
                                onUpdateStudent(
                                  { ...activeStudent, guardians: updated },
                                  `Toggled SMS/App alerts for ${g.name}`
                                );
                              }}
                              className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-[#374151] cursor-pointer"
                            >
                              {g.receivesAlerts ? 'Receives Alerts' : 'Alerts Off'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = activeStudent.guardians.map((item) =>
                                  item.guardianId === g.guardianId
                                    ? { ...item, mayCollect: !item.mayCollect }
                                    : item
                                );
                                onUpdateStudent(
                                  { ...activeStudent, guardians: updated },
                                  `Toggled collector permission for ${g.name}`
                                );
                              }}
                              className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-[#374151] cursor-pointer"
                            >
                              {g.mayCollect ? 'May Collect' : 'Cannot Collect'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUnlinkTargetGuardianId(
                                  unlinkTargetGuardianId === g.guardianId ? null : g.guardianId
                                );
                                setUnlinkReason('');
                              }}
                              className="px-2.5 py-0.5 rounded-full bg-[#FFF1F2] text-[#E11D48] font-medium cursor-pointer"
                            >
                              Unlink
                            </button>
                          </div>
                        </div>

                        {unlinkTargetGuardianId === g.guardianId && (
                          <div className="p-2.5 rounded-[10px] bg-[#FFF1F2]/60 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={unlinkReason}
                              onChange={(e) => setUnlinkReason(e.target.value)}
                              placeholder="Required reason for unlinking guardian (MFA required)..."
                              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-[8px] bg-white text-[12px]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (unlinkReason.trim().length < 5) {
                                  onToast('Enter a recorded reason (5+ chars) to unlink.');
                                  return;
                                }
                                onUnlinkGuardian(activeStudent.id, g.guardianId, unlinkReason.trim());
                                setUnlinkTargetGuardianId(null);
                                setUnlinkReason('');
                              }}
                              className="px-3 py-1.5 rounded-full bg-[#E11D48] text-white text-[11.5px] font-medium cursor-pointer"
                            >
                              Confirm Unlink (MFA)
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {profileTab === 'Academics' && (() => {
                const selectedTerm =
                  acadTerms?.find((t) => t.id === acadTermId) ?? acadTerms?.[acadTerms.length - 1] ?? null;
                const reportStatusLabel =
                  selectedTerm?.reportStatus === 'published'
                    ? 'Published & Archived'
                    : selectedTerm?.reportStatus === 'approved'
                    ? 'Approved'
                    : selectedTerm?.reportStatus === 'draft'
                    ? 'Draft'
                    : selectedTerm?.locked
                    ? 'Term Closed'
                    : 'Pending Term Lock';
                return (
                  <div className="space-y-4">
                    {acadTerms === null ? (
                      <p className="text-[12.5px] text-[#6B7280]">Loading academic records…</p>
                    ) : acadTerms.length === 0 ? (
                      <p className="text-[12.5px] text-[#6B7280]">
                        No marked assessments recorded for this student yet.
                      </p>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[12.5px] font-medium text-[#4B5563]">
                            Academic Term History
                          </span>
                          <select
                            value={selectedTerm?.id ?? ''}
                            onChange={(e) => setAcadTermId(e.target.value)}
                            className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12px] font-medium"
                          >
                            {acadTerms.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                                {t.locked ? ' (Closed)' : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="p-4 rounded-[14px] bg-[#F4F5F8]">
                            <p className="text-[11.5px] text-[#6B7280]">
                              {selectedTerm?.name ?? 'Term'} Average
                            </p>
                            <p className="mt-1 text-[24px] font-semibold text-[#111827] tabular-nums">
                              {selectedTerm ? `${selectedTerm.averagePct}%` : '—'}
                            </p>
                          </div>
                          <div className="p-4 rounded-[14px] bg-[#F4F5F8]">
                            <p className="text-[11.5px] text-[#6B7280]">Class Position</p>
                            <p className="mt-1 text-[24px] font-semibold text-[#111827] tabular-nums">
                              {activeStudent.classPosition}
                            </p>
                          </div>
                          <div className="p-4 rounded-[14px] bg-[#F4F5F8]">
                            <p className="text-[11.5px] text-[#6B7280]">Report Card Status</p>
                            <p className="mt-2 text-[13px] font-medium text-[#6C47FF]">
                              {reportStatusLabel}
                            </p>
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-[12.5px]">
                            <thead>
                              <tr className="bg-[#F4F5F8] text-[#4B5563]">
                                <th className="py-2 px-3 rounded-l-[8px]">Subject</th>
                                <th className="py-2 px-3">Assessments</th>
                                <th className="py-2 px-3">Average</th>
                                <th className="py-2 px-3">Grade</th>
                                <th className="py-2 px-3 rounded-r-[8px]">Remark</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F3F4F6] tabular-nums">
                              {(selectedTerm?.subjects ?? []).map((sub) => (
                                <tr key={sub.subjectName}>
                                  <td className="py-2.5 px-3 font-semibold text-[#111827]">
                                    {sub.subjectName}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    {sub.assessments
                                      .map((a) => `${a.name}: ${a.scoreText}/${a.maxText}`)
                                      .join(' · ') || `${sub.assessmentCount} entered`}
                                  </td>
                                  <td className="py-2.5 px-3 font-semibold text-[#6C47FF]">
                                    {sub.averagePct}%
                                  </td>
                                  <td className="py-2.5 px-3">{sub.grade ?? '—'}</td>
                                  <td className="py-2.5 px-3 text-[#4B5563]">{sub.remark ?? '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {profileTab === 'Attendance' && (() => {
                const days = (attDays ?? []).map((d) => ({
                  dayNum: d.date,
                  dow: d.dow,
                  state:
                    d.status === 'present'
                      ? ('Present' as const)
                      : d.status === 'late'
                      ? ('Late' as const)
                      : d.status === 'absent' || d.status === 'excused'
                      ? ('Absent' as const)
                      : ('None' as const),
                }));
                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-[14px] bg-[#F4F5F8]">
                        <p className="text-[11.5px] text-[#6B7280]">Attendance Rate</p>
                        <p className="mt-1 text-[22px] font-semibold text-[#111827] tabular-nums">
                          {activeStudent.attendanceRate}%
                        </p>
                      </div>
                      <div className="p-3.5 rounded-[14px] bg-[#ECFDF5]">
                        <p className="text-[11.5px] text-[#059669]">Present Days</p>
                        <p className="mt-1 text-[22px] font-semibold text-[#059669] tabular-nums">
                          {activeStudent.presentDays}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-[14px] bg-[#FEF3C7]">
                        <p className="text-[11.5px] text-[#B45309]">Late Days</p>
                        <p className="mt-1 text-[22px] font-semibold text-[#B45309] tabular-nums">
                          {activeStudent.lateDays}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-[14px] bg-[#FFF1F2]">
                        <p className="text-[11.5px] text-[#E11D48]">Absent Days</p>
                        <p className="mt-1 text-[22px] font-semibold text-[#E11D48] tabular-nums">
                          {activeStudent.absentDays}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 rounded-[14px] border border-[#ECEEF2]">
                      <div className="flex items-center justify-between mb-2.5">
                        <p className="text-[13px] font-semibold text-[#111827]">
                          Recent 20 School Days Calendar
                        </p>
                        <div className="flex items-center gap-3 text-[11px] text-[#6B7280]">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Present
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Late
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" /> Absent
                          </span>
                        </div>
                      </div>
                      {attDays === null ? (
                        <p className="text-[12px] text-[#6B7280]">Loading attendance records…</p>
                      ) : days.length === 0 ? (
                        <p className="text-[12px] text-[#6B7280]">No school days recorded yet.</p>
                      ) : (
                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                          {days.map((d) => (
                            <div
                              key={d.dayNum}
                              title={`${d.dow} ${d.dayNum}: ${d.state === 'None' ? 'No record' : d.state}`}
                              className={`py-2 rounded-[8px] text-center text-[11.5px] font-medium tabular-nums ${
                                d.state === 'Present'
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : d.state === 'Late'
                                  ? 'bg-[#FEF3C7] text-[#B45309]'
                                  : d.state === 'Absent'
                                  ? 'bg-[#FFF1F2] text-[#E11D48]'
                                  : 'bg-[#F4F5F8] text-[#9CA3AF]'
                              }`}
                            >
                              {d.dow} {String(d.dayNum).slice(8)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 rounded-[14px] bg-[#F4F5F8] text-[12px] text-[#374151] space-y-1">
                      <p className="font-semibold text-[#111827]">Recorded Reasons & Patterns</p>
                      <p>
                        {activeStudent.absentDays === 0 && activeStudent.lateDays === 0
                          ? 'No absences or late arrivals recorded.'
                          : `${activeStudent.absentDays} recorded absence(s); ${activeStudent.lateDays} late arrival(s) this period.`}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {profileTab === 'Fees' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-[12px] bg-[#F4F5F8] flex items-center gap-2 text-[12px] text-[#4B5563]">
                    <Lock className="w-4 h-4 text-[#6B7280]" />
                    <span>
                      Read-only view. Recording or verifying fee payments requires the Accountant role.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-[14px] border border-[#ECEEF2]">
                      <p className="text-[11.5px] text-[#6B7280]">Term Billed</p>
                      <p className="mt-1 text-[20px] font-semibold tabular-nums">
                        {formatCurrency(activeStudent.feeBilled)}
                      </p>
                    </div>
                    <div className="p-4 rounded-[14px] border border-[#ECEEF2]">
                      <p className="text-[11.5px] text-[#6B7280]">Paid</p>
                      <p className="mt-1 text-[20px] font-semibold text-[#059669] tabular-nums">
                        {formatCurrency(activeStudent.feePaid)}
                      </p>
                    </div>
                    <div className="p-4 rounded-[14px] border border-[#ECEEF2]">
                      <p className="text-[11.5px] text-[#6B7280]">Outstanding</p>
                      <p className="mt-1 text-[20px] font-semibold text-[#D97706] tabular-nums">
                        {formatCurrency(activeStudent.feeBilled - activeStudent.feePaid)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {profileTab === 'Documents' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={newDocTitle}
                      onChange={(e) => setNewDocTitle(e.target.value)}
                      placeholder="Document title..."
                      className="sm:col-span-4 px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
                    />
                    <select
                      value={newDocType}
                      onChange={(e) => setNewDocType(e.target.value as StudentDocument['type'])}
                      className="sm:col-span-3 px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
                    >
                      <option value="Birth Record">Birth Record</option>
                      <option value="Previous Report">Previous Report</option>
                      <option value="Medical Form">Medical Form</option>
                      <option value="Transfer Letter">Transfer Letter</option>
                    </select>
                    <input
                      type="date"
                      value={newDocExpiry}
                      onChange={(e) => setNewDocExpiry(e.target.value)}
                      title="Optional expiry date"
                      className="sm:col-span-2 px-2.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[12px] tabular-nums"
                    />
                    <select
                      value={newDocVis}
                      onChange={(e) =>
                        setNewDocVis(e.target.value as StudentDocument['visibility'])
                      }
                      className="sm:col-span-3 px-2.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[12px]"
                    >
                      <option value="Admin Only">Admin Only</option>
                      <option value="Teachers & Admin">Teachers & Admin</option>
                      <option value="Parents & Staff">Parents & Staff</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="px-3 py-1.5 rounded-[10px] bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12px] font-medium text-[#374151] inline-flex items-center gap-2 cursor-pointer">
                      <FileText className="w-3.5 h-3.5 text-[#5B3DF5]" />
                      <span>{newDocFile ? newDocFile.name : 'Attach PDF / Image (optional)'}</span>
                      <input
                        type="file"
                        accept=".pdf,image/jpeg,image/png"
                        className="hidden"
                        onChange={(e) => setNewDocFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newDocTitle.trim()) return;
                        const doc: StudentDocument = {
                          id: `doc-${Date.now()}`,
                          title: newDocTitle.trim(),
                          type: newDocType,
                          uploadedAt: todayLabel(),
                          expiryDate: newDocExpiry || undefined,
                          visibility: newDocVis,
                          ...(newDocFile ? { file: newDocFile } : {}),
                        };
                        onUpdateStudent(
                          { ...activeStudent, documents: [...activeStudent.documents, doc] },
                          `Uploaded document "${doc.title}" (${doc.visibility}${
                            doc.expiryDate ? `, expires ${doc.expiryDate}` : ''
                          })`
                        );
                        setNewDocTitle('');
                        setNewDocExpiry('');
                        setNewDocFile(null);
                      }}
                      className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
                    >
                      Add Document
                    </button>
                  </div>

                  {activeStudent.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3 rounded-[12px] border border-[#ECEEF2] flex flex-wrap items-center justify-between gap-2 text-[12.5px]"
                    >
                      <div>
                        <p className="font-medium text-[#111827]">{doc.title}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          {doc.type} · Uploaded {doc.uploadedAt}{' '}
                          {doc.expiryDate ? `· Expires ${doc.expiryDate}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-[11px] text-[#4B5563]">
                          {doc.visibility}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="px-2.5 py-1 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          Preview
                        </button>
                      </div>
                    </div>
                  ))}

                  {previewDoc && (
                    <div className="p-4 rounded-[14px] border border-[#6C47FF]/30 bg-[#FAF9FF] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold text-[#111827]">
                          Document Preview: {previewDoc.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(null)}
                          className="text-[11.5px] text-[#6B7280] hover:text-[#111827] cursor-pointer"
                        >
                          Close Preview
                        </button>
                      </div>
                      <p className="text-[12px] text-[#4B5563]">
                        Type: <strong>{previewDoc.type}</strong> · Visibility:{' '}
                        <strong>{previewDoc.visibility}</strong> · Uploaded {previewDoc.uploadedAt}
                        {previewDoc.expiryDate ? ` · Expires ${previewDoc.expiryDate}` : ''}
                      </p>
                      <div className="p-3 rounded-[10px] bg-white border border-[#E8EAF0] text-[12px] text-[#374151] flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {previewDoc.storagePath
                            ? `Stored file for ${activeStudent.firstName} ${activeStudent.lastName} (${activeStudent.admissionNo}).`
                            : `Registry metadata entry for ${activeStudent.firstName} ${activeStudent.lastName} (${activeStudent.admissionNo}) — no file attached.`}
                        </span>
                        {previewDoc.storagePath && (
                          <button
                            type="button"
                            onClick={() => {
                              void getSignedDocumentUrl(previewDoc.storagePath!)
                                .then((url) => window.open(url, '_blank', 'noopener,noreferrer'))
                                .catch((err) =>
                                  onToast(err instanceof Error ? err.message : 'Unable to open document')
                                );
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
                          >
                            Open / Download File
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {profileTab === 'Notes' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      placeholder="Add staff note..."
                      className="flex-1 px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
                    />
                    <select
                      value={newNoteVis}
                      onChange={(e) =>
                        setNewNoteVis(
                          e.target.value as 'Admin Only' | 'Class Teacher & Admin' | 'All Staff'
                        )
                      }
                      className="px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
                    >
                      <option value="Admin Only">Admin Only</option>
                      <option value="Class Teacher & Admin">Class Teacher & Admin</option>
                      <option value="All Staff">All Staff</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newNoteText.trim()) return;
                        onUpdateStudent(
                          {
                            ...activeStudent,
                            notes: [
                              {
                                id: `n-${Date.now()}`,
                                author: 'Headteacher',
                                date: todayLabel(),
                                visibility: newNoteVis,
                                content: newNoteText.trim(),
                              },
                              ...activeStudent.notes,
                            ],
                          },
                          `Added staff note (${newNoteVis})`
                        );
                        setNewNoteText('');
                      }}
                      className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
                    >
                      Save Note
                    </button>
                  </div>
                  {activeStudent.notes.map((n) => (
                    <div key={n.id} className="p-3 rounded-[12px] bg-[#F4F5F8] text-[12.5px]">
                      <p className="text-[#111827]">{n.content}</p>
                      <p className="text-[11px] text-[#6B7280] mt-1">
                        {n.author} · {n.date} · {n.visibility}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {profileTab === 'History' && (
                <div className="space-y-2">
                  {activeStudent.history.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-[12px] border border-[#ECEEF2] flex items-center justify-between gap-3 text-[12.5px]"
                    >
                      <div>
                        <p className="font-medium text-[#111827]">
                          {h.action}: {h.detail}
                        </p>
                        <p className="text-[11px] text-[#6B7280]">By {h.actor}</p>
                      </div>
                      <span className="text-[11.5px] text-[#6B7280] tabular-nums shrink-0">
                        {h.date}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FORMAL STATUS ACTION LETTER MODAL */}
      {statusLetterOpen && (() => {
        const target = students.find((s) => s.id === statusTargetId) ?? students[0];
        if (!target) return null;
        const letterText = [
          (schoolName ?? 'School').toUpperCase(),
          'Official Administrative Notice',
          '--------------------------------------------------',
          `Date: ${statusDate}`,
          `Reference: STATUS/${target.admissionNo}/${statusNextState.toUpperCase()}`,
          '',
          `STUDENT STATUS NOTICE: ${statusNextState.toUpperCase()}`,
          '',
          `Student Name: ${target.firstName} ${target.lastName}`,
          `Admission No: ${target.admissionNo}`,
          `Current Class: ${target.className} (${target.stream})`,
          `Effective Date: ${statusDate}`,
          `New Status: ${statusNextState}`,
          '',
          `Recorded Reason: ${statusReason.trim() || 'Administrative status review completed by the Headteacher.'}`,
          '',
          'Signed,',
          'Headteacher / Whole-School Administrator',
          schoolName ?? 'School',
        ].join('\n');

        return (
          <div
            className="fixed inset-0 z-50 bg-[#0D0C22]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setStatusLetterOpen(false)}
          >
            <div
              className="w-full max-w-xl bg-white rounded-[24px] border border-[#E8EAF0] shadow-2xl p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#111827]">
                    Official Status Action Letter
                  </h3>
                  <p className="text-[12px] text-[#6B7280]">
                    Ready to print or download for parent/guardian signature.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStatusLetterOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 rounded-[16px] bg-[#FAFBFD] border border-[#ECEEF2] space-y-2 text-[13px] text-[#1F2937]">
                <p className="text-[14px] font-semibold text-[#111827]">
                  {(schoolName ?? 'School').toUpperCase()}
                </p>
                <p className="text-[11.5px] text-[#6B7280] tabular-nums">
                  Ref: STATUS/{target.admissionNo}/{statusNextState.toUpperCase()} · Date:{' '}
                  {statusDate}
                </p>
                <hr className="border-[#ECEEF2] my-2" />
                <p>
                  <strong>Student:</strong> {target.firstName} {target.lastName} ({target.admissionNo})
                </p>
                <p>
                  <strong>Action:</strong> Status updated to{' '}
                  <span className="font-semibold text-[#6C47FF]">{statusNextState}</span> effective{' '}
                  {statusDate}
                </p>
                <p>
                  <strong>Recorded Reason:</strong>{' '}
                  {statusReason.trim() || 'Administrative status review completed by the Headteacher.'}
                </p>
                <p className="pt-3 text-[12px] text-[#4B5563]">
                  Issued by Office of the Headteacher
                </p>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([letterText], { type: 'text/plain;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `status-letter-${target.admissionNo}.txt`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                    onToast(`Downloaded status letter for ${target.firstName} ${target.lastName}`);
                  }}
                  className="px-4 py-2 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12.5px] font-medium text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Letter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.print();
                    onToast('Opened print dialog for status letter');
                  }}
                  className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Letter
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* GUARDIAN PROFILE & PHONE CHANGE MODAL (MFA + REASON) */}
      {activeGuardian && (
        <div
          className="fixed inset-0 z-50 bg-[#0D0C22]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveGuardianId(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E8EAF0] shadow-2xl p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F3F4F6]">
              <div>
                <h3 className="text-[17px] font-semibold text-[#111827]">
                  {activeGuardian.name}
                </h3>
                <p className="text-[12px] text-[#6B7280] tabular-nums">
                  {activeGuardian.email} · App: {activeGuardian.appStatus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveGuardianId(null)}
                className="w-8 h-8 rounded-full bg-[#F4F5F8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-[14px] bg-[#F4F5F8] space-y-1 text-[12.5px]">
              <p className="font-semibold text-[#111827]">
                Linked Students ({activeGuardian.childrenNames.length})
              </p>
              <p className="text-[#4B5563]">{activeGuardian.childrenNames.join(', ')}</p>
              <p className="text-[11.5px] text-[#059669] inline-flex items-center gap-1 pt-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Receives SMS &amp; In-App notifications · Authorized Gate Collector
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-[13px] font-semibold text-[#111827]">
                Change Guardian Phone Number (MFA Required)
              </p>
              <input
                type="text"
                value={guardianModalPhone}
                onChange={(e) => setGuardianModalPhone(e.target.value)}
                placeholder="+233 24 510 8821"
                className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
              />
              <label className="inline-flex items-center gap-2 text-[12px] text-[#4B5563] cursor-pointer">
                <input
                  type="checkbox"
                  checked={guardianModalIntl}
                  onChange={(e) => setGuardianModalIntl(e.target.checked)}
                />
                Allow international phone number exception
              </label>
              <input
                type="text"
                value={guardianModalReason}
                onChange={(e) => setGuardianModalReason(e.target.value)}
                placeholder="Required reason (e.g. Verified SIM replacement with ID)..."
                className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveGuardianId(null)}
                  className="px-4 py-2 rounded-full bg-[#F4F5F8] text-[12.5px] font-medium cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextPhone = guardianModalPhone.trim();
                    if (!nextPhone) return;
                    if (!isValidGhanaPhone(nextPhone) && !guardianModalIntl) {
                      onToast('Enter a valid Ghana number (+233 / 02x / 05x) or enable international exception.');
                      return;
                    }
                    if (guardianModalReason.trim().length < 5) {
                      onToast('Provide a recorded reason (5+ chars) for phone change.');
                      return;
                    }
                    onRepairGuardianPhone(activeGuardian.id, nextPhone, guardianModalReason.trim());
                    setActiveGuardianId(null);
                  }}
                  className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium cursor-pointer"
                >
                  Save Phone Change (MFA)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
