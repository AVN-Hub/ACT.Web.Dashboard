import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { AdminPage, NotificationRecord, NotificationType } from '../types/database';
import { formatRelativeTime } from '../lib/utils';
import { Badge, Button, Card, EmptyState, PageLoader } from '../components/ui';
import { useDialog } from '../context/DialogContext';

const TYPE_TONE: Record<NotificationType, 'lavender' | 'sage' | 'butter' | 'blush'> = {
  attendance: 'sage',
  schedule: 'butter',
  fee: 'blush',
  marks: 'lavender',
  note: 'lavender',
  notice: 'butter',
};

const TYPE_DEST: Record<NotificationType, AdminPage> = {
  attendance: 'attendance',
  schedule: 'schedule',
  fee: 'fees',
  marks: 'tests',
  note: 'notes',
  notice: 'notices',
};

export const NotificationsPage: React.FC<{ onNavigate: (page: AdminPage) => void }> = ({
  onNavigate,
}) => {
  const { refreshUnreadCount } = useAuth();
  const { confirm, toast } = useDialog();
  const [rows, setRows] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .is('student_id', null)
        .order('created_at', { ascending: false })
        .limit(150);
      setRows((data as NotificationRecord[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markAllRead = async () => {
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .is('student_id', null)
      .eq('is_read', false);
    await load();
    refreshUnreadCount();
  };

  const deleteOne = async (id: string) => {
    await supabase.from('notifications').delete().eq('id', id);
    setRows((prev) => prev.filter((r) => r.id !== id));
    refreshUnreadCount();
  };

  const clearAll = async () => {
    const ok = await confirm({
      title: 'Clear Admin Inbox?',
      message: 'Remove all notifications from your admin inbox. Parent notifications will not be affected.',
      confirmLabel: 'Clear Inbox',
      tone: 'blush',
      icon: 'trash',
    });
    if (!ok) return;
    await supabase.from('notifications').delete().is('student_id', null);
    setRows([]);
    refreshUnreadCount();
    toast('Admin inbox cleared.', 'primary');
  };

  const openItem = async (n: NotificationRecord) => {
    if (!n.is_read) {
      await supabase.from('notifications').update({ is_read: true }).eq('id', n.id);
      refreshUnreadCount();
    }
    onNavigate(TYPE_DEST[n.type] ?? 'overview');
  };

  if (loading) return <PageLoader label="Loading admin notifications..." />;

  const unread = rows.filter((r) => !r.is_read).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-muted)]">
          {rows.length} inbox event(s) · {unread} unread. Click any card to jump to that module.
        </p>
        <div className="flex gap-2">
          {unread > 0 ? (
            <Button variant="secondary" size="sm" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4" />
              Mark All Read
            </Button>
          ) : null}
          {rows.length > 0 ? (
            <Button variant="blush" size="sm" onClick={clearAll}>
              <Trash2 className="h-4 w-4" />
              Clear Inbox
            </Button>
          ) : null}
        </div>
      </div>

      <Card className="divide-y divide-[var(--border-color)] overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="Admin inbox is clean"
            subtitle="Automated alerts and activity logs will appear here."
          />
        ) : (
          rows.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-4 px-5 py-4 transition hover:bg-[var(--bg-surface-alt)] ${
                !n.is_read ? 'bg-[#F0EEFC]/40 dark:bg-[#2E2A4A]/35' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => openItem(n)}
                className="flex-1 text-left space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge label={n.type.toUpperCase()} tone={TYPE_TONE[n.type]} />
                  {!n.is_read ? <span className="h-2 w-2 rounded-full bg-[#8E7CF0]" /> : null}
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {formatRelativeTime(n.created_at)}
                  </span>
                </div>
                <p className="text-sm font-bold text-[var(--text-main)]">{n.title}</p>
                <p className="text-xs text-[var(--text-secondary)]">{n.body}</p>
              </button>
              <button
                type="button"
                onClick={() => deleteOne(n.id)}
                title="Delete notification"
                className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[#FFEBF1] hover:text-[#B5335E] dark:hover:bg-[#3A232B] dark:hover:text-[#FFAEC6]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </Card>
    </div>
  );
};
