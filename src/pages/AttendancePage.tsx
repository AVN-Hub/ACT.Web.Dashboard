import React, { useCallback, useEffect, useState } from 'react';
import { Check, CheckCheck, Download, Edit3, RotateCcw, Search, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { insertAndDispatchNotifications } from '../lib/pushHelper';
import { exportAttendanceCsv } from '../lib/csv';
import {
  AttendanceRecord,
  AttendanceStatus,
  Batch,
  DailySchedule,
  SessionType,
  StudentBatch,
  UserProfile,
} from '../types/database';
import { Badge, Button, Card, Input, Modal, PageLoader } from '../components/ui';
import { useDialog } from '../context/DialogContext';
import {
  formatDateShort,
  formatTimestampTime,
  getIstDateString,
  isNowWithinSessionWindow,
  normalizeTimeHHMM,
} from '../lib/utils';

export const AttendancePage: React.FC = () => {
  const { confirm, toast } = useDialog();
  const [session, setSession] = useState<SessionType>('morning');
  const [selectedDate, setSelectedDate] = useState(getIstDateString());
  const [selectedBatchId, setSelectedBatchId] = useState('all');
  const [selectedClass, setSelectedClass] = useState('all');
  const [search, setSearch] = useState('');

  const [batches, setBatches] = useState<Batch[]>([]);
  const [schedules, setSchedules] = useState<DailySchedule[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [studentBatches, setStudentBatches] = useState<StudentBatch[]>([]);
  const [records, setRecords] = useState<Map<string, AttendanceRecord>>(new Map());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Edit modal
  const [editTarget, setEditTarget] = useState<{
    record: AttendanceRecord;
    student: UserProfile;
    status: AttendanceStatus;
    includeTime: boolean;
    timeHHMM: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, sRes, aRes, sbRes, scRes] = await Promise.all([
        supabase.from('batches').select('*').order('name'),
        supabase.from('users').select('*').eq('role', 'student').eq('is_active', true).order('name'),
        supabase.from('attendance').select('*').eq('date', selectedDate).eq('session', session),
        supabase.from('student_batches').select('*'),
        supabase.from('daily_schedules').select('*').eq('date', selectedDate).eq('session', session),
      ]);
      setBatches((bRes.data as Batch[]) ?? []);
      setStudents((sRes.data as UserProfile[]) ?? []);
      setStudentBatches((sbRes.data as StudentBatch[]) ?? []);
      setSchedules((scRes.data as DailySchedule[]) ?? []);
      const map = new Map<string, AttendanceRecord>();
      for (const r of (aRes.data as AttendanceRecord[]) ?? []) map.set(r.student_id, r);
      setRecords(map);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, session]);

  useEffect(() => {
    load();
  }, [load]);

  const getEff = (batchId: string) => {
    const batch = batches.find((b) => b.id === batchId);
    const exc = schedules.find((sc) => sc.batch_id === batchId);
    return {
      isCancelled: exc?.status === 'cancelled',
      cancelMsg: exc?.custom_message ?? null,
      startTime:
        exc?.status === 'rescheduled'
          ? exc.custom_start_time
          : session === 'morning'
            ? batch?.morning_start
            : batch?.evening_start,
      endTime:
        exc?.status === 'rescheduled'
          ? exc.custom_end_time
          : session === 'morning'
            ? batch?.morning_end
            : batch?.evening_end,
    };
  };

  const resolveBatchId = (st: UserProfile) => {
    const enrolled = studentBatches.filter(
      (sb) => sb.student_id === st.id && (sb.session_eligibility === 'both' || sb.session_eligibility === session)
    );
    return (
      (selectedBatchId !== 'all' && enrolled.find((e) => e.batch_id === selectedBatchId)?.batch_id) ||
      enrolled[0]?.batch_id ||
      st.batch_id
    );
  };

  const markSingle = async (st: UserProfile, status: AttendanceStatus) => {
    const batchId = resolveBatchId(st);
    if (!batchId) return;
    const eff = getEff(batchId);
    if (eff.isCancelled) return;

    setBusyId(st.id);
    try {
      const markedAtIso = new Date().toISOString();
      const includeTime =
        status === 'present' && isNowWithinSessionWindow(selectedDate, eff.startTime, eff.endTime);

      const { data: saved, error } = await supabase
        .from('attendance')
        .upsert(
          {
            student_id: st.id,
            batch_id: batchId,
            date: selectedDate,
            session,
            status,
            include_time: includeTime,
            marked_at: markedAtIso,
          },
          { onConflict: 'student_id,date,session' }
        )
        .select('id')
        .single();
      if (error) throw new Error(error.message);

      const sessLabel = session === 'morning' ? 'Morning' : 'Evening';
      const dateLabel = formatDateShort(selectedDate);
      const timeLabel = formatTimestampTime(markedAtIso);
      const title =
        status === 'present' ? `Present — ${sessLabel} Class` : `Marked Absent — ${sessLabel}`;
      const body =
        status === 'present'
          ? includeTime
            ? `Aravind Tuition Center: ${st.name} reached the ${sessLabel} class at ${timeLabel} (${dateLabel}).`
            : `Aravind Tuition Center: ${st.name} is marked Present for the ${sessLabel} class on ${dateLabel}.`
          : `Aravind Tuition Center: ${st.name} is marked Absent for the ${sessLabel} class on ${dateLabel}.`;

      await insertAndDispatchNotifications([
        {
          student_id: st.id,
          batch_id: batchId,
          reference_id: saved?.id ?? null,
          type: 'attendance',
          title,
          body,
        },
      ]);
      load();
    } finally {
      setBusyId(null);
    }
  };

  const markAllPresent = async () => {
    const unmarked = filtered.filter((s) => {
      if (records.has(s.id)) return false;
      const bId = resolveBatchId(s);
      return Boolean(bId && !getEff(bId).isCancelled);
    });
    if (unmarked.length === 0) return;
    const ok = await confirm({
      title: 'Mark All Present?',
      message: `Mark ${unmarked.length} unmarked student(s) as Present for this session and send push alerts to parents?`,
      confirmLabel: `Mark ${unmarked.length} Present`,
      tone: 'sage',
      icon: 'check',
    });
    if (!ok) return;

    setBusyId('bulk');
    try {
      for (const st of unmarked) {
        await markSingle(st, 'present');
      }
      toast(`Marked ${unmarked.length} student(s) Present.`);
    } finally {
      setBusyId(null);
    }
  };

  const unmark = async (rec: AttendanceRecord) => {
    const ok = await confirm({
      title: 'Remove Attendance Entry?',
      message: 'This student will return to Unmarked for this session.',
      confirmLabel: 'Remove Entry',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    setBusyId(rec.student_id);
    try {
      await supabase.from('attendance').delete().eq('id', rec.id);
      toast('Attendance entry removed.', 'primary');
      load();
    } finally {
      setBusyId(null);
    }
  };

  const saveEdit = async () => {
    if (!editTarget) return;
    setBusyId(editTarget.student.id);
    try {
      const updatedMarkedAt = editTarget.includeTime
        ? `${editTarget.record.date}T${editTarget.timeHHMM}:00+05:30`
        : editTarget.record.marked_at;
      await supabase
        .from('attendance')
        .update({
          status: editTarget.status,
          include_time: editTarget.status === 'present' ? editTarget.includeTime : false,
          marked_at: updatedMarkedAt,
        })
        .eq('id', editTarget.record.id);

      const sessLabel = editTarget.record.session === 'morning' ? 'Morning' : 'Evening';
      const statusText =
        editTarget.status === 'present'
          ? editTarget.includeTime
            ? `Present (at ${formatTimestampTime(updatedMarkedAt)})`
            : 'Present'
          : 'Absent';
      await insertAndDispatchNotifications([
        {
          student_id: editTarget.student.id,
          batch_id: editTarget.record.batch_id,
          type: 'attendance',
          title: 'Attendance Correction',
          body: `Correction — Aravind Tuition Center: ${editTarget.student.name}'s ${sessLabel} attendance for ${formatDateShort(editTarget.record.date)} has been updated to ${statusText}.`,
        },
      ]);
      setEditTarget(null);
      load();
    } finally {
      setBusyId(null);
    }
  };

  const classOptions = Array.from(
    new Set(students.map((s) => s.class_name).filter(Boolean) as string[])
  ).sort();

  const filtered = students.filter((s) => {
    if (selectedClass !== 'all' && s.class_name !== selectedClass) return false;
    const enrollments = studentBatches.filter((sb) => sb.student_id === s.id);
    const eligible =
      enrollments.length > 0
        ? enrollments.some(
            (sb) =>
              (selectedBatchId === 'all' || sb.batch_id === selectedBatchId) &&
              (sb.session_eligibility === 'both' || sb.session_eligibility === session)
          )
        : (s.session_eligibility === 'both' || s.session_eligibility === session) &&
          (selectedBatchId === 'all' || s.batch_id === selectedBatchId);
    if (!eligible) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.student_id ?? '').toLowerCase().includes(q) ||
      (s.class_name ?? '').toLowerCase().includes(q)
    );
  });

  const presentCount = filtered.filter((s) => records.get(s.id)?.status === 'present').length;
  const absentCount = filtered.filter((s) => records.get(s.id)?.status === 'absent').length;
  const pct = filtered.length > 0 ? Math.round(((presentCount + absentCount) / filtered.length) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Filters Bar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Session</span>
              <div className="flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-1">
                {(['morning', 'evening'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSession(s)}
                    className={`rounded-lg px-4 py-1.5 text-xs font-bold capitalize transition ${
                      session === s
                        ? 'bg-[#5E4ED8] text-white dark:bg-[#8E7CF0] dark:text-[#15161E]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full sm:w-40"
            />

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Batch</span>
              <select
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3 py-2.5 text-sm text-[var(--text-main)] focus:outline-none"
              >
                <option value="all">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Class</span>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3 py-2.5 text-sm text-[var(--text-main)] focus:outline-none"
              >
                <option value="all">All Classes</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute left-3 top-[33px] h-4 w-4 text-[var(--text-muted)]" />
              <Input
                label="Search"
                placeholder="Name or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full sm:w-48 pl-9"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => exportAttendanceCsv()}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button
              variant="sage"
              size="sm"
              loading={busyId === 'bulk'}
              onClick={markAllPresent}
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark All Present
            </Button>
          </div>
        </div>

        {/* Summary bar */}
        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[var(--border-color)] pt-3 text-xs font-semibold">
          <span className="text-[var(--text-secondary)]">
            Marked: {presentCount + absentCount} / {filtered.length} ({pct}%)
          </span>
          <Badge label={`Present: ${presentCount}`} tone="sage" />
          <Badge label={`Absent: ${absentCount}`} tone="blush" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface-alt)] min-w-[140px]">
            <div
              className="h-full rounded-full bg-[#8AC985] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </Card>

      {/* Register Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <PageLoader />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-xs text-[var(--text-muted)]">
                      No students match these filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((st) => {
                    const rec = records.get(st.id);
                    const bId = resolveBatchId(st);
                    const eff = bId ? getEff(bId) : null;
                    const cancelled = Boolean(eff?.isCancelled);
                    return (
                      <tr key={st.id} className="hover:bg-[var(--bg-surface-alt)]/60 transition">
                        <td className="px-5 py-3 font-bold">{st.name}</td>
                        <td className="tabular-nums px-4 py-3 text-xs text-[var(--text-muted)]">
                          {st.student_id}
                        </td>
                        <td className="px-4 py-3 text-xs">Class {st.class_name}</td>
                        <td className="px-4 py-3">
                          {rec ? (
                            <Badge
                              label={
                                rec.status === 'present'
                                  ? rec.include_time !== false
                                    ? `Present · ${formatTimestampTime(rec.marked_at)}`
                                    : 'Present'
                                  : 'Absent'
                              }
                              tone={rec.status === 'present' ? 'sage' : 'blush'}
                            />
                          ) : cancelled ? (
                            <Badge label="Session Cancelled" tone="blush" />
                          ) : (
                            <Badge label="Unmarked" tone="neutral" />
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {rec ? (
                            <div className="inline-flex gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  const ist = new Date(rec.marked_at).toLocaleTimeString('en-GB', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false,
                                    timeZone: 'Asia/Kolkata',
                                  });
                                  setEditTarget({
                                    record: rec,
                                    student: st,
                                    status: rec.status,
                                    includeTime: rec.include_time !== false,
                                    timeHHMM: normalizeTimeHHMM(ist),
                                  });
                                }}
                              >
                                <Edit3 className="h-3 w-3" /> Edit
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => unmark(rec)}>
                                <RotateCcw className="h-3 w-3" /> Unmark
                              </Button>
                            </div>
                          ) : cancelled ? (
                            <span className="text-xs text-[var(--text-muted)]">Disabled</span>
                          ) : (
                            <div className="inline-flex gap-2">
                              <Button
                                size="sm"
                                variant="sage"
                                loading={busyId === st.id}
                                onClick={() => markSingle(st, 'present')}
                              >
                                <Check className="h-3.5 w-3.5" /> Present
                              </Button>
                              <Button
                                size="sm"
                                variant="blush"
                                loading={busyId === st.id}
                                onClick={() => markSingle(st, 'absent')}
                              >
                                <X className="h-3.5 w-3.5" /> Absent
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editTarget)}
        title="Edit Attendance"
        subtitle={
          editTarget
            ? `${editTarget.student.name} · ${formatDateShort(editTarget.record.date)} · ${editTarget.record.session}`
            : ''
        }
        onClose={() => setEditTarget(null)}
      >
        {editTarget ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {(['present', 'absent'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setEditTarget({ ...editTarget, status: s })}
                  className={`rounded-xl border py-2.5 text-sm font-bold capitalize ${
                    editTarget.status === s
                      ? s === 'present'
                        ? 'border-[#8AC985] bg-[#8AC985] text-[#15161E]'
                        : 'border-[#FFAEC6] bg-[#FFAEC6] text-[#15161E]'
                      : 'border-[var(--border-strong)] text-[var(--text-muted)]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            {editTarget.status === 'present' ? (
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={editTarget.includeTime}
                    onChange={(e) => setEditTarget({ ...editTarget, includeTime: e.target.checked })}
                    className="h-4 w-4 accent-[#8E7CF0]"
                  />
                  Include arrival time in alert
                </label>
                {editTarget.includeTime ? (
                  <Input
                    label="Arrival Time"
                    type="time"
                    value={editTarget.timeHHMM}
                    onChange={(e) => setEditTarget({ ...editTarget, timeHHMM: e.target.value })}
                  />
                ) : null}
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button onClick={saveEdit} loading={busyId === editTarget.student.id}>
                Update & Alert Parent
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
