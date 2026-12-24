import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Moon, Send, Sun, XCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { insertAndDispatchNotifications } from '../lib/pushHelper';
import {
  Batch,
  DailySchedule,
  ScheduleStatus,
  SessionType,
  StudentBatch,
  UserProfile,
} from '../types/database';
import { Badge, Button, Card, Input, Modal, PageLoader, Textarea } from '../components/ui';
import {
  formatDateShort,
  formatTime12h,
  getBatchSlotText,
  getIstDateOffset,
  getIstDateString,
  normalizeTimeHHMM,
} from '../lib/utils';

const CANCEL_REASONS = ['Heavy rain', 'Power cut', 'Teacher unavailable', 'Holiday'];

export const SchedulePage: React.FC = () => {
  const [dayTab, setDayTab] = useState<'today' | 'tomorrow'>('today');
  const [sessionTab, setSessionTab] = useState<SessionType>('morning');
  const [batches, setBatches] = useState<Batch[]>([]);
  const [schedules, setSchedules] = useState<DailySchedule[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [studentBatches, setStudentBatches] = useState<StudentBatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [editModal, setEditModal] = useState<{
    batch: Batch;
    status: ScheduleStatus;
    startTime: string;
    endTime: string;
    message: string;
    affectedCount: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const [restoreTarget, setRestoreTarget] = useState<Batch | null>(null);

  const today = getIstDateString();
  const tomorrow = getIstDateOffset(1);
  const selectedDate = dayTab === 'today' ? today : tomorrow;
  const dayLabel = dayTab === 'today' ? 'Today' : 'Tomorrow';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, scRes, sRes, sbRes] = await Promise.all([
        supabase.from('batches').select('*').order('name'),
        supabase.from('daily_schedules').select('*').eq('date', selectedDate),
        supabase.from('users').select('id, batch_id, session_eligibility, role, is_active').eq('role', 'student').eq('is_active', true),
        supabase.from('student_batches').select('*'),
      ]);
      setBatches((bRes.data as Batch[]) ?? []);
      setSchedules((scRes.data as DailySchedule[]) ?? []);
      setStudents((sRes.data as UserProfile[]) ?? []);
      setStudentBatches((sbRes.data as StudentBatch[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    load();
  }, [load]);

  const getAffected = (batchId: string, session: SessionType) => {
    const enrolled = new Set(
      studentBatches
        .filter((sb) => sb.batch_id === batchId && (sb.session_eligibility === 'both' || sb.session_eligibility === session))
        .map((sb) => sb.student_id)
    );
    return students.filter((s) => {
      if (enrolled.has(s.id)) return true;
      if (studentBatches.some((sb) => sb.student_id === s.id)) return false;
      return s.batch_id === batchId && (s.session_eligibility === 'both' || s.session_eligibility === session);
    });
  };

  const getSched = (batchId: string) =>
    schedules.find((s) => s.batch_id === batchId && s.session === sessionTab);

  const openEdit = (batch: Batch, status: ScheduleStatus) => {
    const ex = getSched(batch.id);
    const defStart = sessionTab === 'morning' ? batch.morning_start : batch.evening_start;
    const defEnd = sessionTab === 'morning' ? batch.morning_end : batch.evening_end;
    setEditModal({
      batch,
      status,
      startTime: normalizeTimeHHMM(ex?.custom_start_time ?? defStart ?? ''),
      endTime: normalizeTimeHHMM(ex?.custom_end_time ?? defEnd ?? ''),
      message: ex?.custom_message ?? '',
      affectedCount: getAffected(batch.id, sessionTab).length,
    });
  };

  const saveException = async () => {
    if (!editModal) return;
    setSaving(true);
    try {
      const { batch, status, startTime, endTime, message } = editModal;
      const { error } = await supabase.from('daily_schedules').upsert(
        {
          batch_id: batch.id,
          date: selectedDate,
          session: sessionTab,
          status,
          custom_start_time: status === 'rescheduled' ? startTime : null,
          custom_end_time: status === 'rescheduled' ? endTime : null,
          custom_message: message.trim() || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'batch_id,date,session' }
      );
      if (error) throw new Error(error.message);

      const affected = getAffected(batch.id, sessionTab);
      const sessLabel = sessionTab === 'morning' ? 'Morning' : 'Evening';
      const prefix = dayTab === 'tomorrow' ? 'Tomorrow ' : '';
      const dateText = formatDateShort(selectedDate);
      const title =
        status === 'cancelled'
          ? `${prefix}${sessLabel} Class Cancelled — ${batch.name}`
          : `${prefix}${sessLabel} Class Time Changed — ${batch.name}`;
      const body =
        status === 'cancelled'
          ? `Aravind Tuition Center: ${batch.name} (${sessLabel}) on ${dayLabel}, ${dateText} is CANCELLED.${message.trim() ? ` Reason: ${message.trim()}` : ''}`
          : `Aravind Tuition Center: ${batch.name} (${sessLabel}) on ${dayLabel}, ${dateText} is rescheduled to ${formatTime12h(startTime)} – ${formatTime12h(endTime)}.${message.trim() ? ` Note: ${message.trim()}` : ''}`;

      await insertAndDispatchNotifications([
        ...affected.map((s) => ({
          student_id: s.id,
          batch_id: batch.id,
          type: 'schedule' as const,
          title,
          body,
        })),
        {
          student_id: null,
          batch_id: batch.id,
          type: 'schedule' as const,
          title: `${title} (${affected.length} notified)`,
          body,
        },
      ]);
      setEditModal(null);
      load();
    } finally {
      setSaving(false);
    }
  };

  const restoreOnTime = async (notify: boolean) => {
    if (!restoreTarget) return;
    setSaving(true);
    try {
      await supabase.from('daily_schedules').upsert(
        {
          batch_id: restoreTarget.id,
          date: selectedDate,
          session: sessionTab,
          status: 'normal',
          custom_start_time: null,
          custom_end_time: null,
          custom_message: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'batch_id,date,session' }
      );
      if (notify) {
        const affected = getAffected(restoreTarget.id, sessionTab);
        const sessLabel = sessionTab === 'morning' ? 'Morning' : 'Evening';
        const defaultSlot = getBatchSlotText(restoreTarget, sessionTab) ?? 'regular timing';
        const title = `${dayTab === 'tomorrow' ? 'Tomorrow ' : ''}${sessLabel} Class Back On Time — ${restoreTarget.name}`;
        const body = `Aravind Tuition Center: Update — ${restoreTarget.name} (${sessLabel}) on ${dayLabel}, ${formatDateShort(selectedDate)} will run as scheduled (${defaultSlot}).`;
        await insertAndDispatchNotifications([
          ...affected.map((s) => ({
            student_id: s.id,
            batch_id: restoreTarget.id,
            type: 'schedule' as const,
            title,
            body,
          })),
          {
            student_id: null,
            batch_id: restoreTarget.id,
            type: 'schedule' as const,
            title: `${title} (${affected.length} notified)`,
            body,
          },
        ]);
      }
      setRestoreTarget(null);
      load();
    } finally {
      setSaving(false);
    }
  };

  const visibleBatches = batches.filter((b) =>
    sessionTab === 'morning' ? b.morning_start && b.morning_end : b.evening_start && b.evening_end
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">Daily Schedule & Cancellations</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Updates immediately notify affected parents for {dayLabel} ({formatDateShort(selectedDate)}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] p-1">
            {(['today', 'tomorrow'] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDayTab(d)}
                className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                  dayTab === d
                    ? 'bg-[#5E4ED8] text-white dark:bg-[#8E7CF0] dark:text-[#15161E]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {d === 'today' ? `Today (${formatDateShort(today).slice(0, 6)})` : `Tomorrow (${formatDateShort(tomorrow).slice(0, 6)})`}
              </button>
            ))}
          </div>

          <div className="flex rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] p-1">
            <button
              onClick={() => setSessionTab('morning')}
              className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                sessionTab === 'morning'
                  ? 'bg-[#FCD574] text-[#15161E]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" /> Morning
            </button>
            <button
              onClick={() => setSessionTab('evening')}
              className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                sessionTab === 'evening'
                  ? 'bg-[#8E7CF0] text-[#15161E]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" /> Evening
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <PageLoader />
      ) : visibleBatches.length === 0 ? (
        <Card className="p-10 text-center text-sm text-[var(--text-muted)]">
          No {sessionTab} batches configured. Add batch timings under Settings.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleBatches.map((batch) => {
            const sched = getSched(batch.id);
            const status: ScheduleStatus = sched?.status ?? 'normal';
            const affected = getAffected(batch.id, sessionTab);
            const defaultSlot = getBatchSlotText(batch, sessionTab);
            const borderLeft =
              status === 'cancelled'
                ? 'border-l-4 border-l-[#FFAEC6]'
                : status === 'rescheduled'
                  ? 'border-l-4 border-l-[#FCD574]'
                  : 'border-l-4 border-l-[#8AC985]';

            return (
              <Card key={batch.id} className={`p-5 ${borderLeft}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold">{batch.name}</h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Default: {defaultSlot} · {affected.length} active student(s)
                    </p>
                  </div>
                  <Badge
                    label={
                      status === 'normal'
                        ? 'On Time'
                        : status === 'rescheduled'
                          ? 'Time Changed'
                          : 'Cancelled'
                    }
                    tone={status === 'normal' ? 'sage' : status === 'rescheduled' ? 'butter' : 'blush'}
                  />
                </div>

                {status === 'rescheduled' && sched?.custom_start_time ? (
                  <div className="mt-3 rounded-xl bg-[#FFF6D8] px-3.5 py-2.5 text-xs font-semibold text-[#A86200] dark:bg-[#362F1D] dark:text-[#FCD574]">
                    New Time: {formatTime12h(sched.custom_start_time)} – {formatTime12h(sched.custom_end_time)}
                    {sched.custom_message ? ` · ${sched.custom_message}` : ''}
                  </div>
                ) : null}

                {status === 'cancelled' ? (
                  <div className="mt-3 rounded-xl bg-[#FFEBF1] px-3.5 py-2.5 text-xs font-semibold text-[#B5335E] dark:bg-[#3A232B] dark:text-[#FFAEC6]">
                    Cancelled{sched?.custom_message ? ` — ${sched.custom_message}` : ''}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={status === 'normal' ? 'sage' : 'ghost'}
                    onClick={() => {
                      if (status !== 'normal') setRestoreTarget(batch);
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> On Time
                  </Button>
                  <Button
                    size="sm"
                    variant={status === 'rescheduled' ? 'butter' : 'ghost'}
                    onClick={() => openEdit(batch, 'rescheduled')}
                  >
                    <CalendarClock className="h-3.5 w-3.5" /> Reschedule
                  </Button>
                  <Button
                    size="sm"
                    variant={status === 'cancelled' ? 'blush' : 'ghost'}
                    onClick={() => openEdit(batch, 'cancelled')}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Cancel Class
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Reschedule / Cancel Modal */}
      <Modal
        open={Boolean(editModal)}
        title={editModal?.status === 'cancelled' ? 'Cancel Class' : 'Reschedule Class Timing'}
        subtitle={
          editModal
            ? `${editModal.batch.name} · ${sessionTab} · ${editModal.affectedCount} parents will be notified`
            : ''
        }
        onClose={() => setEditModal(null)}
      >
        {editModal ? (
          <div className="space-y-4">
            {editModal.status === 'rescheduled' ? (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="New Start Time"
                  type="time"
                  value={editModal.startTime}
                  onChange={(e) => setEditModal({ ...editModal, startTime: e.target.value })}
                />
                <Input
                  label="New End Time"
                  type="time"
                  value={editModal.endTime}
                  onChange={(e) => setEditModal({ ...editModal, endTime: e.target.value })}
                />
              </div>
            ) : (
              <div>
                <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Quick Reason</p>
                <div className="flex flex-wrap gap-2">
                  {CANCEL_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setEditModal({ ...editModal, message: r })}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        editModal.message === r
                          ? 'border-[#8E7CF0] bg-[#8E7CF0] text-[#15161E]'
                          : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <Textarea
              label="Custom Message (optional)"
              rows={3}
              placeholder="Add details for parents..."
              value={editModal.message}
              onChange={(e) => setEditModal({ ...editModal, message: e.target.value })}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setEditModal(null)}>
                Cancel
              </Button>
              <Button
                variant={editModal.status === 'cancelled' ? 'blush' : 'butter'}
                loading={saving}
                onClick={saveException}
              >
                <Send className="h-4 w-4" />
                Save & Notify ({editModal.affectedCount})
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Restore On Time Modal */}
      <Modal
        open={Boolean(restoreTarget)}
        title="Restore Class to On Time?"
        subtitle={
          restoreTarget
            ? `Restore ${restoreTarget.name} (${sessionTab}) for ${dayLabel}, ${formatDateShort(selectedDate)}.`
            : ''
        }
        onClose={() => setRestoreTarget(null)}
      >
        <div className="flex flex-col gap-2.5">
          <Button variant="sage" loading={saving} onClick={() => restoreOnTime(true)}>
            Restore & Notify Parents
          </Button>
          <Button variant="ghost" disabled={saving} onClick={() => restoreOnTime(false)}>
            Restore Quietly (Do Not Notify)
          </Button>
        </div>
      </Modal>
    </div>
  );
};
