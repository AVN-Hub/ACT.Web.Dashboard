import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { UserProfile } from '../types/database';

interface AuthCtx {
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  unreadCount: number;
  authError: string | null;
  signIn: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('student_id', null)
        .eq('is_read', false);
      setUnreadCount(count ?? 0);
    } catch {
      // Non-fatal
    }
  }, []);

  // Restore saved admin session on load
  useEffect(() => {
    let active = true;

    const verifySession = async (nextSession: Session | null) => {
      if (!nextSession) {
        if (active) {
          setSession(null);
          setProfile(null);
          setUnreadCount(0);
          setLoading(false);
        }
        return;
      }

      try {
        const { data: prof, error: profErr } = await supabase
          .from('users')
          .select('*')
          .eq('id', nextSession.user.id)
          .single();

        if (!active) return;

        if (profErr || !prof || prof.role !== 'admin' || !prof.is_active) {
          await supabase.auth.signOut().catch(() => {});
          setSession(null);
          setProfile(null);
          setUnreadCount(0);
          setAuthError('Access denied. This dashboard is strictly for active admins.');
        } else {
          setSession(nextSession);
          setProfile(prof as UserProfile);
          refreshUnreadCount();
        }
      } catch {
        if (active) {
          setSession(null);
          setProfile(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    supabase.auth
      .getSession()
      .then(({ data }) => verifySession(data.session))
      .catch(() => {
        if (active) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_OUT') {
        if (active) {
          setSession(null);
          setProfile(null);
          setUnreadCount(0);
        }
      } else if (event === 'TOKEN_REFRESHED' && nextSession) {
        if (active) setSession(nextSession);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshUnreadCount]);

  const signIn = useCallback(
    async (identifier: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      setAuthError(null);
      const raw = identifier.trim();
      let email = raw.toLowerCase();

      if (!raw.includes('@')) {
        const { data: resolved, error: resolveErr } = await supabase.rpc('resolve_login_email', {
          p_identifier: raw,
        });
        if (resolveErr || !resolved || typeof resolved !== 'string') {
          const msg = 'No admin account found with that phone number or username.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }
        email = resolved;
      }

      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.session) {
        const msg = 'Invalid credentials. Please check your username and password.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      // Strictly enforce ADMIN-ONLY access
      const { data: prof, error: profErr } = await supabase
        .from('users')
        .select('*')
        .eq('id', data.session.user.id)
        .single();

      if (profErr || !prof || prof.role !== 'admin' || !prof.is_active) {
        await supabase.auth.signOut().catch(() => {});
        const msg = 'Access denied. This dashboard is strictly for Aravind Tuition Center admins.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      setSession(data.session);
      setProfile(prof as UserProfile);
      refreshUnreadCount();
      return { ok: true };
    },
    [refreshUnreadCount]
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut().catch(() => {});
    setSession(null);
    setProfile(null);
    setUnreadCount(0);
    setAuthError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        unreadCount,
        authError,
        signIn,
        signOut,
        refreshUnreadCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
