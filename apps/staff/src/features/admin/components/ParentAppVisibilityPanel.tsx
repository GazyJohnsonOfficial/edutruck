/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useState } from 'react';
import {
  Award,
  CalendarCheck,
  DollarSign,
  Eye,
  EyeOff,
  MessageSquareText,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import {
  formatCurrency,
  type SchoolSettingsState,
  type StudentRecord,
} from '../data/schoolData';

interface ParentAppVisibilityPanelProps {
  draft: SchoolSettingsState;
  students: StudentRecord[];
  onChangeDraft: (next: SchoolSettingsState) => void;
  onSaveRealTime: (next: SchoolSettingsState, summary: string) => void;
}

type VisibilityKey =
  | 'parentSeesAttendance'
  | 'parentSeesBalances'
  | 'parentSeesPositions'
  | 'parentSeesRemarks';

interface VisibilityOptionSpec {
  key: VisibilityKey;
  title: string;
  description: string;
  impactNote: string;
  icon: typeof CalendarCheck;
}

const VISIBILITY_OPTIONS: VisibilityOptionSpec[] = [
  {
    key: 'parentSeesAttendance',
    title: 'Student Attendance & Daily Alerts',
    description: 'Show daily check-in status, term attendance %, and present/late/absent counts.',
    impactNote: 'Includes automated late & absence alerts outside quiet hours.',
    icon: CalendarCheck,
  },
  {
    key: 'parentSeesBalances',
    title: 'Fee Balances & Statements (Read-Only)',
    description: 'Display current term bill, payments posted by Accountant, and remaining balance.',
    impactNote: 'Read-only display; guardians cannot modify invoices or receipts.',
    icon: DollarSign,
  },
  {
    key: 'parentSeesPositions',
    title: 'Term & Class Positions',
    description: 'Show student class ranking (e.g. 2nd of 34) alongside overall term average.',
    impactNote: 'When off, parents only see subject scores and grades without rank.',
    icon: Award,
  },
  {
    key: 'parentSeesRemarks',
    title: 'Conduct & Headteacher Remarks',
    description: 'Display class teacher conduct notes and end-of-term headteacher remarks.',
    impactNote: 'Applies to both mobile app feeds and published report card PDFs.',
    icon: MessageSquareText,
  },
];

export function ParentAppVisibilityPanel({
  draft,
  students,
  onChangeDraft,
  onSaveRealTime,
}: ParentAppVisibilityPanelProps) {
  const [liveSync, setLiveSync] = useState(true);
  const [previewStudentId, setPreviewStudentId] = useState<string>(students[0]?.id ?? '');

  const previewStudent =
    students.find((s) => s.id === previewStudentId) ?? students[0] ?? null;

  const handleToggle = (key: VisibilityKey, label: string) => {
    const nextVal = !draft[key];
    const next: SchoolSettingsState = { ...draft, [key]: nextVal };
    onChangeDraft(next);
    if (liveSync) {
      onSaveRealTime(
        next,
        `${nextVal ? 'Enabled' : 'Disabled'} parent mobile visibility for "${label}"`
      );
    }
  };

  const applyPreset = (allVisible: boolean) => {
    const next: SchoolSettingsState = {
      ...draft,
      parentSeesAttendance: allVisible,
      parentSeesBalances: allVisible,
      parentSeesPositions: allVisible,
      parentSeesRemarks: allVisible,
    };
    onChangeDraft(next);
    if (liveSync) {
      onSaveRealTime(
        next,
        allVisible
          ? 'Set Parent App visibility preset: Show All Modules'
          : 'Set Parent App visibility preset: Minimal (Grades Only)'
      );
    }
  };

  const visibleCount = [
    draft.parentSeesAttendance,
    draft.parentSeesBalances,
    draft.parentSeesPositions,
    draft.parentSeesRemarks,
  ].filter(Boolean).length;

  const previewBalance = previewStudent
    ? Math.max(0, previewStudent.feeBilled - previewStudent.feePaid)
    : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left: Visibility Switches & Notification Guardrails */}
      <div className="xl:col-span-7 space-y-4">
        <div className="p-4 rounded-[16px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[13.5px] font-semibold text-[#111827]">
                Parent &amp; Guardian Mobile App Visibility
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] text-[11px] font-medium tabular-nums">
                {visibleCount}/4 Visible
              </span>
            </div>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Control what parents and verified guardians see in real time across the mobile app.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E2E4EC] text-[12px] font-medium text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={liveSync}
              onChange={(e) => setLiveSync(e.target.checked)}
            />
            <span>Real-Time Auto-Sync</span>
          </label>
        </div>

        {/* Preset Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[#6B7280]">Quick Policy Presets:</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyPreset(true)}
              className="px-3 py-1.5 rounded-full bg-[#F1EFFD] hover:bg-[#E5E0FC] text-[#5B3DF5] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Show All (Recommended)
            </button>
            <button
              type="button"
              onClick={() => applyPreset(false)}
              className="px-3 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#374151] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Minimal (Hide All 4)
            </button>
          </div>
        </div>

        {/* 4 Core Real-Time Visibility Toggles */}
        <div className="space-y-2.5">
          {VISIBILITY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const enabled = draft[opt.key];
            return (
              <div
                key={opt.key}
                className={`p-4 rounded-[16px] border transition-colors flex items-start justify-between gap-4 ${
                  enabled
                    ? 'border-[#E2E4EC] bg-white'
                    : 'border-[#ECEEF2] bg-[#FAFBFD]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5 ${
                      enabled
                        ? 'bg-[#F1EFFD] text-[#5B3DF5]'
                        : 'bg-[#EAECEF] text-[#6B7280]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-[#111827]">
                        {opt.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                          enabled
                            ? 'bg-[#ECFDF5] text-[#059669]'
                            : 'bg-[#F4F5F8] text-[#6B7280]'
                        }`}
                      >
                        {enabled ? 'Visible to Parents' : 'Hidden'}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#4B5563] mt-0.5">{opt.description}</p>
                    <p className="text-[11px] text-[#9CA3AF] mt-1">{opt.impactNote}</p>
                  </div>
                </div>

                {/* Accessible Pill Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Toggle ${opt.title}`}
                  onClick={() => handleToggle(opt.key, opt.title)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#6C47FF] focus:ring-offset-1 ${
                    enabled ? 'bg-[#6C47FF]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        {/* Messaging Guardrails */}
        <div className="p-4 rounded-[16px] border border-[#ECEEF2] space-y-3">
          <p className="text-[13px] font-semibold text-[#111827]">
            App Messaging &amp; SMS Guardrails
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Quiet Hours (No Non-Urgent Push/SMS)
              </label>
              <input
                type="text"
                value={draft.quietHours}
                onChange={(e) => onChangeDraft({ ...draft, quietHours: e.target.value })}
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                SMS Sender ID
              </label>
              <input
                type="text"
                value={draft.smsSenderName}
                onChange={(e) => onChangeDraft({ ...draft, smsSenderName: e.target.value })}
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => applyPreset(true)}
              className="text-[12px] font-medium text-[#6B7280] hover:text-[#111827] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Visibility Defaults
            </button>
            <button
              type="button"
              onClick={() =>
                onSaveRealTime(
                  draft,
                  `Saved Parent App visibility & messaging settings (Quiet Hours: ${draft.quietHours})`
                )
              }
              className="px-5 py-2 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[12.5px] font-medium cursor-pointer"
            >
              {liveSync ? 'Save Messaging Guardrails' : 'Apply All Changes'}
            </button>
          </div>
        </div>
      </div>

      {/* Right: Live Mobile App Preview */}
      <div className="xl:col-span-5">
        <div className="rounded-[22px] bg-[#F4F5F8] p-4 border border-[#E8EAF0]">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#6C47FF]" />
              <span className="text-[12.5px] font-semibold text-[#111827]">
                Live Parent Mobile App Preview
              </span>
            </div>
            {students.length > 0 && (
              <select
                aria-label="Preview student in mobile app"
                value={previewStudent?.id ?? ''}
                onChange={(e) => setPreviewStudentId(e.target.value)}
                className="px-2.5 py-1 rounded-full bg-white border border-[#E2E4EC] text-[11.5px] font-medium text-[#111827]"
              >
                {students.slice(0, 5).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Phone Frame */}
          <div className="mx-auto max-w-[330px] rounded-[28px] border-[5px] border-[#0D0C22] bg-white shadow-sm overflow-hidden">
            {/* App Top Bar */}
            <div className="px-4 py-3 bg-[#0D0C22] text-white flex items-center justify-between">
              <div>
                <p className="text-[10.5px] text-white/70">Scholaris Parent Portal</p>
                <p className="text-[13.5px] font-semibold">
                  {previewStudent
                    ? `${previewStudent.firstName} ${previewStudent.lastName}`
                    : 'Amara Kofi'}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10.5px] font-medium">
                {previewStudent?.className ?? 'Grade 7A'}
              </span>
            </div>

            <div className="p-3.5 space-y-2.5 bg-[#FAFBFD] text-[12px]">
              {/* Term Academic Summary (Always visible, Position conditionally visible) */}
              <div className="p-3 rounded-[14px] bg-white border border-[#ECEEF2]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#6B7280]">Term 1 Academic Summary</span>
                  {draft.parentSeesPositions ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[10.5px] font-semibold tabular-nums">
                      Rank: {previewStudent?.classPosition || '2nd of 34'}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-[#F4F5F8] text-[#9CA3AF] text-[10px] inline-flex items-center gap-1">
                      <EyeOff className="w-2.5 h-2.5" />
                      Rank Hidden
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[20px] font-semibold text-[#111827] tabular-nums">
                  {previewStudent && previewStudent.termAverage > 0
                    ? `${previewStudent.termAverage}%`
                    : '88.4%'}
                </p>
              </div>

              {/* Attendance Card */}
              <div className="p-3 rounded-[14px] bg-white border border-[#ECEEF2]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#6B7280]">Attendance</span>
                  <CalendarCheck className="w-3.5 h-3.5 text-[#6C47FF]" />
                </div>
                {draft.parentSeesAttendance ? (
                  <div className="mt-1 flex items-baseline justify-between tabular-nums">
                    <span className="text-[15px] font-semibold text-[#059669]">
                      {previewStudent?.attendanceRate ?? 97.5}%
                    </span>
                    <span className="text-[11px] text-[#6B7280]">
                      {previewStudent?.presentDays ?? 58} Present · {previewStudent?.lateDays ?? 1} Late
                    </span>
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-[#9CA3AF] italic flex items-center gap-1">
                    <EyeOff className="w-3 h-3" />
                    Attendance hidden by school policy
                  </p>
                )}
              </div>

              {/* Fee Balance Card */}
              <div className="p-3 rounded-[14px] bg-white border border-[#ECEEF2]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#6B7280]">Fee Balance</span>
                  <DollarSign className="w-3.5 h-3.5 text-[#6C47FF]" />
                </div>
                {draft.parentSeesBalances ? (
                  <div className="mt-1 flex items-baseline justify-between tabular-nums">
                    <span
                      className={`text-[15px] font-semibold ${
                        previewBalance === 0 ? 'text-[#059669]' : 'text-[#D97706]'
                      }`}
                    >
                      {previewBalance === 0 ? 'Cleared' : `${formatCurrency(previewBalance)} due`}
                    </span>
                    <span className="text-[11px] text-[#6B7280]">
                      Paid {formatCurrency(previewStudent?.feePaid ?? 2400)} /{' '}
                      {formatCurrency(previewStudent?.feeBilled ?? 2400)}
                    </span>
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-[#9CA3AF] italic flex items-center gap-1">
                    <EyeOff className="w-3 h-3" />
                    Fee balances hidden in mobile app
                  </p>
                )}
              </div>

              {/* Conduct & Headteacher Remarks */}
              <div className="p-3 rounded-[14px] bg-white border border-[#ECEEF2]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#6B7280]">
                    Conduct &amp; Remarks
                  </span>
                  <MessageSquareText className="w-3.5 h-3.5 text-[#6C47FF]" />
                </div>
                {draft.parentSeesRemarks ? (
                  <p className="mt-1 text-[11.5px] text-[#374151] leading-relaxed">
                    {previewStudent?.notes?.[0]?.content ??
                      'Commendable diligence and positive conduct in class activities.'}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-[#9CA3AF] italic flex items-center gap-1">
                    <EyeOff className="w-3 h-3" />
                    Conduct &amp; remarks hidden by school policy
                  </p>
                )}
              </div>

              <p className="text-center text-[10px] text-[#9CA3AF] pt-1 tabular-nums">
                SMS Sender: {draft.smsSenderName} · Quiet: {draft.quietHours}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
