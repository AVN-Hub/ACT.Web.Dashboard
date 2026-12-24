import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://placeholder.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'placeholder-anon-key';

export const isSupabaseConfigured =
  !SUPABASE_URL.includes('placeholder.supabase.co') &&
  SUPABASE_ANON_KEY !== 'placeholder-anon-key';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export async function callAdminStudentsFn<T = Record<string, unknown>>(
  body: Record<string, unknown>
): Promise<T> {
  const { data, error } = await supabase.functions.invoke('admin-students', { body });
  if (error) {
    throw new Error(error.message || 'Server request failed');
  }
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
  return data as T;
}
