export type HeadteacherNavTab =
  | 'home'
  | 'approvals'
  | 'marks'
  | 'report_cards'
  | 'students'
  | 'attendance'
  | 'staff'
  | 'performance'
  | 'parents'
  | 'academic_office'
  | 'oversight'
  | 'account';

export interface MfaPromptRequest {
  title: string;
  permissionKey: string;
  detail: string;
  onVerified: () => Promise<void>;
}
