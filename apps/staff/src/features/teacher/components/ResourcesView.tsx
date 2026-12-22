import React, { useState } from 'react';
import { FolderOpen, FileText, BookOpen, Calendar, Plus, Trash2 } from 'lucide-react';
import {
  teacherCreateResource,
  teacherDeleteResource,
  type TeachingResourceItem,
} from '@edutrack/api-client';
import type { AssessmentDef, ClassAssignment } from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';
import { formatAppError } from '../utils/portalLogic';

interface ResourcesViewProps {
  schoolId: string;
  assignment: ClassAssignment | null;
  assessments: AssessmentDef[];
  resources: TeachingResourceItem[];
  onMutated: () => Promise<unknown> | void;
  onNotify: (msg: string) => void;
}

export const ResourcesView: React.FC<ResourcesViewProps> = ({
  schoolId,
  assignment,
  assessments,
  resources,
  onMutated,
  onNotify,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'note' | 'assignment' | 'lesson_plan'>(
    'all',
  );
  const [kind, setKind] = useState<'note' | 'assignment' | 'lesson_plan'>('note');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [feedsAssessment, setFeedsAssessment] = useState('');
  const [shareParents, setShareParents] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!assignment) {
    return (
      <EmptyStateCard
        icon={<FolderOpen className="w-5 h-5" />}
        title="No teaching assignment yet"
        description="Once you are assigned to a class and subject, you can publish worksheets, assignments, and lesson plans here."
      />
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await teacherCreateResource({
        schoolId,
        classSubjectId: assignment.classSubjectId,
        kind,
        title: title.trim(),
        description: description.trim(),
        dueDate: kind === 'assignment' && dueDate ? dueDate : null,
        sharedWithParents: kind !== 'lesson_plan' && shareParents,
        feedsAssessment: kind === 'assignment' && feedsAssessment ? feedsAssessment : null,
      });
      setTitle('');
      setDescription('');
      setDueDate('');
      setFeedsAssessment('');
      await onMutated();
      onNotify(`Saved ${kind.replace('_', ' ')} for ${assignment.className}.`);
    } catch (err) {
      setErrorMsg(formatAppError(err, 'Could not create teaching resource.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (resourceId: string) => {
    setErrorMsg(null);
    try {
      await teacherDeleteResource(schoolId, resourceId);
      await onMutated();
      onNotify('Teaching resource removed.');
    } catch (err) {
      setErrorMsg(formatAppError(err, 'Could not delete resource.'));
    }
  };

  const filtered = resources.filter((item) =>
    filterKind === 'all' ? true : item.kind === filterKind,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-neutral-950 tracking-[-0.02em] leading-tight">
            Class Resources & Homework
          </h1>
          <p className="text-[13px] text-neutral-500 mt-0.5">
            {assignment.className} · {assignment.subjectName}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[12.5px] font-medium">
          {[
            { id: 'all', label: `All (${resources.length})` },
            { id: 'note', label: 'Class Notes' },
            { id: 'assignment', label: 'Assignments' },
            { id: 'lesson_plan', label: 'Lesson Plans' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterKind(tab.id as typeof filterKind)}
              className={`px-3.5 py-2 rounded-full transition-colors cursor-pointer ${
                filterKind === tab.id
                  ? 'bg-black text-white font-semibold'
                  : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <InlineAlertBanner tone="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-3">
          {filtered.length === 0 ? (
            <EmptyStateCard
              icon={<FolderOpen className="w-5 h-5" />}
              title="No teaching resources yet"
              description="Add a worksheet, homework assignment, or lesson plan using the form."
            />
          ) : (
            filtered.map((it) => (
              <div
                key={it.id}
                className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-[12px] bg-[#f5f6f7] flex items-center justify-center text-neutral-800 shrink-0">
                      {it.kind === 'assignment' ? (
                        <Calendar className="w-4 h-4" />
                      ) : it.kind === 'lesson_plan' ? (
                        <BookOpen className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h2 className="text-[14.5px] font-semibold text-neutral-950">{it.title}</h2>
                      <div className="text-[11.5px] text-neutral-500 mt-0.5">
                        {it.dueDate
                          ? `Due ${it.dueDate}`
                          : new Date(it.createdAt).toLocaleDateString()}
                        {it.feedsAssessment ? ` · Feeds ${it.feedsAssessment}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        it.sharedWithParents
                          ? 'bg-[#22a028] text-white'
                          : 'bg-[#f5f6f7] text-neutral-600'
                      }`}
                    >
                      {it.sharedWithParents ? 'Shared with Parents' : 'Staff / Admin Only'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(it.id)}
                      className="p-1.5 rounded-full text-neutral-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label="Delete resource"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {it.description && (
                  <p className="text-[13px] text-neutral-600 leading-relaxed">{it.description}</p>
                )}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleAdd}
          className="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 h-fit text-[13px]"
        >
          <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
            <Plus className="w-4 h-4 text-neutral-900" />
            <h2 className="text-[16px] font-semibold text-neutral-950">Add Class Resource</h2>
          </div>

          <div>
            <label className="block font-medium text-neutral-700 mb-1">Resource Type</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'note' | 'assignment' | 'lesson_plan')}
              className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
            >
              <option value="note">Class Note / Worksheet</option>
              <option value="assignment">Homework / Assignment</option>
              <option value="lesson_plan">Weekly Lesson Plan (Admin Review)</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-neutral-700 mb-1">Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Week 3 Revision Worksheet"
              className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
            />
          </div>

          {kind === 'assignment' && (
            <>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                />
              </div>
              {assessments.length > 0 && (
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">
                    Linked Assessment (Optional)
                  </label>
                  <select
                    value={feedsAssessment}
                    onChange={(e) => setFeedsAssessment(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                  >
                    <option value="">None</option>
                    {assessments.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          <div>
            <label className="block font-medium text-neutral-700 mb-1">
              Instructions / Summary
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add guidance for students and parents..."
              className="w-full p-3 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
            />
          </div>

          {kind !== 'lesson_plan' && (
            <label className="flex items-center gap-2 text-[12.5px] text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={shareParents}
                onChange={() => setShareParents(!shareParents)}
                className="rounded accent-black"
              />
              <span>Visible to verified guardians on Parent Portal</span>
            </label>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-black hover:bg-neutral-800 disabled:opacity-40 text-white rounded-full font-medium cursor-pointer"
          >
            {submitting ? 'Saving...' : 'Publish Resource'}
          </button>
        </form>
      </div>
    </div>
  );
};
