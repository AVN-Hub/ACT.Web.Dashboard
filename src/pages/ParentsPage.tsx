import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Edit3,
  KeyRound,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  Batch,
  BatchAssignment,
  FeePlan,
  SessionEligibility,
  StudentBatch,
  UserProfile,
} from '../types/database';
import {
  formatCurrency,
  formatDateShort,
  getBatchSlotText,
  getIstDatePlusMonths,
  isFeePaidActive,
  normalizePhoneKey,
  summarizeAssignments,
} from '../lib/utils';
import { Badge, Button, Card, EmptyState, Input, Modal, PageLoader } from '../components/ui';
import { ClassSelect } from '../components/ClassSelect';
import { useDialog } from '../context/DialogContext';

interface ParentGroup {
  key: string;
  phone: string;
  displayLabel: string;
  children: UserProfile[];
}

export const ParentsPage: React.FC = () => {
  const { confirm, showAlert, toast } = useDialog();
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [archived, setArchived] = useState<UserProfile[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [studentBatches, setStudentBatches] = useState<StudentBatch[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [sessionFilter, setSessionFilter] = useState<'all' | 'morning' | 'evening'>('all');

  // Add Parent / Add Child modal
  const [showAdd, setShowAdd] = useState(false);
  const [addPhone, setAddPhone] = useState('');
  const [addName, setAddName] = useState('');
  const [addClass, setAddClass] = useState('');
  const [addAssignments, setAddAssignments] = useState<BatchAssignment[]>([]);
  const [addFeePlan, setAddFeePlan] = useState<FeePlan>('monthly');
  const [addDueDay, setAddDueDay] = useState('5');
  const [addFeeAmount, setAddFeeAmount] = useState('1000');
  const [addPaidUntil, setAddPaidUntil] = useState('');
  const [addPaidAmount, setAddPaidAmount] = useState('');
  const [addPaidOnJoin, setAddPaidOnJoin] = useState(true);
  const [addPayNote, setAddPayNote] = useState('');
  const [creating, setCreating] = useState(false);

  // Credential result modal
  const [credModal, setCredModal] = useState<{
    title: string;
    studentId: string;
    name: string;
    phone: string;
    pin: string | null;
    linkedExisting: boolean;
  } | null>(null);

  // Edit Student modal
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editClass, setEditClass] = useState('');
  const [editAssignments, setEditAssignments] = useState<BatchAssignment[]>([]);
  const [editFeePlan, setEditFeePlan] = useState<FeePlan>('monthly');
  const [editDueDay, setEditDueDay] = useState('5');
  const [editFeeAmount, setEditFeeAmount] = useState('');
  const [editPaidUntil, setEditPaidUntil] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const showToast = (msg: string) => toast(msg, 'sage');

  const load = useCallback(async () => {
    try {
      const [actRes, archRes, bRes, sbRes] = await Promise.all([
        supabase
          .from('users')
          .select('*')
          .eq('role', 'student')
          .eq('is_active', true)
          .order('name'),
        supabase
          .from('users')
          .select('*')
          .eq('role', 'student')
          .eq('is_active', false)
          .order('left_at', { ascending: false }),
        supabase.from('batches').select('*').order('name'),
        supabase.from('student_batches').select('*'),
      ]);
      setStudents((actRes.data as UserProfile[]) ?? []);
      setArchived((archRes.data as UserProfile[]) ?? []);
      setBatches((bRes.data as Batch[]) ?? []);
      setStudentBatches((sbRes.data as StudentBatch[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);

  const sbByStudent = useMemo(() => {
    const map = new Map<string, StudentBatch[]>();
    for (const sb of studentBatches) {
      const arr = map.get(sb.student_id) ?? [];
      arr.push(sb);
      map.set(sb.student_id, arr);
    }
    return map;
  }, [studentBatches]);

  const classOptions = useMemo(
    () =>
      Array.from(
        new Set(students.map((s) => (s.class_name ?? '').trim()).filter(Boolean))
      ).sort(),
    [students]
  );

  const getChildAssignments = useCallback(
    (s: UserProfile): BatchAssignment[] => {
      const rows = sbByStudent.get(s.id) ?? [];
      if (rows.length > 0) {
        return rows.map((r) => ({
          batch_id: r.batch_id,
          session_eligibility: r.session_eligibility,
        }));
      }
      if (s.batch_id) {
        return [{ batch_id: s.batch_id, session_eligibility: s.session_eligibility || 'both' }];
      }
      return [];
    },
    [sbByStudent]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && (s.class_name ?? '').trim() !== classFilter) return false;
      const assigns = getChildAssignments(s);
      if (batchFilter !== 'all' && !assigns.some((a) => a.batch_id === batchFilter)) return false;
      if (sessionFilter !== 'all') {
        const matches = assigns.some((a) => {
          const scope = batchFilter !== 'all' ? a.batch_id === batchFilter : true;
          return scope && (a.session_eligibility === 'both' || a.session_eligibility === sessionFilter);
        });
        if (!matches) return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.student_id ?? '').toLowerCase().includes(q) ||
        (s.phone ?? '').toLowerCase().includes(q) ||
        (s.class_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [batchFilter, classFilter, getChildAssignments, search, sessionFilter, students]);

  const parentGroups = useMemo<ParentGroup[]>(() => {
    const groups = new Map<string, ParentGroup>();
    for (const s of filteredStudents) {
      const norm = normalizePhoneKey(s.phone);
      const key = norm ? `phone:${norm}` : `solo:${s.id}`;
      const existing = groups.get(key);
      if (existing) {
        existing.children.push(s);
      } else {
        groups.set(key, {
          key,
          phone: s.phone ?? '',
          displayLabel: s.phone ? `Parent · ${s.phone}` : `${s.name} (No phone)`,
          children: [s],
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => a.displayLabel.localeCompare(b.displayLabel));
  }, [filteredStudents]);

  const toggleAssignment = (
    list: BatchAssignment[],
    setList: React.Dispatch<React.SetStateAction<BatchAssignment[]>>,
    batchId: string
  ) => {
    const exists = list.find((a) => a.batch_id === batchId);
    if (exists) {
      setList(list.filter((a) => a.batch_id !== batchId));
    } else {
      const b = batchMap.get(batchId);
      const hasM = Boolean(b?.morning_start && b?.morning_end);
      const hasE = Boolean(b?.evening_start && b?.evening_end);
      const def: SessionEligibility = hasM && hasE ? 'both' : hasM ? 'morning' : 'evening';
      setList([...list, { batch_id: batchId, session_eligibility: def }]);
    }
  };

  const setAssignmentSession = (
    list: BatchAssignment[],
    setList: React.Dispatch<React.SetStateAction<BatchAssignment[]>>,
    batchId: string,
    session: SessionEligibility
  ) => {
    setList(list.map((a) => (a.batch_id === batchId ? { ...a, session_eligibility: session } : a)));
  };

  const openAdd = (prefillPhone = '') => {
    setAddPhone(prefillPhone);
    setAddName('');
    setAddClass('');
    setAddAssignments(batches[0] ? [{ batch_id: batches[0].id, session_eligibility: 'both' }] : []);
    setAddFeePlan('monthly');
    setAddDueDay('5');
    setAddFeeAmount('1000');
    setAddPaidUntil('');
    setAddPaidAmount('');
    setAddPaidOnJoin(true);
    setAddPayNote('');
    setShowAdd(true);
  };

  const handleCreate = async () => {
    if (!addName.trim() || !addClass.trim()) {
      await showAlert({ title: 'Missing Details', message: 'Student Name and Class are required.', tone: 'butter' });
      return;
    }
    if (addAssignments.length === 0) {
      await showAlert({ title: 'Select Batch', message: 'Please select at least one batch.', tone: 'butter' });
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-students', {
        body: {
          action: 'create',
          name: addName.trim(),
          phone: addPhone.trim() || null,
          class_name: addClass.trim(),
          batch_assignments: addAssignments,
          fee_plan: addFeePlan,
          fee_due_day: Math.min(28, Math.max(1, Number(addDueDay) || 5)),
          fee_amount: Number(addFeeAmount) || 0,
          fee_paid_until: addFeePlan === 'yearly' && addPaidUntil.trim() ? addPaidUntil.trim() : null,
          paid_amount: addFeePlan === 'yearly' ? Number(addPaidAmount) || 0 : 0,
          yearly_paid_on_joining: addFeePlan === 'yearly' ? addPaidOnJoin : false,
          payment_note: addPayNote.trim(),
        },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message ?? 'Failed to add student');

      setShowAdd(false);
      await load();
      setCredModal({
        title: data.linked_to_existing ? 'Child Linked to Family' : 'Student Added',
        studentId: data.student_id,
        name: addName.trim(),
        phone: addPhone.trim(),
        pin: data.temp_pin ?? null,
        linkedExisting: Boolean(data.linked_to_existing),
      });
    } catch (e) {
      await showAlert({ title: 'Create Failed', message: e instanceof Error ? e.message : 'Failed to create student', tone: 'blush' });
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (s: UserProfile) => {
    setEditing(s);
    setEditName(s.name);
    setEditPhone(s.phone ?? '');
    setEditClass(s.class_name ?? '');
    setEditAssignments(getChildAssignments(s));
    setEditFeePlan(s.fee_plan ?? 'monthly');
    setEditDueDay(String(s.fee_due_day ?? 5));
    setEditFeeAmount(String(s.fee_amount ?? ''));
    setEditPaidUntil(s.fee_paid_until ?? '');
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    if (!editName.trim() || !editClass.trim() || editAssignments.length === 0) {
      await showAlert({ title: 'Missing Details', message: 'Name, class, and at least one batch are required.', tone: 'butter' });
      return;
    }
    setSavingEdit(true);
    try {
      const primaryBatchId = editAssignments[0].batch_id;
      const summary = summarizeAssignments(editAssignments);

      const { error: uErr } = await supabase
        .from('users')
        .update({
          name: editName.trim(),
          phone: editPhone.trim() || null,
          class_name: editClass.trim(),
          batch_id: primaryBatchId,
          session_eligibility: summary,
          fee_plan: editFeePlan,
          fee_due_day: Math.min(28, Math.max(1, Number(editDueDay) || 5)),
          fee_amount: Number(editFeeAmount) || 0,
          fee_paid_until: editPaidUntil.trim() ? editPaidUntil.trim() : null,
        })
        .eq('id', editing.id);
      if (uErr) throw new Error(uErr.message);

      // Replace student_batches
      await supabase.from('student_batches').delete().eq('student_id', editing.id);
      const { error: sbErr } = await supabase.from('student_batches').insert(
        editAssignments.map((a) => ({
          student_id: editing.id,
          batch_id: a.batch_id,
          session_eligibility: a.session_eligibility,
        }))
      );
      if (sbErr) throw new Error(sbErr.message);

      // Keep due rows synchronized
      await supabase.rpc('generate_due_fee_rows');

      setEditing(null);
      showToast(`${editName.trim()} updated & fees synced.`);
      await load();
    } catch (e) {
      await showAlert({ title: 'Save Failed', message: e instanceof Error ? e.message : 'Failed to save student', tone: 'blush' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleResetPassword = async (s: UserProfile) => {
    const ok = await confirm({
      title: 'Reset Temporary PIN?',
      message: `Generate a new 4-digit temporary PIN for ${s.name}? Their active app session will be signed out.`,
      confirmLabel: 'Reset PIN',
      tone: 'butter',
      icon: 'warning',
    });
    if (!ok) return;
    setActionBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-students', {
        body: { action: 'reset_password', user_id: s.id },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message);
      setEditing(null);
      setCredModal({
        title: 'Temporary PIN Reset',
        studentId: s.student_id ?? '',
        name: s.name,
        phone: s.phone ?? '',
        pin: data.temp_pin,
        linkedExisting: false,
      });
    } catch (e) {
      await showAlert({ title: 'Reset Failed', message: e instanceof Error ? e.message : 'Failed to reset password', tone: 'blush' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleResetDevice = async (s: UserProfile) => {
    const ok = await confirm({
      title: 'Reset Phone Lock?',
      message: `Reset phone lock for ${s.name}'s family (${s.phone || s.student_id})? They will be able to sign in on a new phone.`,
      confirmLabel: 'Reset Device',
      tone: 'primary',
      icon: 'info',
    });
    if (!ok) return;
    setActionBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-students', {
        body: { action: 'reset_device', user_id: s.id },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message);
      showToast(`Device reset for ${data.reset_count ?? 1} account(s).`);
      setEditing(null);
      await load();
    } catch (e) {
      await showAlert({ title: 'Reset Failed', message: e instanceof Error ? e.message : 'Failed to reset device', tone: 'blush' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleArchive = async (s: UserProfile) => {
    const ok = await confirm({
      title: 'Archive Student?',
      message: `Archive ${s.name}? They will lose app access immediately, while all fee receipts remain safely preserved.`,
      confirmLabel: 'Archive Student',
      tone: 'blush',
      icon: 'warning',
    });
    if (!ok) return;
    setActionBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-students', {
        body: { action: 'archive', user_id: s.id },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message);
      showToast(`${s.name} moved to Archived.`);
      setEditing(null);
      await load();
    } catch (e) {
      await showAlert({ title: 'Archive Failed', message: e instanceof Error ? e.message : 'Failed to archive student', tone: 'blush' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRestore = async (s: UserProfile) => {
    setActionBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-students', {
        body: { action: 'restore', user_id: s.id },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message);
      showToast(`${s.name} restored.`);
      await load();
    } catch (e) {
      await showAlert({ title: 'Restore Failed', message: e instanceof Error ? e.message : 'Failed to restore', tone: 'blush' });
    } finally {
      setActionBusy(false);
    }
  };

  const handlePermanentDelete = async (s: UserProfile) => {
    const ok = await confirm({
      title: 'Permanently Delete Student?',
      message: `PERMANENTLY delete ${s.name} (${s.student_id}) and all their attendance, marks, and fee records? This cannot be undone.`,
      confirmLabel: 'Delete Permanently',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    setActionBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-students', {
        body: { action: 'delete_permanently', user_id: s.id },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message);
      showToast(`${s.name} permanently deleted.`);
      await load();
    } catch (e) {
      await showAlert({ title: 'Delete Failed', message: e instanceof Error ? e.message : 'Failed to delete', tone: 'blush' });
    } finally {
      setActionBusy(false);
    }
  };

  const renderBatchCheckboxes = (
    list: BatchAssignment[],
    setList: React.Dispatch<React.SetStateAction<BatchAssignment[]>>
  ) => (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-[var(--text-secondary)]">
        Enrolled Batches & Sessions (Multiple Allowed)
      </p>
      {batches.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No batches configured. Create one in Settings.</p>
      ) : (
        batches.map((b) => {
          const picked = list.find((a) => a.batch_id === b.id);
          const hasM = Boolean(b.morning_start && b.morning_end);
          const hasE = Boolean(b.evening_start && b.evening_end);
          const mSlot = getBatchSlotText(b, 'morning');
          const eSlot = getBatchSlotText(b, 'evening');
          return (
            <div
              key={b.id}
              className={`rounded-xl border p-3 transition ${
                picked
                  ? 'border-[#8E7CF0] bg-[#F0EEFC]/70 dark:bg-[#2E2A4A]/70'
                  : 'border-[var(--border-color)] bg-[var(--bg-surface-alt)]'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleAssignment(list, setList, b.id)}
                className="flex w-full items-center gap-3 text-left"
              >
                <div
                  className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                    picked
                      ? 'border-[#5E4ED8] bg-[#5E4ED8] text-white dark:border-[#8E7CF0] dark:bg-[#8E7CF0] dark:text-[#15161E]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                  }`}
                >
                  {picked ? <Check className="h-3.5 w-3.5" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[var(--text-main)]">{b.name}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {[mSlot ? `AM: ${mSlot}` : null, eSlot ? `PM: ${eSlot}` : null]
                      .filter(Boolean)
                      .join(' · ') || 'No default timings'}
                  </p>
                </div>
              </button>
              {picked && hasM && hasE ? (
                <div className="mt-2.5 flex gap-1.5 pl-8">
                  {(['both', 'morning', 'evening'] as SessionEligibility[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAssignmentSession(list, setList, b.id, opt)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition ${
                        picked.session_eligibility === opt
                          ? 'bg-[#5E4ED8] text-white dark:bg-[#8E7CF0] dark:text-[#15161E]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-color)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })
      )}
    </div>
  );

  if (loading) return <PageLoader label="Loading parent directory..." />;

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1">
          <button
            onClick={() => setTab('active')}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              tab === 'active'
                ? 'bg-[#5E4ED8] text-white dark:bg-[#8E7CF0] dark:text-[#15161E]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Active Families ({parentGroups.length} · {filteredStudents.length} students)
          </button>
          <button
            onClick={() => setTab('archived')}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              tab === 'archived'
                ? 'bg-[#5E4ED8] text-white dark:bg-[#8E7CF0] dark:text-[#15161E]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Archived / Left ({archived.length})
          </button>
        </div>

        <Button onClick={() => openAdd('')}>
          <Plus className="h-4 w-4" />
          Add Parent / Student
        </Button>
      </div>

      {tab === 'active' ? (
        <>
          {/* Filters */}
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-auto sm:min-w-[240px] flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search parent phone, student name, ID or class..."
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] py-2 pl-10 pr-3.5 text-sm text-[var(--text-main)] focus:border-[#8E7CF0] focus:outline-none"
                />
              </div>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3 py-2 text-sm font-medium text-[var(--text-main)]"
              >
                <option value="all">All Classes</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3 py-2 text-sm font-medium text-[var(--text-main)]"
              >
                <option value="all">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={sessionFilter}
                onChange={(e) => setSessionFilter(e.target.value as 'all' | 'morning' | 'evening')}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3 py-2 text-sm font-medium text-[var(--text-main)]"
              >
                <option value="all">All Sessions</option>
                <option value="morning">Morning</option>
                <option value="evening">Evening</option>
              </select>
            </div>
          </Card>

          {parentGroups.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title="No matching families found"
                subtitle="Try clearing filters or add a new parent & student."
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {parentGroups.map((g) => (
                <Card key={g.key} className="overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--bg-surface-alt)] px-4 sm:px-5 py-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EEFC] text-[#5E4ED8] dark:bg-[#2E2A4A] dark:text-[#A99BF9]">
                        <Phone className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold">{g.displayLabel}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {g.children.length} {g.children.length === 1 ? 'child' : 'children'} linked
                        </p>
                      </div>
                    </div>
                    {g.phone ? (
                      <Button variant="secondary" size="sm" onClick={() => openAdd(g.phone)}>
                        <UserPlus className="h-3.5 w-3.5" />
                        Add Child
                      </Button>
                    ) : null}
                  </div>
                  <div className="divide-y divide-[var(--border-color)]">
                    {g.children.map((child) => {
                      const assigns = getChildAssignments(child);
                      const paidActive = isFeePaidActive(child.fee_paid_until);
                      return (
                        <div key={child.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-4">
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold">{child.name}</span>
                              <Badge label={child.student_id ?? '—'} tone="lavender" />
                              <Badge label={`Class ${child.class_name ?? '—'}`} tone="neutral" />
                              {child.active_device_id ? (
                                <Badge label="Phone Locked" tone="sage" />
                              ) : (
                                <Badge label="Unlinked" tone="neutral" />
                              )}
                              {child.must_change_password ? (
                                <Badge label="Temp PIN" tone="butter" />
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                              <span>
                                {assigns
                                  .map((a) => `${batchMap.get(a.batch_id)?.name ?? 'Batch'} (${a.session_eligibility})`)
                                  .join(' · ') || 'No batch'}
                              </span>
                              <span>•</span>
                              <span className="font-semibold text-[var(--text-secondary)]">
                                {formatCurrency(child.fee_amount)} ({child.fee_plan ?? 'monthly'}, due {child.fee_due_day ?? 5})
                              </span>
                              {paidActive ? (
                                <Badge label={`Paid until ${formatDateShort(child.fee_paid_until!)}`} tone="sage" />
                              ) : null}
                            </div>
                          </div>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(child)}>
                            <Edit3 className="h-3.5 w-3.5" />
                            Manage
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : (
        <Card className="overflow-hidden">
          {archived.length === 0 ? (
            <EmptyState
              icon={<Archive className="h-6 w-6" />}
              title="No archived students"
              subtitle="Students who leave tuition appear here with preserved receipts."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-xs uppercase text-[var(--text-muted)]">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Class</th>
                    <th className="px-5 py-3">Phone</th>
                    <th className="px-5 py-3">Left On</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {archived.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3.5 font-bold">
                        {s.name}{' '}
                        <span className="ml-1 text-xs font-medium text-[var(--text-muted)]">
                          ({s.student_id})
                        </span>
                      </td>
                      <td className="px-5 py-3.5">{s.class_name ?? '—'}</td>
                      <td className="px-5 py-3.5">{s.phone ?? '—'}</td>
                      <td className="px-5 py-3.5 text-xs text-[var(--text-muted)]">
                        {s.left_at ? formatDateShort(s.left_at) : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2">
                        <Button
                          variant="sage"
                          size="sm"
                          disabled={actionBusy}
                          onClick={() => handleRestore(s)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </Button>
                        <Button
                          variant="blush"
                          size="sm"
                          disabled={actionBusy}
                          onClick={() => handlePermanentDelete(s)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Permanently
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Add Parent / Student Modal */}
      <Modal
        open={showAdd}
        title={addPhone ? 'Add Child to Existing Parent' : 'Add Parent & Student'}
        subtitle="Auto-generates Student ID. Siblings under the same phone inherit password, phone lock & push alerts."
        onClose={() => setShowAdd(false)}
        wide
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Parent Phone Number"
              value={addPhone}
              onChange={(e) => setAddPhone(e.target.value)}
              placeholder="10-digit parent mobile"
            />
            <Input
              label="Student Name *"
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              placeholder="e.g., Rahul S"
            />
          </div>
          <ClassSelect value={addClass} onChange={setAddClass} extraOptions={classOptions} />
          {renderBatchCheckboxes(addAssignments, setAddAssignments)}

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Fee Plan Configuration
            </p>
            <div className="flex gap-2">
              {(['monthly', 'yearly'] as FeePlan[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAddFeePlan(p)}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                    addFeePlan === p
                      ? 'border-[#5E4ED8] bg-[#5E4ED8] text-white dark:border-[#8E7CF0] dark:bg-[#8E7CF0] dark:text-[#15161E]'
                      : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {p === 'monthly' ? 'Monthly Plan' : 'Yearly / Advance'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Regular Monthly Due Day (1–28)"
                type="number"
                min={1}
                max={28}
                value={addDueDay}
                onChange={(e) => setAddDueDay(e.target.value)}
              />
              <Input
                label="Regular Monthly Fee (₹)"
                type="number"
                value={addFeeAmount}
                onChange={(e) => setAddFeeAmount(e.target.value)}
              />
            </div>

            {addFeePlan === 'yearly' ? (
              <div className="space-y-3 border-t border-[var(--border-color)] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-secondary)]">
                    Paid Until (No dues until after this date)
                  </span>
                  <div className="flex gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => setAddPaidUntil('')}>
                      Clear
                    </Button>
                    {[
                      ['+3M', 3],
                      ['+6M', 6],
                      ['+1Y', 12],
                    ].map(([lbl, m]) => (
                      <Button
                        key={lbl}
                        variant="secondary"
                        size="sm"
                        onClick={() => setAddPaidUntil(getIstDatePlusMonths(m as number))}
                      >
                        {lbl}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Input
                    label="Paid Until Date"
                    type="date"
                    value={addPaidUntil}
                    onChange={(e) => setAddPaidUntil(e.target.value)}
                  />
                  <Input
                    label="Upfront Amount Collected (₹, optional)"
                    type="number"
                    value={addPaidAmount}
                    onChange={(e) => setAddPaidAmount(e.target.value)}
                    placeholder="Leave blank if no receipt"
                  />
                </div>
                <Input
                  label="Payment Note (optional)"
                  value={addPayNote}
                  onChange={(e) => setAddPayNote(e.target.value)}
                  placeholder="e.g., UPI / Cash on joining"
                />
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={addPaidOnJoin}
                    onChange={(e) => setAddPaidOnJoin(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#8E7CF0]"
                  />
                  Record upfront receipt as already Paid on joining
                </label>
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowAdd(false)}>
              Cancel
            </Button>
            <Button loading={creating} onClick={handleCreate}>
              <Plus className="h-4 w-4" />
              Create Student
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Student Modal */}
      <Modal
        open={Boolean(editing)}
        title={editing ? `Manage ${editing.name}` : 'Edit Student'}
        subtitle={editing ? `${editing.student_id ?? ''} · Class ${editing.class_name ?? '—'}` : ''}
        onClose={() => setEditing(null)}
        wide
      >
        {editing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge label={editing.is_active ? 'Active' : 'Archived'} tone="sage" />
              <Badge
                label={editing.active_device_id ? 'Phone Locked' : 'Device Unlinked'}
                tone={editing.active_device_id ? 'lavender' : 'neutral'}
              />
              {editing.must_change_password ? <Badge label="Temp PIN Active" tone="butter" /> : null}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input label="Student Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
              <Input label="Parent Phone" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
            </div>
            <ClassSelect value={editClass} onChange={setEditClass} extraOptions={classOptions} />
            {renderBatchCheckboxes(editAssignments, setEditAssignments)}

            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-4 space-y-3">
              <div className="flex gap-2">
                {(['monthly', 'yearly'] as FeePlan[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setEditFeePlan(p)}
                    className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                      editFeePlan === p
                        ? 'border-[#5E4ED8] bg-[#5E4ED8] text-white dark:border-[#8E7CF0] dark:bg-[#8E7CF0] dark:text-[#15161E]'
                        : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {p === 'monthly' ? 'Monthly' : 'Yearly / Advance'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Due Day (1–28)"
                  type="number"
                  min={1}
                  max={28}
                  value={editDueDay}
                  onChange={(e) => setEditDueDay(e.target.value)}
                />
                <Input
                  label={editFeePlan === 'monthly' ? 'Monthly Fee (₹)' : 'Regular Monthly Fee After Expiry (₹)'}
                  type="number"
                  value={editFeeAmount}
                  onChange={(e) => setEditFeeAmount(e.target.value)}
                />
              </div>

              {editFeePlan === 'yearly' ? (
                <div className="space-y-2 border-t border-[var(--border-color)] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-secondary)]">Paid Until</span>
                    <div className="flex gap-1.5">
                      <Button variant="ghost" size="sm" onClick={() => setEditPaidUntil('')}>
                        Clear
                      </Button>
                      {[
                        ['+3M', 3],
                        ['+6M', 6],
                        ['+1Y', 12],
                      ].map(([lbl, m]) => (
                        <Button
                          key={lbl}
                          variant="secondary"
                          size="sm"
                          onClick={() => setEditPaidUntil(getIstDatePlusMonths(m as number))}
                        >
                          {lbl}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <Input
                    type="date"
                    value={editPaidUntil}
                    onChange={(e) => setEditPaidUntil(e.target.value)}
                  />
                </div>
              ) : isFeePaidActive(editPaidUntil) ? (
                <div className="flex items-center justify-between rounded-xl border border-[#B7E0B4] bg-[#EAF6E9] px-3 py-2 text-xs text-[#2E7330] dark:border-[#3C5C3D] dark:bg-[#203122] dark:text-[#8AC985]">
                  <span>Advance paid until {formatDateShort(editPaidUntil)}.</span>
                  <button
                    type="button"
                    onClick={() => setEditPaidUntil('')}
                    className="font-bold underline"
                  >
                    Clear
                  </button>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] pt-4">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="butter"
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => handleResetPassword(editing)}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Reset PIN
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => handleResetDevice(editing)}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Reset Device
                </Button>
                <Button
                  variant="blush"
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => handleArchive(editing)}
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive Student
                </Button>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button loading={savingEdit} onClick={handleSaveEdit}>
                  Save Changes
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Credentials / Linked Modal */}
      <Modal
        open={Boolean(credModal)}
        title={credModal?.title ?? ''}
        onClose={() => setCredModal(null)}
      >
        {credModal ? (
          <div className="space-y-4 text-center">
            <div className="rounded-2xl border border-[#D5CEF7] bg-[#F0EEFC] p-5 dark:border-[#474074] dark:bg-[#2E2A4A]">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Student ID
              </p>
              <p className="mt-1 text-2xl font-black text-[#5E4ED8] dark:text-[#A99BF9]">
                {credModal.studentId}
              </p>
              {credModal.pin ? (
                <>
                  <p className="mt-4 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Temporary 4-Digit PIN
                  </p>
                  <p className="mt-1 text-3xl font-black tracking-widest text-[var(--text-main)]">
                    {credModal.pin}
                  </p>
                  <p className="mt-3 text-xs text-[var(--text-muted)]">
                    Share this Student ID (or {credModal.phone || 'phone'}) and PIN with the parent. They will set their own password on first login.
                  </p>
                </>
              ) : (
                <p className="mt-3 text-xs font-semibold text-[#2E7330] dark:text-[#8AC985]">
                  Automatically linked to the parent&apos;s existing login, device lock, and push notifications. No new PIN is needed!
                </p>
              )}
            </div>
            <Button className="w-full" onClick={() => setCredModal(null)}>
              Done
            </Button>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
