import React from 'react';
import { Clock, ArrowRight, Bell, Calendar } from 'lucide-react';
import type { SchoolEventItem, SchoolNotice, TeacherTask } from '../types/teacher';
import type { NavPageKey } from './SidebarNav';

interface MyTasksViewProps {
  tasks: TeacherTask[];
  notices: SchoolNotice[];
  events: SchoolEventItem[];
  onSelectClassSubject?: (classSubjectId: string) => void;
  onNavigate: (page: NavPageKey) => void;
}

export const MyTasksView: React.FC<MyTasksViewProps> = ({
  tasks,
  notices,
  events,
  onSelectClassSubject,
  onNavigate,
}) => {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-semibold text-neutral-950 tracking-[-0.02em] leading-tight">
          My Tasks &amp; Deadlines
        </h1>
        <p className="text-[13px] text-neutral-500 mt-1">
          Live action items derived from your assigned classes, mark sheets, registers, and school
          calendar. Tasks clear automatically as you complete them.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
          <h2 className="text-[16px] font-semibold text-neutral-950">
            Active Queue ({tasks.length})
          </h2>

          {tasks.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-neutral-500">
              All clear — no pending marks, registers, or deadlines right now.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {tasks.map((task) => (
                <div key={task.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-neutral-950">{task.title}</div>
                    <p className="text-[12.5px] text-neutral-500 mt-0.5">{task.subtitle}</p>
                    <div className="flex items-center gap-2 mt-2 text-[11.5px] tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-neutral-400" />
                      <span
                        className={
                          task.overdue ? 'text-rose-600 font-semibold' : 'text-neutral-500'
                        }
                      >
                        {task.deadline}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (task.classSubjectId && onSelectClassSubject) {
                        onSelectClassSubject(task.classSubjectId);
                      }
                      onNavigate(task.targetPage);
                    }}
                    className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 text-white text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-neutral-950 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-neutral-500" />
                <span>School Calendar</span>
              </h2>
            </div>

            {events.length === 0 ? (
              <p className="text-[12.5px] text-neutral-400 py-4 text-center">
                No upcoming school events scheduled.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {events.map((ev) => (
                  <div key={ev.id} className="py-3">
                    <div className="flex items-center justify-between text-[11px] text-neutral-400">
                      <span className="font-semibold text-neutral-700">{ev.eventDate}</span>
                      <span className="capitalize">{ev.eventType}</span>
                    </div>
                    <div className="text-[13.5px] font-semibold text-neutral-950 mt-0.5">
                      {ev.title}
                    </div>
                    {ev.description && (
                      <p className="text-[12px] text-neutral-500 mt-0.5">{ev.description}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-neutral-950 flex items-center gap-2">
                <Bell className="w-4 h-4 text-neutral-500" />
                <span>Staff Notices</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('noticeboard')}
                className="text-[12px] font-medium text-neutral-500 hover:text-black cursor-pointer"
              >
                All notices →
              </button>
            </div>

            {notices.length === 0 ? (
              <p className="text-[12.5px] text-neutral-400 py-4 text-center">
                No staff notices posted yet.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {notices.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-3">
                    <div className="text-[13.5px] font-semibold text-neutral-950">{n.title}</div>
                    <p className="text-[12px] text-neutral-600 mt-0.5 line-clamp-2">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
