import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Edit3, Plus, Trash2, Trophy } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { insertAndDispatchNotifications } from '../lib/pushHelper';
import { TestMark, TestRecord, UserProfile } from '../types/database';
import { formatDateShort, getIstDateString } from '../lib/utils';
import { useTheme } from '../context/ThemeContext';
import { Badge, Button, Card, EmptyState, Input, Modal, PageLoader } from '../components/ui';
import { ClassSelect } from '../components/ClassSelect';
import { useDialog } from '../context/DialogContext';

interface DraftMark {
  student_id: string;
  name: string;
  code: string;
  score: string;
  absent: boolean;
}

export const TestsPage: React.FC = () => {
  const { isDark } = useTheme();
  const { confirm, showAlert, toast } = useDialog();
  const [tests, setTests] = useState<TestRecord[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Create Test Modal
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [className, setClassName] = useState('');
  const [maxMarks, setMaxMarks] = useState('50');
  const [testDate, setTestDate] = useState(getIstDateString());
  const [drafts, setDrafts] = useState<DraftMark[]>([]);
  const [creating, setCreating] = useState(false);

  // Detail / Edit Modal
  const [selected, setSelected] = useState<TestRecord | null>(null);
  const [detailMarks, setDetailMarks] = useState<(TestMark & { studentName: string; studentCode: string })[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editMax, setEditMax] = useState('');
  const [editDate, setEditDate] = useState('');
  const [notifyMode, setNotifyMode] = useState<'corrected' | 'all' | 'none'>('corrected');
  const [savingDetail, setSavingDetail] = useState(false);
  const [originalMarksSnapshot, setOriginalMarksSnapshot] = useState<Map<string, string>>(new Map());

  const showToast = (msg: string) => toast(msg, 'sage');

  const load = useCallback(async () => {
    try {
      const [tRes, sRes] = await Promise.all([
        supabase.from('tests').select('*').order('test_date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('users').select('*').eq('role', 'student').eq('is_active', true).order('name'),
      ]);
      setTests((tRes.data as TestRecord[]) ?? []);
      setStudents((sRes.data as UserProfile[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const classOptions = useMemo(
    () =>
      Array.from(new Set(students.map((s) => (s.class_name ?? '').trim()).filter(Boolean))).sort(),
    [students]
  );

  // Populate draft rows when class changes in Create modal
  useEffect(() => {
    if (!showCreate) return;
    if (!className.trim()) {
      setDrafts([]);
      return;
    }
    const clsStudents = students.filter((s) => (s.class_name ?? '').trim() === className.trim());
    setDrafts(
      clsStudents.map((s) => ({
        student_id: s.id,
        name: s.name,
        code: s.student_id ?? '—',
        score: '',
        absent: false,
      }))
    );
  }, [className, showCreate, students]);

  const liveStats = useMemo(() => {
    const valid = drafts
      .filter((d) => !d.absent && d.score.trim() !== '' && !Number.isNaN(Number(d.score)))
      .map((d) => Number(d.score));
    if (valid.length === 0) return { avg: 0, high: 0, low: 0, count: 0 };
    const sum = valid.reduce((a, b) => a + b, 0);
    return {
      avg: Number((sum / valid.length).toFixed(1)),
      high: Math.max(...valid),
      low: Math.min(...valid),
      count: valid.length,
    };
  }, [drafts]);

  const handlePublish = async () => {
    const max = Number(maxMarks);
    if (!title.trim() || !subject.trim() || !className.trim() || !max || max <= 0) {
      await showAlert({ title: 'Missing Details', message: 'Title, Subject, Class, and valid Max Marks are required.', tone: 'butter' });
      return;
    }
    if (drafts.length === 0) {
      await showAlert({ title: 'No Students Found', message: 'No active students found in this class.', tone: 'butter' });
      return;
    }
    for (const d of drafts) {
      if (!d.absent) {
        const sc = Number(d.score);
        if (d.score.trim() === '' || Number.isNaN(sc) || sc < 0 || sc > max) {
          await showAlert({ title: 'Invalid Score', message: `Please enter a valid score (0–${max}) or mark Absent for ${d.name}.`, tone: 'butter' });
          return;
        }
      }
    }

    setCreating(true);
    try {
      const { data: created, error: tErr } = await supabase
        .from('tests')
        .insert({
          title: title.trim(),
          subject: subject.trim(),
          class_name: className.trim(),
          max_marks: max,
          test_date: testDate,
          section_avg: liveStats.avg,
          section_high: liveStats.high,
          section_low: liveStats.low,
          is_published: true,
        })
        .select()
        .single();
      if (tErr || !created) throw new Error(tErr?.message ?? 'Failed to create test');

      const markRows = drafts.map((d) => ({
        test_id: created.id,
        student_id: d.student_id,
        marks_obtained: d.absent ? null : Number(d.score),
        status: d.absent ? 'absent' : 'present',
      }));
      const { error: mErr } = await supabase.from('test_marks').insert(markRows);
      if (mErr) throw new Error(mErr.message);

      // Push results to parents
      const notifs = drafts.map((d) => ({
        student_id: d.student_id,
        reference_id: created.id,
        type: 'marks' as const,
        title: `${subject.trim()} Result Published`,
        body: d.absent
          ? `${subject.trim()} (${title.trim()}) · ${formatDateShort(testDate)} — ${d.name}: Absent. Class ${className.trim()} Stats: Avg: ${liveStats.avg} · Highest: ${liveStats.high} · Lowest: ${liveStats.low}.`
          : `${subject.trim()} (${title.trim()}) · ${formatDateShort(testDate)} — ${d.name}: ${d.score}/${max}. Class ${className.trim()} Stats: Avg: ${liveStats.avg} · Highest: ${liveStats.high} · Lowest: ${liveStats.low}.`,
      }));
      await insertAndDispatchNotifications(notifs);

      setShowCreate(false);
      setTitle('');
      setSubject('');
      setClassName('');
      showToast(`Published "${title.trim()}" and notified ${notifs.length} parents.`);
      await load();
    } catch (e) {
      await showAlert({ title: 'Publish Failed', message: e instanceof Error ? e.message : 'Failed to publish test', tone: 'blush' });
    } finally {
      setCreating(false);
    }
  };

  const openDetail = async (t: TestRecord) => {
    setSelected(t);
    setEditTitle(t.title);
    setEditSubject(t.subject);
    setEditMax(String(t.max_marks));
    setEditDate(t.test_date);
    setNotifyMode('corrected');
    setDetailLoading(true);
    try {
      const { data } = await supabase
        .from('test_marks')
        .select('*')
        .eq('test_id', t.id);
      const uMap = new Map(students.map((s) => [s.id, s]));
      const rows = ((data as TestMark[]) ?? []).map((m) => {
        const u = uMap.get(m.student_id);
        return {
          ...m,
          studentName: u?.name ?? 'Student',
          studentCode: u?.student_id ?? '—',
        };
      });
      rows.sort((a, b) => a.studentName.localeCompare(b.studentName));
      setDetailMarks(rows);
      const snap = new Map<string, string>();
      rows.forEach((r) => snap.set(r.id, `${r.status}|${r.marks_obtained ?? ''}`));
      setOriginalMarksSnapshot(snap);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveDetail = async () => {
    if (!selected) return;
    const max = Number(editMax);
    if (!editTitle.trim() || !editSubject.trim() || !max || max <= 0) {
      await showAlert({ title: 'Missing Details', message: 'Valid title, subject, and max marks are required.', tone: 'butter' });
      return;
    }
    for (const m of detailMarks) {
      if (m.status !== 'absent') {
        if (m.marks_obtained === null || m.marks_obtained === undefined || Number.isNaN(Number(m.marks_obtained))) {
          await showAlert({
            title: 'Incomplete Score',
            message: `Please enter a valid mark (0–${max}) or mark Absent for ${m.studentName}.`,
            tone: 'butter',
          });
          return;
        }
        const val = Number(m.marks_obtained);
        if (val < 0 || val > max) {
          await showAlert({
            title: 'Invalid Score',
            message: `${m.studentName}'s mark (${val}) cannot exceed Max Marks (${max}).`,
            tone: 'blush',
          });
          return;
        }
      }
    }
    setSavingDetail(true);
    try {
      const changedStudentIds: string[] = [];
      for (const m of detailMarks) {
        const key = `${m.status}|${m.marks_obtained ?? ''}`;
        if (originalMarksSnapshot.get(m.id) !== key) {
          changedStudentIds.push(m.student_id);
          await supabase
            .from('test_marks')
            .update({
              marks_obtained: m.status === 'absent' ? null : Number(m.marks_obtained ?? 0),
              status: m.status,
            })
            .eq('id', m.id);
        }
      }

      await supabase
        .from('tests')
        .update({
          title: editTitle.trim(),
          subject: editSubject.trim(),
          max_marks: max,
          test_date: editDate,
        })
        .eq('id', selected.id);

      // Recompute authoritative stats via RPC
      const { data: rpcStats } = await supabase.rpc('recalculate_test_stats', {
        p_test_id: selected.id,
      });

      const valid = detailMarks
        .filter((m) => m.status === 'present' && m.marks_obtained != null)
        .map((m) => Number(m.marks_obtained));
      const fallbackAvg = valid.length ? Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1)) : 0;
      const avg = rpcStats?.section_avg ?? fallbackAvg;
      const high = rpcStats?.section_high ?? (valid.length ? Math.max(...valid) : 0);
      const low = rpcStats?.section_low ?? (valid.length ? Math.min(...valid) : 0);

      const targets =
        notifyMode === 'all'
          ? detailMarks
          : notifyMode === 'corrected'
          ? detailMarks.filter((m) => changedStudentIds.includes(m.student_id))
          : [];

      if (targets.length > 0) {
        await insertAndDispatchNotifications(
          targets.map((m) => ({
            student_id: m.student_id,
            reference_id: selected.id,
            type: 'marks' as const,
            title: `Updated Result — ${editSubject.trim()}`,
            body: `Updated Result — ${editSubject.trim()} (${editTitle.trim()}): ${m.studentName}: ${
              m.status === 'absent' ? 'Absent' : `${m.marks_obtained}/${max}`
            }. Updated Class ${selected.class_name} Stats: Avg: ${avg} · Highest: ${high} · Lowest: ${low}.`,
          }))
        );
      }

      setSelected(null);
      showToast(`Saved updates${targets.length ? ` & notified ${targets.length} parent(s)` : ''}.`);
      await load();
    } catch (e) {
      await showAlert({ title: 'Update Failed', message: e instanceof Error ? e.message : 'Failed to update test', tone: 'blush' });
    } finally {
      setSavingDetail(false);
    }
  };

  const handleDeleteTest = async (t: TestRecord) => {
    const ok = await confirm({
      title: 'Delete Test?',
      message: `Delete "${t.title}" (${t.subject})? All student marks and notifications for this test will be permanently removed.`,
      confirmLabel: 'Delete Test',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    const { error } = await supabase.from('tests').delete().eq('id', t.id);
    if (error) {
      await showAlert({ title: 'Delete Failed', message: error.message, tone: 'blush' });
      return;
    }
    setSelected(null);
    showToast(`Deleted "${t.title}".`);
    await load();
  };

  const scoreDistChart = useMemo(() => {
    if (!selected || detailMarks.length === 0) return [];
    return detailMarks
      .filter((m) => m.status === 'present' && m.marks_obtained != null)
      .map((m) => ({
        name: m.studentName.split(' ')[0],
        score: Number(m.marks_obtained),
      }))
      .sort((a, b) => b.score - a.score);
  }, [detailMarks, selected]);

  if (loading) return <PageLoader label="Loading tests & results..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-muted)]">
          Showing {tests.length} published test(s). Parents only see their own child&apos;s mark + class stats.
        </p>
        <Button onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" />
          New Test & Publish
        </Button>
      </div>

      {tests.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Trophy className="h-6 w-6" />}
            title="No tests published yet"
            subtitle="Create a test to record marks and instantly share class stats with parents."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {tests.map((t) => (
            <Card key={t.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge label={t.subject} tone="lavender" />
                    <Badge label={`Class ${t.class_name}`} tone="neutral" />
                  </div>
                  <h3 className="mt-2 text-base font-extrabold">{t.title}</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {formatDateShort(t.test_date)} · Max {t.max_marks} marks
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Button variant="secondary" size="sm" onClick={() => openDetail(t)}>
                    <Edit3 className="h-3.5 w-3.5" />
                    View / Edit
                  </Button>
                  <Button variant="blush" size="sm" onClick={() => handleDeleteTest(t)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[#F0EEFC] px-3 py-2 text-center dark:bg-[#2E2A4A]">
                  <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Class Avg</p>
                  <p className="text-sm font-black text-[#5E4ED8] dark:text-[#A99BF9]">{t.section_avg ?? '—'}</p>
                </div>
                <div className="rounded-xl bg-[#EAF6E9] px-3 py-2 text-center dark:bg-[#203122]">
                  <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Highest</p>
                  <p className="text-sm font-black text-[#2E7330] dark:text-[#8AC985]">{t.section_high ?? '—'}</p>
                </div>
                <div className="rounded-xl bg-[#FFEBF1] px-3 py-2 text-center dark:bg-[#3A232B]">
                  <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Lowest</p>
                  <p className="text-sm font-black text-[#B5335E] dark:text-[#FFAEC6]">{t.section_low ?? '—'}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Test Modal */}
      <Modal
        open={showCreate}
        title="Publish New Test"
        subtitle="Scores auto-calculate Class Avg, Highest & Lowest (excluding absent students)."
        onClose={() => setShowCreate(false)}
        wide
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Test Title *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Unit Test 3"
            />
            <Input
              label="Subject *"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Mathematics"
            />
            <ClassSelect value={className} onChange={setClassName} extraOptions={classOptions} />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Max Marks *"
                type="number"
                value={maxMarks}
                onChange={(e) => setMaxMarks(e.target.value)}
              />
              <Input
                label="Test Date *"
                type="date"
                value={testDate}
                onChange={(e) => setTestDate(e.target.value)}
              />
            </div>
          </div>

          {className ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D5CEF7] bg-[#F0EEFC] px-4 py-2.5 text-xs font-bold dark:border-[#474074] dark:bg-[#2E2A4A]">
                <span>Live Preview ({liveStats.count} scored):</span>
                <span className="text-[#5E4ED8] dark:text-[#A99BF9]">
                  Avg: {liveStats.avg} · High: {liveStats.high} · Low: {liveStats.low}
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--border-color)] divide-y divide-[var(--border-color)]">
                {drafts.length === 0 ? (
                  <p className="p-4 text-xs text-[var(--text-muted)]">No active students in Class {className}.</p>
                ) : (
                  drafts.map((d, idx) => (
                    <div key={d.student_id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div>
                        <p className="text-sm font-bold">{d.name}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{d.code}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={Number(maxMarks) > 0 ? Number(maxMarks) : undefined}
                          step="any"
                          disabled={d.absent}
                          value={d.score}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              setDrafts((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, score: '' } : x))
                              );
                              return;
                            }
                            const val = Number(raw);
                            const max = Number(maxMarks);
                            if (Number.isNaN(val) || val < 0) return;
                            if (max > 0 && val > max) {
                              toast(`Score cannot exceed Max Marks (${max}).`, 'butter');
                              return;
                            }
                            setDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, score: raw } : x))
                            );
                          }}
                          placeholder={`0–${maxMarks}`}
                          className={`w-24 rounded-lg border px-2.5 py-1.5 text-sm text-[var(--text-main)] disabled:opacity-40 bg-[var(--bg-surface-alt)] ${
                            !d.absent && d.score !== '' && Number(maxMarks) > 0 && Number(d.score) > Number(maxMarks)
                              ? 'border-[#C23867] dark:border-[#FFAEC6]'
                              : 'border-[var(--border-strong)]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDrafts((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, absent: !x.absent, score: '' } : x
                              )
                            )
                          }
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition ${
                            d.absent
                              ? 'border-[#FFAEC6] bg-[#FFEBF1] text-[#B5335E] dark:border-[#703D4F] dark:bg-[#3A232B] dark:text-[#FFAEC6]'
                              : 'border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-[var(--text-muted)]'
                          }`}
                        >
                          Absent
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button loading={creating} onClick={handlePublish}>
              Save & Publish Results
            </Button>
          </div>
        </div>
      </Modal>

      {/* Detail / Edit Test Modal */}
      <Modal
        open={Boolean(selected)}
        title={selected ? `${selected.subject} — ${selected.title}` : ''}
        subtitle={selected ? `Class ${selected.class_name} · ${formatDateShort(selected.test_date)}` : ''}
        onClose={() => setSelected(null)}
        wide
      >
        {detailLoading ? (
          <PageLoader label="Loading marks..." />
        ) : selected ? (
          <div className="space-y-5">
            {scoreDistChart.length > 0 ? (
              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-4">
                <p className="mb-2 text-xs font-bold uppercase text-[var(--text-muted)]">
                  Score Distribution
                </p>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scoreDistChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#323442' : '#E5E6EE'} vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: isDark ? '#9A9DAF' : '#66697B', fontSize: 11 }} />
                      <YAxis domain={[0, Number(editMax) || selected.max_marks]} tick={{ fill: isDark ? '#9A9DAF' : '#66697B', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          background: isDark ? '#23242E' : '#FFFFFF',
                          border: `1px solid ${isDark ? '#3C3F51' : '#D4D6E2'}`,
                          borderRadius: 12,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="score" fill={isDark ? '#8E7CF0' : '#5E4ED8'} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Input label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              <Input label="Subject" value={editSubject} onChange={(e) => setEditSubject(e.target.value)} />
              <Input label="Max Marks" type="number" value={editMax} onChange={(e) => setEditMax(e.target.value)} />
              <Input label="Date" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
            </div>

            <div className="max-h-64 overflow-y-auto rounded-xl border border-[var(--border-color)] divide-y divide-[var(--border-color)]">
              {detailMarks.map((m, idx) => (
                <div key={m.id} className="flex items-center justify-between px-4 py-2.5">
                  <div>
                    <p className="text-sm font-bold">{m.studentName}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{m.studentCode}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={Number(editMax) > 0 ? Number(editMax) : undefined}
                      step="any"
                      disabled={m.status === 'absent'}
                      value={m.marks_obtained ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setDetailMarks((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, marks_obtained: null } : x))
                          );
                          return;
                        }
                        const val = Number(raw);
                        const max = Number(editMax);
                        if (Number.isNaN(val) || val < 0) return;
                        if (max > 0 && val > max) {
                          toast(`Score cannot exceed Max Marks (${max}).`, 'butter');
                          return;
                        }
                        setDetailMarks((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, marks_obtained: val } : x))
                        );
                      }}
                      placeholder={`0–${editMax}`}
                      className={`w-24 rounded-lg border px-2.5 py-1.5 text-sm text-[var(--text-main)] disabled:opacity-40 bg-[var(--bg-surface-alt)] ${
                        m.status !== 'absent' && m.marks_obtained !== null && Number(editMax) > 0 && Number(m.marks_obtained) > Number(editMax)
                          ? 'border-[#C23867] dark:border-[#FFAEC6]'
                          : 'border-[var(--border-strong)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDetailMarks((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? {
                                  ...x,
                                  status: x.status === 'absent' ? 'present' : 'absent',
                                  marks_obtained: x.status === 'absent' ? x.marks_obtained : null,
                                }
                              : x
                          )
                        )
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition ${
                        m.status === 'absent'
                          ? 'border-[#FFAEC6] bg-[#FFEBF1] text-[#B5335E] dark:border-[#703D4F] dark:bg-[#3A232B] dark:text-[#FFAEC6]'
                          : 'border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-[var(--text-muted)]'
                      }`}
                    >
                      {m.status === 'absent' ? 'Absent' : 'Present'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-3.5">
              <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">Parent Notification</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['corrected', 'Notify Corrected Only'],
                    ['all', 'Notify Entire Class'],
                    ['none', 'Save Quietly'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setNotifyMode(k)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition ${
                      notifyMode === k
                        ? 'border-[#5E4ED8] bg-[#5E4ED8] text-white dark:border-[#8E7CF0] dark:bg-[#8E7CF0] dark:text-[#15161E]'
                        : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button variant="blush" size="sm" onClick={() => handleDeleteTest(selected)}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete Test
              </Button>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
                <Button loading={savingDetail} onClick={handleSaveDetail}>
                  Save & Recalculate Stats
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
