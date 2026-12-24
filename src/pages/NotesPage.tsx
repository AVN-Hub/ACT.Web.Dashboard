import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  ExternalLink,
  FileText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { insertAndDispatchNotifications } from '../lib/pushHelper';
import {
  Batch,
  NoteRecord,
  NoteTargetType,
  StudentBatch,
  UserProfile,
} from '../types/database';
import {
  extractGoogleDriveFileId,
  formatDateShort,
  formatMonthDay,
  getIstDateOffset,
  getIstDateString,
} from '../lib/utils';
import { Badge, Button, Card, EmptyState, Input, Modal, PageLoader } from '../components/ui';
import { ClassSelect } from '../components/ClassSelect';
import { useDialog } from '../context/DialogContext';

export const NotesPage: React.FC = () => {
  const { confirm, showAlert, toast } = useDialog();
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [studentBatches, setStudentBatches] = useState<StudentBatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<NoteRecord | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [driveInput, setDriveInput] = useState('');
  const [targetType, setTargetType] = useState<NoteTargetType>('all');
  const [targetBatchId, setTargetBatchId] = useState('');
  const [targetClassName, setTargetClassName] = useState('');
  const [targetStudentId, setTargetStudentId] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [visibleUntil, setVisibleUntil] = useState(getIstDateOffset(7));
  const [notifyParents, setNotifyParents] = useState(true);
  const [saving, setSaving] = useState(false);

  const showToast = (msg: string) => toast(msg, 'sage');

  const load = useCallback(async () => {
    try {
      const [nRes, bRes, sRes, sbRes] = await Promise.all([
        supabase.from('notes').select('*').order('created_at', { ascending: false }),
        supabase.from('batches').select('*').order('name'),
        supabase.from('users').select('*').eq('role', 'student').eq('is_active', true).order('name'),
        supabase.from('student_batches').select('*'),
      ]);
      setNotes((nRes.data as NoteRecord[]) ?? []);
      setBatches((bRes.data as Batch[]) ?? []);
      setStudents((sRes.data as UserProfile[]) ?? []);
      setStudentBatches((sbRes.data as StudentBatch[]) ?? []);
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

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.student_id ?? '').toLowerCase().includes(q) ||
        (s.class_name ?? '').toLowerCase().includes(q)
    );
  }, [studentSearch, students]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setSubject('');
    setDriveInput('');
    setTargetType('all');
    setTargetBatchId('');
    setTargetClassName('');
    setTargetStudentId('');
    setStudentSearch('');
    setVisibleUntil(getIstDateOffset(7));
    setNotifyParents(true);
    setShowModal(true);
  };

  const openEdit = (n: NoteRecord) => {
    setEditing(n);
    setTitle(n.title);
    setSubject(n.subject);
    setDriveInput(n.drive_file_id);
    setTargetType(n.target_type);
    setTargetBatchId(n.target_batch_id ?? '');
    setTargetClassName(n.target_class_name ?? '');
    setTargetStudentId(n.target_student_id ?? '');
    setStudentSearch('');
    setVisibleUntil(n.visible_until.slice(0, 10));
    setNotifyParents(false);
    setShowModal(true);
  };

  const resolveRecipients = (): UserProfile[] => {
    if (targetType === 'all') return students;
    if (targetType === 'batch') {
      const ids = new Set(
        studentBatches.filter((sb) => sb.batch_id === targetBatchId).map((sb) => sb.student_id)
      );
      return students.filter((s) => ids.has(s.id) || s.batch_id === targetBatchId);
    }
    if (targetType === 'class') {
      return students.filter((s) => (s.class_name ?? '').trim() === targetClassName.trim());
    }
    return students.filter((s) => s.id === targetStudentId);
  };

  const handleSave = async () => {
    const fileId = extractGoogleDriveFileId(driveInput);
    if (!title.trim() || !subject.trim()) return void showAlert({ title: 'Missing Details', message: 'Title and subject are required.', tone: 'butter' });
    if (!fileId) return void showAlert({ title: 'Invalid Drive Link', message: 'Please paste a valid Google Drive sharing link or file ID.', tone: 'butter' });
    if (!visibleUntil) return void showAlert({ title: 'Expiry Date Required', message: 'Please choose an expiry date for this note.', tone: 'butter' });
    if (targetType === 'batch' && !targetBatchId) return void showAlert({ title: 'Select Batch', message: 'Please select a target batch.', tone: 'butter' });
    if (targetType === 'class' && !targetClassName.trim()) return void showAlert({ title: 'Select Class', message: 'Please select a target class.', tone: 'butter' });
    if (targetType === 'individual' && !targetStudentId) return void showAlert({ title: 'Select Student', message: 'Please select a student.', tone: 'butter' });

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        subject: subject.trim(),
        drive_file_id: fileId,
        target_type: targetType,
        target_batch_id: targetType === 'batch' ? targetBatchId : null,
        target_class_name: targetType === 'class' ? targetClassName.trim() : null,
        target_student_id: targetType === 'individual' ? targetStudentId : null,
        visible_until: visibleUntil,
      };

      let refId = editing?.id ?? null;
      if (editing) {
        const { error } = await supabase.from('notes').update(payload).eq('id', editing.id);
        if (error) throw new Error(error.message);
      } else {
        const { data: inserted, error } = await supabase
          .from('notes')
          .insert({ ...payload, visible_from: getIstDateString() })
          .select()
          .single();
        if (error || !inserted) throw new Error(error?.message ?? 'Failed to save note');
        refId = inserted.id;
      }

      if (notifyParents) {
        const recipients = resolveRecipients();
        if (recipients.length > 0) {
          await insertAndDispatchNotifications(
            recipients.map((s) => ({
              student_id: s.id,
              batch_id: targetType === 'batch' ? targetBatchId : s.batch_id,
              reference_id: refId,
              type: 'note',
              title: editing ? `Note Updated — ${subject.trim()}` : `New Note — ${subject.trim()}`,
              body: `${title.trim()} (${subject.trim()}) is available in the app until ${formatMonthDay(visibleUntil)}.`,
            }))
          );
        }
      }

      setShowModal(false);
      showToast(editing ? 'Note updated.' : 'Note shared & parents notified.');
      await load();
    } catch (e) {
      await showAlert({ title: 'Save Failed', message: e instanceof Error ? e.message : 'Failed to save note', tone: 'blush' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (n: NoteRecord) => {
    const ok = await confirm({
      title: 'Delete Study Note?',
      message: `Delete "${n.title}" (${n.subject})? It will disappear from all student apps immediately.`,
      confirmLabel: 'Delete Note',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    const { error } = await supabase.from('notes').delete().eq('id', n.id);
    if (error) {
      await showAlert({ title: 'Delete Failed', message: error.message, tone: 'blush' });
      return;
    }
    showToast(`Deleted "${n.title}".`);
    await load();
  };

  const targetSummary = (n: NoteRecord) => {
    if (n.target_type === 'all') return 'All Students';
    if (n.target_type === 'batch') return `Batch: ${batches.find((b) => b.id === n.target_batch_id)?.name ?? 'Batch'}`;
    if (n.target_type === 'class') return `Class ${n.target_class_name ?? ''}`;
    return `Student: ${students.find((s) => s.id === n.target_student_id)?.name ?? 'Individual'}`;
  };

  const today = getIstDateString();
  if (loading) return <PageLoader label="Loading study notes..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-muted)]">
          Share time-limited Google Drive PDFs. Parent app enforces view-only watermarked access with screenshot blocking.
        </p>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Share Note
        </Button>
      </div>

      {notes.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No study notes shared"
            subtitle="Paste a Google Drive link to share time-limited PDFs with targeted classes or students."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {notes.map((n) => {
            const expired = n.visible_until.slice(0, 10) < today;
            return (
              <Card key={n.id} className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge label={n.subject} tone="lavender" />
                      <Badge label={targetSummary(n)} tone="neutral" />
                    </div>
                    <Badge
                      label={expired ? `Expired ${formatDateShort(n.visible_until)}` : `Until ${formatMonthDay(n.visible_until)}`}
                      tone={expired ? 'blush' : 'sage'}
                    />
                  </div>
                  <h3 className="text-base font-extrabold">{n.title}</h3>
                  <p className="truncate text-xs text-[var(--text-muted)]">Drive ID: {n.drive_file_id}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]">
                  <a
                    href={`https://drive.google.com/file/d/${n.drive_file_id}/preview`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5E4ED8] hover:underline dark:text-[#A99BF9]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Preview PDF
                  </a>
                  <div className="flex gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => openEdit(n)}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button variant="blush" size="sm" onClick={() => handleDelete(n)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={showModal}
        title={editing ? 'Edit Study Note' : 'Share Study Note'}
        subtitle="Set Google Drive link to 'Anyone with link → Viewer' with download/print disabled."
        onClose={() => setShowModal(false)}
        wide
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Title *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Chapter 4 Formula Sheet"
            />
            <Input
              label="Subject *"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Physics"
            />
          </div>

          <Input
            label="Google Drive Link or File ID *"
            value={driveInput}
            onChange={(e) => setDriveInput(e.target.value)}
            placeholder="https://drive.google.com/file/d/.../view"
            hint={
              extractGoogleDriveFileId(driveInput)
                ? `Detected File ID: ${extractGoogleDriveFileId(driveInput)}`
                : 'Paste full Drive sharing link or file ID'
            }
          />

          <div className="space-y-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-secondary)]">Available Until Date *</span>
              <div className="flex gap-1.5">
                {[7, 15, 30].map((d) => (
                  <Button
                    key={d}
                    variant="secondary"
                    size="sm"
                    onClick={() => setVisibleUntil(getIstDateOffset(d))}
                  >
                    +{d}d
                  </Button>
                ))}
              </div>
            </div>
            <Input type="date" value={visibleUntil} onChange={(e) => setVisibleUntil(e.target.value)} />
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-4">
            <span className="block text-xs font-bold text-[var(--text-secondary)]">Who Can See It?</span>
            <div className="flex gap-2">
              {(
                [
                  ['all', 'All'],
                  ['batch', 'Batch'],
                  ['class', 'Class'],
                  ['individual', '1 Student'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTargetType(k)}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-bold transition ${
                    targetType === k
                      ? 'border-[#5E4ED8] bg-[#5E4ED8] text-white dark:border-[#8E7CF0] dark:bg-[#8E7CF0] dark:text-[#15161E]'
                      : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {targetType === 'batch' ? (
              <select
                value={targetBatchId}
                onChange={(e) => setTargetBatchId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-main)]"
              >
                <option value="">Select batch...</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : null}

            {targetType === 'class' ? (
              <ClassSelect value={targetClassName} onChange={setTargetClassName} extraOptions={classOptions} />
            ) : null}

            {targetType === 'individual' ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search student..."
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-sm text-[var(--text-main)]"
                  />
                </div>
                <select
                  value={targetStudentId}
                  onChange={(e) => setTargetStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-main)]"
                >
                  <option value="">Select student...</option>
                  {filteredStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.student_id}) · Class {s.class_name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={notifyParents}
              onChange={(e) => setNotifyParents(e.target.checked)}
              className="h-4 w-4 rounded accent-[#8E7CF0]"
            />
            Send push notification to targeted parents
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button loading={saving} onClick={handleSave}>
              {editing ? 'Save Changes' : 'Save & Notify'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
