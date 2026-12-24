import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ImagePlus,
  Megaphone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { insertAndDispatchNotifications } from '../lib/pushHelper';
import {
  Batch,
  NoteTargetType,
  NoticeCategory,
  NoticeRecord,
  StudentBatch,
  UserProfile,
} from '../types/database';
import { formatRelativeTime } from '../lib/utils';
import { Badge, Button, Card, EmptyState, Input, Modal, PageLoader, Textarea } from '../components/ui';
import { ClassSelect } from '../components/ClassSelect';
import { useDialog } from '../context/DialogContext';

const CAT_BADGE: Record<NoticeCategory, { label: string; tone: 'butter' | 'blush' | 'lavender' }> = {
  congratulation: { label: 'Congratulations', tone: 'butter' },
  important: { label: 'Important', tone: 'blush' },
  general: { label: 'General Notice', tone: 'lavender' },
};

export const NoticesPage: React.FC = () => {
  const { confirm, showAlert, toast } = useDialog();
  const [notices, setNotices] = useState<NoticeRecord[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [studentBatches, setStudentBatches] = useState<StudentBatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [category, setCategory] = useState<NoticeCategory>('congratulation');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetType, setTargetType] = useState<NoteTargetType>('all');
  const [targetBatchId, setTargetBatchId] = useState('');
  const [targetClassName, setTargetClassName] = useState('');
  const [targetStudentId, setTargetStudentId] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const showToast = (msg: string) => toast(msg, 'sage');

  const load = useCallback(async () => {
    try {
      const [nRes, bRes, sRes, sbRes] = await Promise.all([
        supabase.from('notices').select('*').order('created_at', { ascending: false }),
        supabase.from('batches').select('*').order('name'),
        supabase.from('users').select('*').eq('role', 'student').eq('is_active', true).order('name'),
        supabase.from('student_batches').select('*'),
      ]);
      setNotices((nRes.data as NoticeRecord[]) ?? []);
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

  const onPickFile = (file: File | null) => {
    if (!file) {
      setImageFile(null);
      setImagePreview(null);
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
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

  const handlePublish = async () => {
    if (!title.trim() || !body.trim()) {
      await showAlert({ title: 'Missing Details', message: 'Title and message are required.', tone: 'butter' });
      return;
    }
    if (targetType === 'batch' && !targetBatchId) return void showAlert({ title: 'Select Batch', message: 'Please select a target batch.', tone: 'butter' });
    if (targetType === 'class' && !targetClassName.trim()) return void showAlert({ title: 'Select Class', message: 'Please select a target class.', tone: 'butter' });
    if (targetType === 'individual' && !targetStudentId) return void showAlert({ title: 'Select Student', message: 'Please select a student.', tone: 'butter' });

    setSaving(true);
    try {
      let imageUrl: string | null = null;
      if (imageFile) {
        const ext = imageFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const path = `notices/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('notice-images')
          .upload(path, imageFile, { contentType: imageFile.type || 'image/jpeg', upsert: false });
        if (upErr) throw new Error(`Image upload failed: ${upErr.message}`);
        const { data: pub } = supabase.storage.from('notice-images').getPublicUrl(path);
        imageUrl = pub.publicUrl;
      }

      const { data: inserted, error: iErr } = await supabase
        .from('notices')
        .insert({
          title: title.trim(),
          body: body.trim(),
          category,
          image_url: imageUrl,
          target_type: targetType,
          target_batch_id: targetType === 'batch' ? targetBatchId : null,
          target_class_name: targetType === 'class' ? targetClassName.trim() : null,
          target_student_id: targetType === 'individual' ? targetStudentId : null,
        })
        .select()
        .single();
      if (iErr || !inserted) throw new Error(iErr?.message ?? 'Failed to publish notice');

      const recipients = resolveRecipients();
      if (recipients.length > 0) {
        await insertAndDispatchNotifications(
          recipients.map((s) => ({
            student_id: s.id,
            batch_id: targetType === 'batch' ? targetBatchId : s.batch_id,
            reference_id: inserted.id,
            type: 'notice',
            title: `${category === 'congratulation' ? '🏆 ' : category === 'important' ? '⚠️ ' : '📢 '}${title.trim()}`,
            body: imageUrl ? `${body.trim()} (Tap to view attached image)` : body.trim(),
          }))
        );
      }

      setShowCreate(false);
      setTitle('');
      setBody('');
      onPickFile(null);
      showToast(`Notice published & pushed to ${recipients.length} parent(s).`);
      await load();
    } catch (e) {
      await showAlert({ title: 'Publish Failed', message: e instanceof Error ? e.message : 'Failed to publish notice', tone: 'blush' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (n: NoticeRecord) => {
    const ok = await confirm({
      title: 'Delete Notice?',
      message: `Delete "${n.title}"? Parents will no longer see this notice or its notification.`,
      confirmLabel: 'Delete Notice',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    try {
      if (n.image_url && n.image_url.includes('/notice-images/')) {
        const rawPath = n.image_url.split('/notice-images/')[1]?.split('?')[0];
        if (rawPath) {
          await supabase.storage.from('notice-images').remove([decodeURIComponent(rawPath)]).catch(() => {});
        }
      }
      const { error } = await supabase.from('notices').delete().eq('id', n.id);
      if (error) throw new Error(error.message);
      showToast('Notice deleted.');
      await load();
    } catch (e) {
      await showAlert({ title: 'Delete Failed', message: e instanceof Error ? e.message : 'Failed to delete notice', tone: 'blush' });
    }
  };

  const targetSummary = (n: NoticeRecord) => {
    if (n.target_type === 'all') return 'All Students';
    if (n.target_type === 'batch') return `Batch: ${batches.find((b) => b.id === n.target_batch_id)?.name ?? 'Batch'}`;
    if (n.target_type === 'class') return `Class ${n.target_class_name ?? ''}`;
    return `Student: ${students.find((s) => s.id === n.target_student_id)?.name ?? 'Individual'}`;
  };

  if (loading) return <PageLoader label="Loading notices..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-muted)]">
          Send congratulations, important announcements, or image posters to parents.
        </p>
        <Button onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" />
          Post Notice
        </Button>
      </div>

      {notices.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Megaphone className="h-6 w-6" />}
            title="No notices posted"
            subtitle="Create your first announcement or congratulation card."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {notices.map((n) => (
            <Card key={n.id} className="overflow-hidden flex flex-col">
              {n.image_url ? (
                <button
                  type="button"
                  onClick={() => setLightboxUrl(n.image_url)}
                  className="h-48 w-full overflow-hidden bg-black/20"
                >
                  <img src={n.image_url} alt={n.title} className="h-full w-full object-cover hover:scale-[1.02] transition" />
                </button>
              ) : null}
              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge label={CAT_BADGE[n.category].label} tone={CAT_BADGE[n.category].tone} />
                      <Badge label={targetSummary(n)} tone="neutral" />
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">{formatRelativeTime(n.created_at)}</span>
                  </div>
                  <h3 className="text-base font-extrabold">{n.title}</h3>
                  <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap">{n.body}</p>
                </div>
                <div className="flex justify-end">
                  <Button variant="blush" size="sm" onClick={() => handleDelete(n)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Notice
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Composer Modal */}
      <Modal
        open={showCreate}
        title="Post Notice / Announcement"
        subtitle="Publishes instantly to parents and sends a high-priority push notification."
        onClose={() => setShowCreate(false)}
        wide
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            {(['congratulation', 'important', 'general'] as NoticeCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                  category === cat
                    ? 'border-[#5E4ED8] bg-[#5E4ED8] text-white dark:border-[#8E7CF0] dark:bg-[#8E7CF0] dark:text-[#15161E]'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                }`}
              >
                {CAT_BADGE[cat].label}
              </button>
            ))}
          </div>

          <Input
            label="Title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Congratulations Top Scorers!"
          />
          <Textarea
            label="Message *"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your message..."
          />

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Image Attachment (Optional)
            </span>
            {imagePreview ? (
              <div className="relative overflow-hidden rounded-xl border border-[var(--border-color)]">
                <img src={imagePreview} alt="preview" className="max-h-52 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => onPickFile(null)}
                  className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-4 py-6 text-center hover:border-[#8E7CF0] transition">
                <ImagePlus className="mb-2 h-6 w-6 text-[#8E7CF0]" />
                <span className="text-xs font-bold">Click to upload image (PNG / JPG)</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
                />
              </label>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-4">
            <span className="block text-xs font-bold text-[var(--text-secondary)]">Who Should Receive It?</span>
            <div className="flex gap-2">
              {(
                [
                  ['all', 'All Students'],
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

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button loading={saving} onClick={handlePublish}>
              Publish & Notify Parents
            </Button>
          </div>
        </div>
      </Modal>

      {/* Lightbox */}
      {lightboxUrl ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6"
          onClick={() => setLightboxUrl(null)}
        >
          <img src={lightboxUrl} alt="Notice attachment" className="max-h-[90vh] max-w-[90vw] rounded-2xl shadow-2xl" />
        </div>
      ) : null}
    </div>
  );
};
