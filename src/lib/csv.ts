import { supabase } from './supabase';
import { getIstDateString } from './utils';

function escapeCsv(val: unknown): string {
  const s = val == null ? '' : String(val);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]): number {
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return rows.length;
}

export async function exportStudentsCsv(): Promise<number> {
  const [uRes, bRes, sbRes] = await Promise.all([
    supabase.from('users').select('*').eq('role', 'student').order('student_id'),
    supabase.from('batches').select('id, name'),
    supabase.from('student_batches').select('student_id, batch_id, session_eligibility'),
  ]);
  const bMap = new Map((bRes.data ?? []).map((b) => [b.id, b.name]));
  const sbMap = new Map<string, string[]>();
  for (const sb of sbRes.data ?? []) {
    const arr = sbMap.get(sb.student_id) ?? [];
    arr.push(`${bMap.get(sb.batch_id) ?? 'Batch'} (${sb.session_eligibility})`);
    sbMap.set(sb.student_id, arr);
  }
  const rows = (uRes.data ?? []).map((u) => [
    u.student_id,
    u.name,
    u.phone,
    u.class_name,
    (sbMap.get(u.id) ?? []).join(' | ') || bMap.get(u.batch_id) || '',
    u.fee_plan,
    u.fee_amount,
    u.fee_due_day,
    u.fee_paid_until ?? '',
    u.is_active ? 'Active' : 'Archived',
    u.active_device_id ? 'Phone Locked' : 'Unlinked',
  ]);
  return downloadCsv(
    `atc_students_${getIstDateString()}.csv`,
    ['Student ID', 'Name', 'Parent Phone', 'Class', 'Batches', 'Fee Plan', 'Fee Amount', 'Due Day', 'Paid Until', 'Status', 'Device'],
    rows
  );
}

export async function exportAttendanceCsv(): Promise<number> {
  const [aRes, uRes, bRes] = await Promise.all([
    supabase.from('attendance').select('*').order('date', { ascending: false }).limit(5000),
    supabase.from('users').select('id, student_id, name, class_name'),
    supabase.from('batches').select('id, name'),
  ]);
  const uMap = new Map((uRes.data ?? []).map((u) => [u.id, u]));
  const bMap = new Map((bRes.data ?? []).map((b) => [b.id, b.name]));
  const rows = (aRes.data ?? []).map((a) => {
    const u = uMap.get(a.student_id);
    return [
      a.date,
      a.session,
      bMap.get(a.batch_id) ?? '',
      u?.student_id ?? '',
      u?.name ?? '',
      u?.class_name ?? '',
      a.status,
      a.include_time !== false ? a.marked_at : '',
    ];
  });
  return downloadCsv(
    `atc_attendance_${getIstDateString()}.csv`,
    ['Date', 'Session', 'Batch', 'Student ID', 'Student Name', 'Class', 'Status', 'Marked At'],
    rows
  );
}

export async function exportFeesCsv(): Promise<number> {
  const [fRes, uRes] = await Promise.all([
    supabase.from('fees').select('*').order('due_date', { ascending: false }).limit(5000),
    supabase.from('users').select('id, student_id, name, class_name, phone, fee_plan, fee_paid_until'),
  ]);
  const uMap = new Map((uRes.data ?? []).map((u) => [u.id, u]));
  const rows = (fRes.data ?? []).map((f) => {
    const u = uMap.get(f.student_id);
    return [
      u?.student_id ?? '',
      u?.name ?? '',
      u?.class_name ?? '',
      u?.phone ?? '',
      f.period_label,
      f.amount,
      f.due_date,
      f.status,
      f.paid_at ? f.paid_at.slice(0, 10) : '',
      f.payment_note ?? '',
      u?.fee_paid_until ?? '',
    ];
  });
  return downloadCsv(
    `atc_fees_${getIstDateString()}.csv`,
    ['Student ID', 'Student Name', 'Class', 'Phone', 'Period', 'Amount', 'Due Date', 'Status', 'Paid Date', 'Note', 'Paid Until'],
    rows
  );
}
