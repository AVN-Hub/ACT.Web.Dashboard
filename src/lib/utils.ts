import { Batch, BatchAssignment, SessionEligibility, SessionType } from '../types/database';

/** Returns YYYY-MM-DD in Asia/Kolkata (IST) */
export function getIstDateString(date: Date = new Date()): string {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const istDate = new Date(utcMs + 5.5 * 60 * 60000);
  const y = istDate.getFullYear();
  const m = String(istDate.getMonth() + 1).padStart(2, '0');
  const d = String(istDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIstDateOffset(days: number): string {
  const utcMs = Date.now() + new Date().getTimezoneOffset() * 60000;
  const istDate = new Date(utcMs + 5.5 * 60 * 60000 + days * 86400000);
  const y = istDate.getFullYear();
  const m = String(istDate.getMonth() + 1).padStart(2, '0');
  const d = String(istDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIstDatePlusMonths(months: number, baseYmd?: string): string {
  const src = baseYmd && /^\d{4}-\d{2}-\d{2}$/.test(baseYmd) ? baseYmd : getIstDateString();
  const [y, m, d] = src.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function isFeePaidActive(
  paidUntil: string | null | undefined,
  referenceDate: string = getIstDateString()
): boolean {
  if (!paidUntil) return false;
  return paidUntil.slice(0, 10) >= referenceDate.slice(0, 10);
}

export function formatDateShort(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatMonthDay(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatTime12h(timeStr: string | null | undefined): string {
  if (!timeStr) return '—';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr ?? 0);
  if (Number.isNaN(h)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatTimestampTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function formatCurrency(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatDateShort(iso);
}

export function daysOverdue(dueDateStr: string): number {
  const today = new Date(`${getIstDateString()}T00:00:00Z`).getTime();
  const due = new Date(`${dueDateStr.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((today - due) / 86400000);
}

export function normalizeTimeHHMM(val: string | null | undefined): string {
  if (!val) return '';
  const parts = val.split(':');
  if (parts.length < 2) return val;
  return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
}

export function isValidHHMM(val: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(val.trim());
}

export function getBatchSlotText(batch: Batch | undefined, session: SessionType): string | null {
  if (!batch) return null;
  if (session === 'morning') {
    if (!batch.morning_start || !batch.morning_end) return null;
    return `${formatTime12h(batch.morning_start)} – ${formatTime12h(batch.morning_end)}`;
  }
  if (!batch.evening_start || !batch.evening_end) return null;
  return `${formatTime12h(batch.evening_start)} – ${formatTime12h(batch.evening_end)}`;
}

export function isNowWithinSessionWindow(
  dateStr: string,
  startTime: string | null | undefined,
  endTime: string | null | undefined
): boolean {
  if (!startTime || !endTime) return false;
  if (dateStr !== getIstDateString()) return false;
  const parseMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return Number.isNaN(h) || Number.isNaN(m) ? null : h * 60 + m;
  };
  const s = parseMin(startTime);
  const e = parseMin(endTime);
  if (s === null || e === null) return false;
  const utcMs = Date.now() + new Date().getTimezoneOffset() * 60000;
  const ist = new Date(utcMs + 5.5 * 60 * 60000);
  const nowMin = ist.getHours() * 60 + ist.getMinutes();
  return nowMin >= s && nowMin <= e;
}

export function extractGoogleDriveFileId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const fileDMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (fileDMatch) return fileDMatch[1];
  const queryIdMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (queryIdMatch) return queryIdMatch[1];
  if (/^[a-zA-Z0-9_-]{18,}$/.test(trimmed)) return trimmed;
  return null;
}

export function normalizePhoneKey(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length >= 8) return digits.slice(-10);
  return '';
}

export function summarizeAssignments(assignments: BatchAssignment[]): SessionEligibility {
  if (assignments.length === 0) return 'both';
  const hasBoth = assignments.some((a) => a.session_eligibility === 'both');
  const hasM = assignments.some((a) => a.session_eligibility === 'morning');
  const hasE = assignments.some((a) => a.session_eligibility === 'evening');
  if (hasBoth || (hasM && hasE)) return 'both';
  return hasM ? 'morning' : 'evening';
}
