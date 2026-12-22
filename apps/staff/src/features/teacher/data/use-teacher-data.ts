import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  teacherAttendanceData,
  teacherBehaviourAndMeetings,
  teacherClassOverview,
  teacherClassRoster,
  teacherCommsFeed,
  teacherMarksGrid,
  teacherPerformanceStats,
  teacherReportCardPreview,
  teacherResourcesFeed,
  teacherSelfService,
  teacherWorkspaceFeed,
} from '@edutrack/api-client';
import { useActiveSchool } from '../../../lib/active-school';
import { useSession } from '../../../lib/session';

export function useTeacherWorkspace() {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'workspace', userId, schoolId],
    queryFn: () => teacherWorkspaceFeed(schoolId!),
    enabled: !!userId && !!schoolId,
    staleTime: 30_000,
    retry: false,
  });
}

export function useTeacherRoster(classId: string | null) {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'roster', userId, schoolId, classId],
    queryFn: () => teacherClassRoster(schoolId!, classId!),
    enabled: !!userId && !!schoolId && !!classId,
    staleTime: 30_000,
    retry: false,
  });
}

export function useTeacherMarksGrid(classSubjectId: string | null, termId: string | null) {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'marks-grid', userId, schoolId, classSubjectId, termId],
    queryFn: () => teacherMarksGrid(schoolId!, classSubjectId!, termId),
    enabled: !!userId && !!schoolId && !!classSubjectId && !!termId,
    staleTime: 15_000,
    retry: false,
  });
}

export function useTeacherAttendance(classId: string | null, date: string, termId: string | null) {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'attendance', userId, schoolId, classId, date, termId],
    queryFn: () => teacherAttendanceData(schoolId!, classId!, date, termId),
    enabled: !!userId && !!schoolId && !!classId,
    staleTime: 15_000,
    retry: false,
  });
}

export function useTeacherClassOverview(
  classId: string | null,
  termId: string | null,
  enabledFlag: boolean,
) {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'class-overview', userId, schoolId, classId, termId],
    queryFn: () => teacherClassOverview(schoolId!, classId!, termId),
    enabled: !!userId && !!schoolId && !!classId && enabledFlag,
    staleTime: 30_000,
    retry: false,
  });
}

export function useTeacherReportCards(
  classId: string | null,
  termId: string | null,
  enabledFlag: boolean,
) {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'report-cards', userId, schoolId, classId, termId],
    queryFn: () => teacherReportCardPreview(schoolId!, classId!, termId),
    enabled: !!userId && !!schoolId && !!classId && enabledFlag,
    staleTime: 30_000,
    retry: false,
  });
}

export function useTeacherPerformance(classSubjectId: string | null, termId: string | null) {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'performance', userId, schoolId, classSubjectId, termId],
    queryFn: () => teacherPerformanceStats(schoolId!, classSubjectId!, termId),
    enabled: !!userId && !!schoolId && !!classSubjectId && !!termId,
    staleTime: 30_000,
    retry: false,
  });
}

export function useTeacherBehaviourAndMeetings(classId: string | null, enabledFlag: boolean) {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'behaviour-meetings', userId, schoolId, classId],
    queryFn: () => teacherBehaviourAndMeetings(schoolId!, classId!),
    enabled: !!userId && !!schoolId && !!classId && enabledFlag,
    staleTime: 30_000,
    retry: false,
  });
}

export function useTeacherComms() {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'comms', userId, schoolId],
    queryFn: () => teacherCommsFeed(schoolId!),
    enabled: !!userId && !!schoolId,
    staleTime: 20_000,
    retry: false,
  });
}

export function useTeacherSelfService() {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'self-service', userId, schoolId],
    queryFn: () => teacherSelfService(schoolId!),
    enabled: !!userId && !!schoolId,
    staleTime: 60_000,
    retry: false,
  });
}

export function useTeacherResources(classSubjectId: string | null, enabledFlag: boolean) {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  return useQuery({
    queryKey: ['teacher', 'resources', userId, schoolId, classSubjectId],
    queryFn: () => teacherResourcesFeed(schoolId!, classSubjectId!),
    enabled: !!userId && !!schoolId && !!classSubjectId && enabledFlag,
    staleTime: 30_000,
    retry: false,
  });
}

export function useInvalidateTeacher() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['teacher'] });
}
