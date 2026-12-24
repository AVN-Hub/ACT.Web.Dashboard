import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Download,
  Edit3,
  Layers,
  Monitor,
  Moon,
  Plus,
  Sun,
  Trash2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { exportAttendanceCsv, exportFeesCsv, exportStudentsCsv } from '../lib/csv';
import { Batch, ClassRecord } from '../types/database';
import { formatTime12h, normalizeTimeHHMM } from '../lib/utils';
import { ThemeMode, useTheme } from '../context/ThemeContext';
import { Badge, Button, Card, Input, Modal, PageLoader } from '../components/ui';
import { ClassSelect } from '../components/ClassSelect';
import { useDialog } from '../context/DialogContext';

export const SettingsPage: React.FC = () => {
  const { themeMode, setThemeMode } = useTheme();
  const { confirm, showAlert, toast } = useDialog();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Batch modal
  const [showBatch, setShowBatch] = useState(false);
  const [editBatch, setEditBatch] = useState<Batch | null>(null);
  const [bName, setBName] = useState('');
  const [mStart, setMStart] = useState('');
  const [mEnd, setMEnd] = useState('');
  const [eStart, setEStart] = useState('');
  const [eEnd, setEEnd] = useState('');
  const [savingBatch, setSavingBatch] = useState(false);

  // Class modal
  const [showClass, setShowClass] = useState(false);
  const [editClass, setEditClass] = useState<ClassRecord | null>(null);
  const [cName, setCName] = useState('');
  const [savingClass, setSavingClass] = useState(false);

  // Bulk promote
  const [fromClass, setFromClass] = useState('');
  const [toClass, setToClass] = useState('');
  const [promoting, setPromoting] = useState(false);

  // CSV export busy
  const [exporting, setExporting] = useState<string | null>(null);

  const showToast = (msg: string) => toast(msg, 'sage');

  const load = useCallback(async () => {
    try {
      const [bRes, cRes] = await Promise.all([
        supabase.from('batches').select('*').order('name'),
        supabase.from('classes').select('*').order('name'),
      ]);
      setBatches((bRes.data as Batch[]) ?? []);
      setClasses((cRes.data as ClassRecord[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openBatch = (b: Batch | null) => {
    setEditBatch(b);
    setBName(b?.name ?? '');
    setMStart(b ? normalizeTimeHHMM(b.morning_start) : '');
    setMEnd(b ? normalizeTimeHHMM(b.morning_end) : '');
    setEStart(b ? normalizeTimeHHMM(b.evening_start) : '');
    setEEnd(b ? normalizeTimeHHMM(b.evening_end) : '');
    setShowBatch(true);
  };

  const saveBatch = async () => {
    if (!bName.trim()) return void showAlert({ title: 'Missing Details', message: 'Batch name is required.', tone: 'butter' });
    if (!mStart && !eStart) return void showAlert({ title: 'Missing Timings', message: 'Configure at least a Morning or Evening slot.', tone: 'butter' });
    setSavingBatch(true);
    try {
      const payload = {
        name: bName.trim(),
        morning_start: mStart || null,
        morning_end: mEnd || null,
        evening_start: eStart || null,
        evening_end: eEnd || null,
      };
      if (editBatch) {
        const { error } = await supabase.from('batches').update(payload).eq('id', editBatch.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from('batches').insert(payload);
        if (error) throw new Error(error.message);
      }
      setShowBatch(false);
      showToast(editBatch ? 'Batch updated.' : 'Batch created.');
      await load();
    } catch (e) {
      await showAlert({ title: 'Save Failed', message: e instanceof Error ? e.message : 'Failed to save batch', tone: 'blush' });
    } finally {
      setSavingBatch(false);
    }
  };

  const deleteBatch = async (b: Batch) => {
    const ok = await confirm({
      title: 'Delete Batch?',
      message: `Delete batch "${b.name}"? Students enrolled in it should be reassigned first.`,
      confirmLabel: 'Delete Batch',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    const { error } = await supabase.from('batches').delete().eq('id', b.id);
    if (error) return void showAlert({ title: 'Delete Failed', message: error.message, tone: 'blush' });
    showToast(`Deleted batch "${b.name}".`);
    await load();
  };

  const openClass = (c: ClassRecord | null) => {
    setEditClass(c);
    setCName(c?.name ?? '');
    setShowClass(true);
  };

  const saveClass = async () => {
    const trimmed = cName.trim();
    if (!trimmed) return void showAlert({ title: 'Missing Name', message: 'Class name is required.', tone: 'butter' });
    setSavingClass(true);
    try {
      if (editClass) {
        const oldName = editClass.name;
        const { error } = await supabase.from('classes').update({ name: trimmed }).eq('id', editClass.id);
        if (error) throw new Error(error.message);
        if (oldName !== trimmed) {
          await supabase.from('users').update({ class_name: trimmed }).eq('class_name', oldName);
          await supabase.from('tests').update({ class_name: trimmed }).eq('class_name', oldName);
          await supabase.from('notes').update({ target_class_name: trimmed }).eq('target_class_name', oldName);
          await supabase.from('notices').update({ target_class_name: trimmed }).eq('target_class_name', oldName);
        }
      } else {
        const { error } = await supabase.from('classes').insert({ name: trimmed });
        if (error) throw new Error(error.message);
      }
      setShowClass(false);
      showToast(editClass ? 'Class renamed & synced.' : 'Class created.');
      await load();
    } catch (e) {
      await showAlert({ title: 'Save Failed', message: e instanceof Error ? e.message : 'Failed to save class', tone: 'blush' });
    } finally {
      setSavingClass(false);
    }
  };

  const deleteClass = async (c: ClassRecord) => {
    const ok = await confirm({
      title: 'Remove Class?',
      message: `Remove Class "${c.name}" from the dropdown list? Existing students will keep their label.`,
      confirmLabel: 'Remove Class',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    const { error } = await supabase.from('classes').delete().eq('id', c.id);
    if (error) return void showAlert({ title: 'Delete Failed', message: error.message, tone: 'blush' });
    showToast(`Removed Class "${c.name}".`);
    await load();
  };

  const handleBulkPromote = async () => {
    if (!fromClass.trim() || !toClass.trim()) return void showAlert({ title: 'Select Classes', message: 'Select both From Class and To Class.', tone: 'butter' });
    if (fromClass.trim().toLowerCase() === toClass.trim().toLowerCase()) {
      return void showAlert({ title: 'Invalid Selection', message: 'From and To classes must be different.', tone: 'butter' });
    }
    const ok = await confirm({
      title: 'Promote All Students?',
      message: `Promote ALL active students from Class "${fromClass}" to Class "${toClass}"?`,
      confirmLabel: 'Promote Students',
      tone: 'primary',
      icon: 'info',
    });
    if (!ok) return;
    setPromoting(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-students', {
        body: { action: 'bulk_promote', from_class: fromClass.trim(), to_class: toClass.trim() },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message);
      showToast(`Promoted ${data.count ?? 0} student(s) to Class ${toClass.trim()}.`);
      setFromClass('');
      setToClass('');
    } catch (e) {
      await showAlert({ title: 'Promotion Failed', message: e instanceof Error ? e.message : 'Bulk promote failed', tone: 'blush' });
    } finally {
      setPromoting(false);
    }
  };

  const runExport = async (kind: 'students' | 'attendance' | 'fees') => {
    setExporting(kind);
    try {
      const count =
        kind === 'students'
          ? await exportStudentsCsv()
          : kind === 'attendance'
          ? await exportAttendanceCsv()
          : await exportFeesCsv();
      showToast(`Exported ${count} ${kind} rows to CSV.`);
    } catch (e) {
      await showAlert({ title: 'Export Failed', message: e instanceof Error ? e.message : 'CSV export failed', tone: 'blush' });
    } finally {
      setExporting(null);
    }
  };

  if (loading) return <PageLoader label="Loading settings..." />;

  return (
    <div className="space-y-6">
      {/* Appearance */}
      <Card className="p-6">
        <h3 className="text-sm font-extrabold">Appearance</h3>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Matches your ATC Portal mobile palette (Obsidian + Pastel Lavender/Sage/Butter/Blush).
        </p>
        <div className="mt-4 flex max-w-md gap-2">
          {(
            [
              ['light', Sun, 'Light'],
              ['dark', Moon, 'Dark'],
              ['system', Monitor, 'System'],
            ] as [ThemeMode, React.ComponentType<{ className?: string }>, string][]
          ).map(([mode, Icon, label]) => (
            <button
              key={mode}
              onClick={() => setThemeMode(mode)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition ${
                themeMode === mode
                  ? 'border-[#5E4ED8] bg-[#F0EEFC] text-[#5E4ED8] dark:border-[#8E7CF0] dark:bg-[#2E2A4A] dark:text-[#A99BF9]'
                  : 'border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </Card>

      {/* Batches */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold">Batches & Default Timings</h3>
            <p className="text-xs text-[var(--text-muted)]">Configure Morning and Evening session hours once.</p>
          </div>
          <Button size="sm" onClick={() => openBatch(null)}>
            <Plus className="h-4 w-4" />
            Add Batch
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {batches.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-4"
            >
              <div className="space-y-1">
                <p className="text-sm font-bold">{b.name}</p>
                <div className="flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                  {b.morning_start && b.morning_end ? (
                    <Badge label={`AM: ${formatTime12h(b.morning_start)}–${formatTime12h(b.morning_end)}`} tone="butter" />
                  ) : null}
                  {b.evening_start && b.evening_end ? (
                    <Badge label={`PM: ${formatTime12h(b.evening_start)}–${formatTime12h(b.evening_end)}`} tone="lavender" />
                  ) : null}
                </div>
              </div>
              <div className="flex gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => openBatch(b)}>
                  <Edit3 className="h-3.5 w-3.5" />
                </Button>
                <Button variant="blush" size="sm" onClick={() => deleteBatch(b)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Classes */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold">Classes Directory</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Powers searchable dropdowns across Students, Tests, Notices & Notes. Renaming syncs everywhere.
            </p>
          </div>
          <Button size="sm" onClick={() => openClass(null)}>
            <Plus className="h-4 w-4" />
            Add Class
          </Button>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {classes.map((c) => (
            <div
              key={c.id}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] px-3.5 py-2"
            >
              <Layers className="h-3.5 w-3.5 text-[#8E7CF0]" />
              <span className="text-sm font-bold">Class {c.name}</span>
              <button
                onClick={() => openClass(c)}
                className="ml-1 text-[var(--text-muted)] hover:text-[#8E7CF0]"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => deleteClass(c)}
                className="text-[var(--text-muted)] hover:text-[#FFAEC6]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </Card>

      {/* Bulk Promote */}
      <Card className="p-6 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold">Year-End Bulk Promote</h3>
          <p className="text-xs text-[var(--text-muted)]">
            Move all active students from one class to the next in one click.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-end">
          <ClassSelect label="From Class" value={fromClass} onChange={setFromClass} allowCreate={false} />
          <ClassSelect label="To Class" value={toClass} onChange={setToClass} />
          <Button loading={promoting} onClick={handleBulkPromote}>
            <ArrowUpCircle className="h-4 w-4" />
            Promote Students
          </Button>
        </div>
      </Card>

      {/* CSV Backups */}
      <Card className="p-6 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold">Local CSV Backups</h3>
          <p className="text-xs text-[var(--text-muted)]">
            Download clean CSV backups directly to your desktop.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            loading={exporting === 'students'}
            onClick={() => runExport('students')}
          >
            <Download className="h-4 w-4" />
            Export Students CSV
          </Button>
          <Button
            variant="secondary"
            loading={exporting === 'attendance'}
            onClick={() => runExport('attendance')}
          >
            <Download className="h-4 w-4" />
            Export Attendance CSV
          </Button>
          <Button
            variant="secondary"
            loading={exporting === 'fees'}
            onClick={() => runExport('fees')}
          >
            <Download className="h-4 w-4" />
            Export Fee Ledger CSV
          </Button>
        </div>
      </Card>

      {/* Batch Modal */}
      <Modal
        open={showBatch}
        title={editBatch ? `Edit Batch — ${editBatch.name}` : 'Create New Batch'}
        onClose={() => setShowBatch(false)}
      >
        <div className="space-y-4">
          <Input label="Batch Name *" value={bName} onChange={(e) => setBName(e.target.value)} placeholder="e.g., Morning Regular" />
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-3.5 space-y-3">
            <p className="text-xs font-bold text-[var(--text-secondary)]">Morning Session (optional)</p>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Start" type="time" value={mStart} onChange={(e) => setMStart(e.target.value)} />
              <Input label="End" type="time" value={mEnd} onChange={(e) => setMEnd(e.target.value)} />
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-3.5 space-y-3">
            <p className="text-xs font-bold text-[var(--text-secondary)]">Evening Session (optional)</p>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Start" type="time" value={eStart} onChange={(e) => setEStart(e.target.value)} />
              <Input label="End" type="time" value={eEnd} onChange={(e) => setEEnd(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowBatch(false)}>
              Cancel
            </Button>
            <Button loading={savingBatch} onClick={saveBatch}>
              Save Batch
            </Button>
          </div>
        </div>
      </Modal>

      {/* Class Modal */}
      <Modal
        open={showClass}
        title={editClass ? 'Rename Class' : 'Add New Class'}
        onClose={() => setShowClass(false)}
      >
        <div className="space-y-4">
          <Input
            label="Class Name *"
            value={cName}
            onChange={(e) => setCName(e.target.value)}
            placeholder="e.g., 10th, 12th, NEET"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowClass(false)}>
              Cancel
            </Button>
            <Button loading={savingClass} onClick={saveClass}>
              {editClass ? 'Rename & Sync' : 'Add Class'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
