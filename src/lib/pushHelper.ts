import { supabase } from './supabase';
import { NotificationType } from '../types/database';

export interface NotificationInsertPayload {
  student_id: string | null;
  batch_id?: string | null;
  reference_id?: string | null;
  type: NotificationType;
  title: string;
  body: string;
}

export async function insertAndDispatchNotifications(
  rows: NotificationInsertPayload[]
): Promise<{ insertedIds: string[] }> {
  if (rows.length === 0) return { insertedIds: [] };

  const payload = rows.map((r) => ({
    student_id: r.student_id,
    batch_id: r.batch_id ?? null,
    reference_id: r.reference_id ?? null,
    type: r.type,
    title: r.title,
    body: r.body,
    is_read: false,
  }));

  const { data, error } = await supabase
    .from('notifications')
    .insert(payload)
    .select('id, student_id, batch_id, reference_id, type, title, body');

  if (error) throw new Error(error.message);

  const inserted = data ?? [];
  const pushRecords = inserted.filter((r) => r.student_id !== null);

  if (pushRecords.length > 0 && import.meta.env.VITE_USE_DB_WEBHOOK !== 'true') {
    supabase.functions
      .invoke('send-push', { body: { records: pushRecords } })
      .catch((err) => console.warn('FCM dispatch warning:', err));
  }

  return { insertedIds: inserted.map((r) => r.id) };
}
