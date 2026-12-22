import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { HrWorkspaceFeed } from '@edutrack/api-client';
import type { HrNavTab } from './HrShell';

function formatMoney(pesewas: number): string {
  return `GH₵ ${(pesewas / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const HrDashboard: React.FC<{
  feed: HrWorkspaceFeed;
  onNavigate: (tab: HrNavTab) => void;
  onExportCsv: () => void;
}> = ({ feed, onNavigate, onExportCsv }) => {
  const [scopeFilter, setScopeFilter] = useState<'today' | 'week' | 'month'>('month');

  const firstName = feed.profile.fullName.trim().split(/\s+/)[0] || 'HR';
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    const sal = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    return `${sal}, ${firstName}`;
  }, [firstName]);

  const stats = useMemo(() => {
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const today = now.toISOString().slice(0, 10);

    const activeStaff = feed.staff.filter((s) => s.status === 'active').length;
    const pendingLeaves = feed.leaveRequests.filter((l) => l.status === 'pending').length;
    const expiringDocs = feed.documents.filter(
      (d) => d.expiresOn && d.expiresOn <= in30Days,
    ).length;
    const pendingChanges = feed.detailChangeRequests.filter((d) => d.status === 'pending').length;
    const latestRun = feed.payrollRuns[0] ?? null;

    const appraisalsDone = feed.appraisals.filter((a) => a.status === 'completed').length;
    const appraisalRate =
      feed.appraisals.length > 0 ? Math.round((appraisalsDone / feed.appraisals.length) * 100) : 0;

    const deptCounts = new Map<string, number>();
    for (const s of feed.staff) {
      const dept = s.department || 'Not assigned yet';
      deptCounts.set(dept, (deptCounts.get(dept) ?? 0) + 1);
    }
    const departments = Array.from(deptCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const staffCompleteCount = feed.staff.filter(
      (s) => s.employeeNo && s.department && s.jobTitle,
    ).length;
    const compliancePct =
      feed.staff.length > 0 ? Math.round((staffCompleteCount / feed.staff.length) * 100) : 0;

    const todayAttendance = feed.staffAttendance.filter((a) => a.date === today).length;

    return {
      activeStaff,
      pendingLeaves,
      expiringDocs,
      pendingChanges,
      latestRun,
      appraisalsDone,
      appraisalRate,
      departments,
      compliancePct,
      todayAttendance,
    };
  }, [feed]);

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-4 sm:px-5 py-4">
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em] leading-tight">
            {greeting}
          </h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">
            Manage staff records, track daily attendance, approve time off, and run monthly payroll
            in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-100 border border-slate-200 p-0.5 text-[12px] font-medium">
            {(['today', 'week', 'month'] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setScopeFilter(sc)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  scopeFilter === sc
                    ? 'bg-[#1e3a5f] text-white font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {sc === 'today' ? 'Today' : sc === 'week' ? '7 Days' : 'This Month'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-[12px] font-semibold text-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#1e3a5f]" />
            <span>Download Staff List</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('payroll')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white text-[12px] font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Run Payroll</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-600">Completed Staff Files</span>
            <span className="w-7 h-7 rounded-lg bg-slate-100 text-[#1e3a5f] flex items-center justify-center">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-[24px] font-bold text-slate-950 tracking-tight tabular-nums leading-none">
            {stats.compliancePct}%
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1e3a5f] transition-all"
                style={{ width: `${Math.max(stats.compliancePct, 4)}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Staff with job title, ID, and department filled in ({feed.documents.length} uploaded
              files)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('directory')}
          className="text-left bg-white hover:border-[#1e3a5f]/40 rounded-2xl border border-slate-200 p-4 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-600">Active Staff</span>
            <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-[24px] font-bold text-slate-950 tracking-tight tabular-nums leading-none">
            {stats.activeStaff}
          </div>
          <p className="text-[11px] text-slate-500">
            Across {stats.departments.length} team(s) · {stats.pendingChanges} profile update
            request(s)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('leave')}
          className="text-left bg-white hover:border-[#1e3a5f]/40 rounded-2xl border border-slate-200 p-4 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-600">Leave Requests</span>
            <span className="w-7 h-7 rounded-lg bg-slate-100 text-[#1e3a5f] flex items-center justify-center">
              <Calendar className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-[24px] font-bold text-slate-950 tracking-tight tabular-nums leading-none">
            {stats.pendingLeaves}
          </div>
          <p className="text-[11px] text-slate-500">
            Waiting approval · {feed.holidays.length} school holiday(s) · {stats.todayAttendance}{' '}
            checked in today
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('payroll')}
          className="text-left bg-white hover:border-[#1e3a5f]/40 rounded-2xl border border-slate-200 p-4 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-600">Latest Payroll Run</span>
            <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Award className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-[22px] font-bold text-slate-950 tracking-tight tabular-nums truncate leading-none">
            {feed.profile.compensationUnlocked
              ? stats.latestRun
                ? formatMoney(stats.latestRun.totalPesewas)
                : 'No Runs Yet'
              : 'Protected'}
          </div>
          <p className="text-[11px] text-slate-500">
            {feed.payrollRuns.length} run(s) · {feed.payslips.length} payslip(s) sent ·{' '}
            {stats.appraisalRate}% reviewed
          </p>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        <div className="md:col-span-7 xl:col-span-8 flex flex-col gap-4">
          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-slate-950">Staff by Department</h2>
                <p className="text-xs text-slate-500">
                  Shows how many staff members are assigned to each department
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
                {feed.staff.length} Total
              </span>
            </div>

            <div className="space-y-2.5">
              {stats.departments.map((d) => {
                const pct = Math.round((d.count / Math.max(feed.staff.length, 1)) * 100);
                return (
                  <div key={d.name} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium text-slate-800">
                      <span>{d.name}</span>
                      <span className="tabular-nums text-slate-600">
                        {d.count} staff ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1e3a5f]"
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="flex-1 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-slate-950">Your School Staff List</h2>
                <p className="text-xs text-slate-500">
                  Everyone currently active at {feed.school.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('directory')}
                className="text-xs font-semibold text-[#1e3a5f] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Open Directory ({feed.staff.length})</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="pb-2 pr-3 font-medium">Name</th>
                    <th className="pb-2 px-3 font-medium">Role</th>
                    <th className="pb-2 px-3 font-medium">Department</th>
                    <th className="pb-2 pl-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {feed.staff.slice(0, 6).map((st) => (
                    <tr key={st.membershipId}>
                      <td className="py-2 pr-3 font-medium text-slate-950 whitespace-nowrap">
                        {st.fullName}
                      </td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{st.roleNames}</td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                        {st.department || 'Not assigned yet'}
                      </td>
                      <td className="py-2 pl-3 text-right whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[#1e3a5f] text-[10.5px] font-semibold capitalize">
                          {st.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="md:col-span-5 xl:col-span-4 flex flex-col gap-4">
          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[14.5px] font-semibold text-slate-950">
                  Upcoming Leave &amp; Holidays
                </h2>
                <p className="text-[11px] text-slate-500">
                  Recent requests &amp; scheduled school breaks
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('leave')}
                className="text-xs font-semibold text-[#1e3a5f] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            {feed.leaveRequests.length === 0 && feed.holidays.length === 0 ? (
              <p className="py-3 text-xs text-slate-500 bg-slate-50 rounded-xl px-3 border border-dashed border-slate-200">
                No time-off requests or public holidays scheduled yet.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {feed.leaveRequests.slice(0, 3).map((lr) => (
                  <div
                    key={lr.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium text-slate-900">
                      {lr.staffName} · {lr.leaveTypeName}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold capitalize shrink-0">
                      {lr.status}
                    </span>
                  </div>
                ))}
                {feed.holidays.slice(0, 2).map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-slate-900 truncate">{h.name}</span>
                    <span className="text-[#1e3a5f] font-mono text-[10.5px] shrink-0">
                      {h.holidayDate}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="flex-1 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2">
            <div>
              <h2 className="text-[14.5px] font-semibold text-slate-950">Quick Tasks</h2>
              <p className="text-[11px] text-slate-500">Jump straight to common daily HR tasks</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('directory')}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-900 transition-colors cursor-pointer"
            >
              <span>Edit Staff Roles, Contracts &amp; Pay</span>
              <Users className="w-4 h-4 text-[#1e3a5f]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-900 transition-colors cursor-pointer"
            >
              <span>Upload Contracts &amp; Check Expiring Files ({stats.expiringDocs})</span>
              <FileText className="w-4 h-4 text-[#1e3a5f]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-900 transition-colors cursor-pointer"
            >
              <span>Mark Daily Staff Attendance</span>
              <Calendar className="w-4 h-4 text-[#1e3a5f]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('appraisals')}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-900 transition-colors cursor-pointer"
            >
              <span>
                Staff Reviews ({stats.appraisalsDone}/{feed.appraisals.length}) &amp; Training
              </span>
              <Award className="w-4 h-4 text-[#1e3a5f]" />
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
