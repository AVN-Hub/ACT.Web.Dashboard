import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { Button, Input } from '../components/ui';

export const LoginPage: React.FC = () => {
  const { signIn, authError } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!identifier.trim() || !password) {
      setLocalError('Please enter your admin username/phone/email and password.');
      return;
    }
    setLoading(true);
    try {
      await signIn(identifier.trim(), password);
    } finally {
      setLoading(false);
    }
  };

  const errMsg = localError ?? authError;

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#1A1B23] px-4 py-10 text-[#F8F8FA]">
      {/* Decorative pastel orbs */}
      <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#8E7CF0]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#FCD574]/15 blur-3xl" />
      <div className="pointer-events-none absolute right-1/3 top-1/4 h-56 w-56 rounded-full bg-[#FFAEC6]/10 blur-3xl" />

      <div className="relative z-10 w-full max-w-[420px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-[#323443] bg-[#23242E] p-1 shadow-xl">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="Aravind Tuition Center"
              className="h-full w-full scale-110 object-contain"
            />
          </div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-[#FCD574]">
            Aravind Tuition Center
          </p>
          <h1 className="mt-1.5 text-3xl font-black tracking-tight text-white">ATC Dashboard</h1>
        </div>

        <form
          onSubmit={handleSubmit}
          autoComplete="off"
          className="rounded-3xl border border-[#323443] bg-[#23242E]/95 p-7 sm:p-8 shadow-2xl backdrop-blur-sm"
        >
          <h2 className="mb-6 text-center text-xl font-extrabold tracking-tight text-white">
            Admin Login
          </h2>

          {!isSupabaseConfigured ? (
            <div className="mb-4 rounded-xl border border-[#6B5A2D] bg-[#362F1D] p-3 text-xs text-[#FCD574]">
              Missing Supabase config in <code>.env</code> (<code>VITE_SUPABASE_URL</code> &amp;{' '}
              <code>VITE_SUPABASE_ANON_KEY</code>).
            </div>
          ) : null}

          {errMsg ? (
            <div className="mb-4 rounded-xl border border-[#703D4F] bg-[#3A232B] p-3 text-xs font-medium text-[#FFAEC6]">
              {errMsg}
            </div>
          ) : null}

          <div className="space-y-4">
            <Input
              label="Admin Email or Phone"
              placeholder="Enter email or phone number"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="off"
              className="!border-[#3C3F51] !bg-[#14151C] !text-white placeholder:!text-[#6E7185]"
            />

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Password
              </span>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  placeholder="Enter admin password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-[#3C3F51] bg-[#14151C] px-3.5 py-2.5 pr-11 text-sm text-white placeholder:text-[#6E7185] focus:border-[#8E7CF0] focus:outline-none focus:ring-2 focus:ring-[#8E7CF0]/25 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#888B9F] hover:text-white transition"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
          </div>

          <Button
            type="submit"
            loading={loading}
            className="mt-6 w-full py-3 !bg-[#8E7CF0] !text-[#15161E] hover:!bg-[#9D8CF7]"
          >
            <Lock className="h-4 w-4" />
            Login
          </Button>
        </form>
      </div>
    </div>
  );
};
