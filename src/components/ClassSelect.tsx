import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ClassRecord } from '../types/database';

interface ClassSelectProps {
  label?: string;
  value: string;
  onChange: (className: string) => void;
  placeholder?: string;
  allowCreate?: boolean;
  extraOptions?: string[];
}

export const ClassSelect: React.FC<ClassSelectProps> = ({
  label = 'Class',
  value,
  onChange,
  placeholder = 'Select or create class',
  allowCreate = true,
  extraOptions = [],
}) => {
  const [open, setOpen] = useState(false);
  const [classes, setClasses] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    const { data } = await supabase.from('classes').select('id, name').order('name');
    const dbNames = ((data as ClassRecord[]) ?? []).map((c) => c.name.trim()).filter(Boolean);
    const merged = new Map<string, string>();
    for (const n of [...dbNames, ...extraOptions.map((x) => x.trim()).filter(Boolean)]) {
      if (!merged.has(n.toLowerCase())) merged.set(n.toLowerCase(), n);
    }
    setClasses(Array.from(merged.values()).sort((a, b) => a.localeCompare(b)));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const allOptions = useMemo(() => {
    if (value && !classes.some((c) => c.toLowerCase() === value.trim().toLowerCase())) {
      return [value.trim(), ...classes];
    }
    return classes;
  }, [classes, value]);

  const trimmed = query.trim();
  const filtered = allOptions.filter((c) => !trimmed || c.toLowerCase().includes(trimmed.toLowerCase()));
  const exactExists =
    trimmed.length > 0 && allOptions.some((c) => c.toLowerCase() === trimmed.toLowerCase());

  const handleCreate = async () => {
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      const { error } = await supabase.from('classes').insert({ name: trimmed });
      if (error && !error.message.toLowerCase().includes('duplicate')) {
        throw new Error(error.message);
      }
      await load();
      onChange(trimmed);
      setQuery('');
      setOpen(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      {label ? (
        <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
          {label}
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => {
          load();
          setOpen((v) => !v);
        }}
        className="flex w-full items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 py-2.5 text-left text-sm text-[var(--text-main)] hover:border-[#8E7CF0] transition"
      >
        <span className={value ? 'font-medium' : 'text-[var(--text-muted)]'}>
          {value ? `Class ${value}` : placeholder}
        </span>
        <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl">
          <div className="flex items-center gap-2 border-b border-[var(--border-color)] px-3 py-2">
            <Search className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={allowCreate ? 'Search or type new class...' : 'Search class...'}
              className="w-full bg-transparent text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
          {allowCreate && trimmed && !exactExists ? (
            <button
              type="button"
              disabled={creating}
              onClick={handleCreate}
              className="flex w-full items-center gap-2 border-b border-[var(--border-color)] bg-[#F0EEFC] px-3.5 py-2.5 text-left text-xs font-bold text-[#5E4ED8] hover:bg-[#E4E0FA] dark:bg-[#2E2A4A] dark:text-[#A99BF9]"
            >
              <Plus className="h-4 w-4" />
              {creating ? 'Creating...' : `Create Class "${trimmed}"`}
            </button>
          ) : null}
          <div className="max-h-52 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-3.5 py-3 text-xs text-[var(--text-muted)]">No classes found.</p>
            ) : (
              filtered.map((cls) => {
                const selected = cls.toLowerCase() === value.toLowerCase();
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => {
                      onChange(cls);
                      setQuery('');
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition hover:bg-[var(--bg-surface-alt)] ${
                      selected
                        ? 'bg-[#F0EEFC] font-bold text-[#5E4ED8] dark:bg-[#2E2A4A] dark:text-[#A99BF9]'
                        : 'text-[var(--text-main)]'
                    }`}
                  >
                    <span>Class {cls}</span>
                    {selected ? <span className="text-xs">Selected</span> : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
