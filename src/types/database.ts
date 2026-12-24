export type UserRole = 'admin' | 'student';
export type SessionType = 'morning' | 'evening';
export type SessionEligibility = 'morning' | 'evening' | 'both';
export type FeePlan = 'monthly' | 'yearly';
export type FeeStatus = 'pending' | 'paid';
export type ScheduleStatus = 'normal' | 'rescheduled' | 'cancelled';
export type AttendanceStatus = 'present' | 'absent';
export type NoteTargetType = 'all' | 'batch' | 'class' | 'individual';
export type NoticeCategory = 'congratulation' | 'important' | 'general';
export type NotificationType = 'attendance' | 'schedule' | 'fee' | 'marks' | 'note' | 'notice';

export interface Batch {
  id: string;
  name: string;
  morning_start: string | null;
  morning_end: string | null;
  evening_start: string | null;
  evening_end: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClassRecord {
  id: string;
  name: string;
  created_at: string;
}

export interface StudentBatch {
  id: string;
  student_id: string;
  batch_id: string;
  session_eligibility: SessionEligibility;
  created_at: string;
}

export interface BatchAssignment {
  batch_id: string;
  session_eligibility: SessionEligibility;
}

export interface UserProfile {
  id: string;
  student_id: string | null;
  name: string;
  phone: string | null;
  role: UserRole;
  batch_id: string | null;
  class_name: string | null;
  session_eligibility: SessionEligibility;
  fee_plan: FeePlan | null;
  fee_due_day: number | null;
  fee_amount: number | null;
  fee_paid_until: string | null;
  fcm_token: string | null;
  active_device_id: string | null;
  must_change_password: boolean;
  is_active: boolean;
  left_at: string | null;
  created_at: string;
}

export interface DailySchedule {
  id: string;
  batch_id: string;
  date: string;
  session: SessionType;
  status: ScheduleStatus;
  custom_start_time: string | null;
  custom_end_time: string | null;
  custom_message: string | null;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  batch_id: string;
  date: string;
  session: SessionType;
  status: AttendanceStatus;
  include_time?: boolean;
  marked_at: string;
}

export interface FeeRecord {
  id: string;
  student_id: string;
  period_label: string;
  amount: number;
  due_date: string;
  status: FeeStatus;
  paid_at: string | null;
  payment_note: string | null;
  last_reminded_date: string | null;
  created_at: string;
  student?: Pick<
    UserProfile,
    'id' | 'name' | 'student_id' | 'class_name' | 'fee_plan' | 'fee_paid_until' | 'batch_id' | 'phone' | 'is_active'
  >;
}

export interface TestRecord {
  id: string;
  title: string;
  subject: string;
  class_name: string;
  max_marks: number;
  test_date: string;
  section_avg: number | null;
  section_high: number | null;
  section_low: number | null;
  is_published: boolean;
  created_at: string;
}

export interface TestMark {
  id: string;
  test_id: string;
  student_id: string;
  marks_obtained: number | null;
  status: AttendanceStatus;
  student?: Pick<UserProfile, 'id' | 'name' | 'student_id' | 'class_name' | 'is_active'>;
}

export interface NoteRecord {
  id: string;
  title: string;
  subject: string;
  drive_file_id: string;
  target_type: NoteTargetType;
  target_batch_id: string | null;
  target_class_name: string | null;
  target_student_id: string | null;
  visible_from: string;
  visible_until: string;
  created_at: string;
}

export interface NoticeRecord {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  image_url: string | null;
  target_type: NoteTargetType;
  target_batch_id: string | null;
  target_class_name: string | null;
  target_student_id: string | null;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  student_id: string | null;
  batch_id: string | null;
  reference_id?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export type AdminPage =
  | 'overview'
  | 'schedule'
  | 'attendance'
  | 'fees'
  | 'parents'
  | 'tests'
  | 'notices'
  | 'notes'
  | 'notifications'
  | 'settings';
