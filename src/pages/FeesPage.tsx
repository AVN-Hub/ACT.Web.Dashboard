import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, Plus, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { insertAndDispatchNotifications } from '../lib/pushHelper';
import { exportFeesCsv } from '../lib/csv';
import { FeeRecord, FeeStatus, UserProfile } from '../types/database';
import { Badge, Button, Card, Input, Modal, PageLoader } from '../components/ui';
import { useDialog } from '../context/DialogContext';
import {
  daysOverdue,
  formatCurrency,
  formatDateShort,
  getIstDatePlusMonths,
  getIstDateString,
  isFeePaidActive,
} from '../lib/utils';

type FeeFilter = 'all' | 'overdue' | 'due_soon' | 'monthly' | 'yearly';

export const FeesPage: React.FC = () => {
  const { confirm, showAlert, toast } = useDialog();
  const [statusTab, setStatusTab] = useState<FeeStatus>('pending');
  const [filter, setFilter] = useState<FeeFilter>('all');
  const [search, setSearch] = useState('');
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Mark Paid modal
  const [payTarget, setPayTarget] = useState<FeeRecord | null>(null);
  const [paymentNote, setPaymentNote] = useState('');
  const [payUntilMode, setPayUntilMode] = useState<'none' | '3m' | '6m' | '1y' | 'custom'>('none');
  const [payUntilDate, setPayUntilDate] = useState('');
  const [saving, setSaving] = useState(false);

  // Add manual fee modal
  const [showAdd, setShowAdd] = useState(false);
  const [addStudentId, setAddStudentId] = useState('');
  const [addLabel, setAddLabel] = useState('');
  const [addAmount, setAddAmount] = useState('');
  const [addDueDate, setAddDueDate] = useState(getIstDateString());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [fRes, sRes] = await Promise.all([
        supabase
          .from('fees')
          .select('*, student:users!inner(id, name, student_id, class_name, fee_plan, fee_paid_until, batch_id, phone, is_active)')
          .eq('status', statusTab)
          .eq('student.is_active', true)
          .order(statusTab === 'pending' ? 'due_date' : 'paid_at', { ascending: statusTab === 'pending' })
          .limit(500),
        supabase.from('users').select('*').eq('role', 'student').eq('is_active', true).order('name'),
      ]);
      setFees((fRes.data as unknown as FeeRecord[]) ?? []);
      const sList = (sRes.data as UserProfile[]) ?? [];
      setStudents(sList);
      if (!addStudentId && sList[0]) setAddStudentId(sList[0].id);
    } finally {
      setLoading(false);
    }
  }, [addStudentId, statusTab]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSync = async () => {
    const { data, error } = await supabase.rpc('generate_due_fee_rows');
    if (error) {
      await showAlert({ title: 'Sync Failed', message: error.message, tone: 'blush' });
      return;
    }
    toast(`Synced! Generated ${data ?? 0} new pending fee row(s).`, 'sage');
    load();
  };

  const handleMarkPaid = async () => {
    if (!payTarget) return;
    setSaving(true);
    try {
      const effectivePaidUntil = payUntilMode === 'none' ? null : payUntilDate || null;
      const noteParts: string[] = [];
      if (paymentNote.trim()) noteParts.push(paymentNote.trim());
      if (effectivePaidUntil) noteParts.push(`Paid until ${formatDateShort(effectivePaidUntil)}`);
      const combinedNote = noteParts.join(' · ') || null;

      await supabase
        .from('fees')
        .update({ status: 'paid', paid_at: new Date().toISOString(), payment_note: combinedNote })
        .eq('id', payTarget.id);

      if (effectivePaidUntil) {
        await supabase.from('users').update({ fee_paid_until: effectivePaidUntil }).eq('id', payTarget.student_id);
      }

      await insertAndDispatchNotifications([
        {
          student_id: payTarget.student_id,
          batch_id: payTarget.student?.batch_id ?? null,
          type: 'fee',
          title: 'Fee Receipt Confirmed',
          body: `Aravind Tuition Center: Received ${formatCurrency(payTarget.amount)} for ${payTarget.student?.name ?? 'Student'} (${payTarget.period_label})${combinedNote ? ` (${combinedNote})` : ''}. Thank you!`,
        },
      ]);

      setPayTarget(null);
      setPaymentNote('');
      setPayUntilMode('none');
      setPayUntilDate('');
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleUndoPaid = async (f: FeeRecord) => {
    const ok = await confirm({
      title: 'Revert Fee to Pending?',
      message: `Move ${f.student?.name ?? 'this student'}'s ${f.period_label} (${formatCurrency(f.amount)}) receipt back to Pending?`,
      confirmLabel: 'Mark Unpaid',
      tone: 'butter',
      icon: 'warning',
    });
    if (!ok) return;
    await supabase.from('fees').update({ status: 'pending', paid_at: null, payment_note: null }).eq('id', f.id);
    toast(`${f.period_label} moved back to Pending.`, 'butter');
    load();
  };

  const handleDeletePending = async (f: FeeRecord) => {
    const ok = await confirm({
      title: 'Delete Pending Fee?',
      message: `Permanently delete "${f.period_label}" (${formatCurrency(f.amount)}) for ${f.student?.name ?? 'this student'}?`,
      confirmLabel: 'Delete Fee',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    await supabase.from('fees').delete().eq('id', f.id);
    toast(`Deleted pending fee "${f.period_label}".`, 'primary');
    load();
  };

  const handleAddFee = async () => {
    if (!addStudentId || !addLabel.trim() || !(Number(addAmount) > 0)) return;
    setSaving(true);
    try {
      await supabase.from('fees').insert({
        student_id: addStudentId,
        period_label: addLabel.trim(),
        amount: Number(addAmount),
        due_date: addDueDate || getIstDateString(),
        status: 'pending',
      });
      setShowAdd(false);
      setAddLabel('');
      setAddAmount('');
      setStatusTab('pending');
      load();
    } finally {
      setSaving(false);
    }
  };

  const filtered = fees.filter((f) => {
    const q = search.trim().toLowerCase();
    if (q) {
      const ok =
        (f.student?.name ?? '').toLowerCase().includes(q) ||
        (f.student?.student_id ?? '').toLowerCase().includes(q) ||
        (f.student?.phone ?? '').includes(q) ||
        f.period_label.toLowerCase().includes(q);
      if (!ok) return false;
    }
    if (statusTab === 'paid') return true;
    const od = daysOverdue(f.due_date);
    if (filter === 'overdue') return od > 0;
    if (filter === 'due_soon') return od >= -7 && od <= 0;
    if (filter === 'monthly') return f.student?.fee_plan === 'monthly';
    if (filter === 'yearly') return f.student?.fee_plan === 'yearly';
    return true;
  });

  const totalAmount = filtered.reduce((s, f) => s + Number(f.amount), 0);
  const overdueTotal = fees
    .filter((f) => f.status === 'pending' && daysOverdue(f.due_date) > 0)
    .reduce((s, f) => s + Number(f.amount), 0);

  return (
    <div className="space-y-5">
      {/* Header KPI + Controls */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            {statusTab === 'pending' ? 'Visible Pending Total' : 'Visible Collected Total'}
          </p>
          <p className="tabular-nums mt-1 text-2xl font-black">{formatCurrency(totalAmount)}</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{filtered.length} entries</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[var(--text-muted)]">Overdue Balance</p>
          <p className="tabular-nums mt-1 text-2xl font-black text-[#B5335E] dark:text-[#FFAEC6]">
            {statusTab === 'pending' ? formatCurrency(overdueTotal) : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Sorted oldest due first</p>
        </Card>
        <Card className="flex flex-wrap items-center justify-end gap-2 p-4">
          <Button variant="ghost" size="sm" onClick={() => exportFeesCsv()}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={handleSync}>
            <RefreshCw className="h-3.5 w-3.5" /> Sync Dues
          </Button>
          <Button size="sm" onClick={() => setShowAdd(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Fee
          </Button>
        </Card>
      </div>

      {/* Filters */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-1">
            {(['pending', 'paid'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setStatusTab(t)}
                className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                  statusTab === t
                    ? 'bg-[#5E4ED8] text-white dark:bg-[#8E7CF0] dark:text-[#15161E]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {t === 'pending' ? 'Pending' : 'Paid Receipts'}
              </button>
            ))}
          </div>

          {statusTab === 'pending' ? (
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['overdue', 'Overdue'],
                  ['due_soon', 'Due Soon'],
                  ['monthly', 'Monthly'],
                  ['yearly', 'Yearly'],
                ] as [FeeFilter, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => setFilter(val)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    filter === val
                      ? 'border-[#8E7CF0] bg-[#8E7CF0] text-[#15161E]'
                      : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="relative w-full sm:w-auto">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, phone, period..."
            className="w-full sm:w-64 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] py-2 pl-9 pr-3 text-sm focus:border-[#8E7CF0] focus:outline-none"
          />
        </div>
      </Card>

      {/* Ledger Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <PageLoader />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Plan / Status</th>
                  <th className="px-4 py-3">{statusTab === 'pending' ? 'Due Date' : 'Paid On'}</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-xs text-[var(--text-muted)]">
                      No fee entries match your filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((f) => {
                    const od = daysOverdue(f.due_date);
                    return (
                      <tr key={f.id} className="hover:bg-[var(--bg-surface-alt)]/60 transition">
                        <td className="px-5 py-3">
                          <p className="font-bold">{f.student?.name ?? 'Student'}</p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {f.student?.student_id} · Class {f.student?.class_name}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-medium">{f.period_label}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <Badge
                              label={f.student?.fee_plan === 'yearly' ? 'Yearly' : 'Monthly'}
                              tone={f.student?.fee_plan === 'yearly' ? 'lavender' : 'neutral'}
                            />
                            {isFeePaidActive(f.student?.fee_paid_until) ? (
                              <Badge
                                label={`Paid till ${formatDateShort(f.student!.fee_paid_until!)}`}
                                tone="sage"
                              />
                            ) : null}
                            {statusTab === 'pending' ? (
                              <Badge
                                label={od > 0 ? `${od}d Overdue` : od === 0 ? 'Due Today' : 'Upcoming'}
                                tone={od > 0 ? 'blush' : od === 0 ? 'butter' : 'lavender'}
                              />
                            ) : (
                              <Badge label="PAID" tone="sage" />
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                          {statusTab === 'pending'
                            ? formatDateShort(f.due_date)
                            : `${f.paid_at ? formatDateShort(f.paid_at) : ''}${f.payment_note ? ` · ${f.payment_note}` : ''}`}
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right font-extrabold">
                          {formatCurrency(f.amount)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {statusTab === 'pending' ? (
                            <div className="inline-flex gap-2">
                              <Button
                                size="sm"
                                variant="sage"
                                onClick={() => {
                                  setPayTarget(f);
                                  setPaymentNote('');
                                  setPayUntilMode('none');
                                  setPayUntilDate(getIstDatePlusMonths(3));
                                }}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                              </Button>
                              <button
                                onClick={() => handleDeletePending(f)}
                                title="Delete pending fee"
                                className="rounded-lg border border-[#FFAEC6]/50 bg-[#FFEBF1] p-1.5 text-[#B5335E] hover:opacity-85 dark:bg-[#3A232B] dark:text-[#FFAEC6]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => handleUndoPaid(f)}>
                              <RotateCcw className="h-3 w-3" /> Mark Unpaid
                            </Button>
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

      {/* Mark Paid Modal */}
      <Modal
        open={Boolean(payTarget)}
        title="Confirm Fee Payment"
        subtitle={
          payTarget
            ? `${payTarget.student?.name} · ${payTarget.period_label} · ${formatCurrency(payTarget.amount)}`
            : ''
        }
        onClose={() => setPayTarget(null)}
      >
        <div className="space-y-4">
          <Input
            label="Cash / UPI Reference Note (optional)"
            placeholder="e.g., Cash received or UPI ref #1234"
            value={paymentNote}
            onChange={(e) => setPaymentNote(e.target.value)}
          />
          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
              Paid Until (for yearly / advance months)
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['none', 'This Fee Only', 0],
                  ['3m', '+3M', 3],
                  ['6m', '+6M', 6],
                  ['1y', '+1Y', 12],
                  ['custom', 'Pick Date', 0],
                ] as const
              ).map(([mode, label, m]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setPayUntilMode(mode);
                    if (m > 0) setPayUntilDate(getIstDatePlusMonths(m));
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                    payUntilMode === mode
                      ? 'border-[#8E7CF0] bg-[#8E7CF0] text-[#15161E]'
                      : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {payUntilMode !== 'none' ? (
            <Input
              label="No new monthly dues till this date"
              type="date"
              value={payUntilDate}
              onChange={(e) => {
                setPayUntilDate(e.target.value);
                setPayUntilMode('custom');
              }}
            />
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button variant="sage" loading={saving} onClick={handleMarkPaid}>
              Mark Paid & Notify
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add Fee Modal */}
      <Modal
        open={showAdd}
        title="Add Fee / Extra Charge"
        subtitle="Creates a pending fee entry visible to both Admin and Parent."
        onClose={() => setShowAdd(false)}
      >
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Student *</span>
            <select
              value={addStudentId}
              onChange={(e) => setAddStudentId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 py-2.5 text-sm text-[var(--text-main)]"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.student_id} · Class {s.class_name})
                </option>
              ))}
            </select>
          </label>
          <Input
            label="Fee Label *"
            placeholder="e.g., Exam Fee, Material Fee, Jan 2027"
            value={addLabel}
            onChange={(e) => setAddLabel(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Amount (₹) *"
              type="number"
              placeholder="500"
              value={addAmount}
              onChange={(e) => setAddAmount(e.target.value)}
            />
            <Input
              label="Due Date"
              type="date"
              value={addDueDate}
              onChange={(e) => setAddDueDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button loading={saving} onClick={handleAddFee}>Add Pending Fee</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
