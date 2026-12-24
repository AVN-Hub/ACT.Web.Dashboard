import React from 'react';
import { X } from 'lucide-react';

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div
    className={`rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-sm ${className}`}
  >
    {children}
  </div>
);

type BadgeTone = 'neutral' | 'lavender' | 'sage' | 'butter' | 'blush';

export const Badge: React.FC<{
  label: string;
  tone?: BadgeTone;
  className?: string;
}> = ({ label, tone = 'neutral', className = '' }) => {
  const styles: Record<BadgeTone, string> = {
    neutral:
      'bg-[#F1F1F6] text-[#454759] border-[#E5E6EE] dark:bg-[#2C2D3A] dark:text-[#C2C4D4] dark:border-[#3C3F51]',
    lavender:
      'bg-[#F0EEFC] text-[#5E4ED8] border-[#D5CEF7] dark:bg-[#2E2A4A] dark:text-[#A99BF9] dark:border-[#474074]',
    sage:
      'bg-[#EAF6E9] text-[#2E7330] border-[#B7E0B4] dark:bg-[#203122] dark:text-[#8AC985] dark:border-[#3C5C3D]',
    butter:
      'bg-[#FFF6D8] text-[#A86200] border-[#FCD574] dark:bg-[#362F1D] dark:text-[#FCD574] dark:border-[#6B5A2D]',
    blush:
      'bg-[#FFEBF1] text-[#B5335E] border-[#FFAEC6] dark:bg-[#3A232B] dark:text-[#FFAEC6] dark:border-[#703D4F]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${styles[tone]} ${className}`}
    >
      {label}
    </span>
  );
};

type BtnVariant = 'primary' | 'secondary' | 'sage' | 'butter' | 'blush' | 'ghost';

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: BtnVariant;
    size?: 'sm' | 'md';
    loading?: boolean;
  }
> = ({ variant = 'primary', size = 'md', loading = false, className = '', children, disabled, ...rest }) => {
  const variants: Record<BtnVariant, string> = {
    primary:
      'bg-[#5E4ED8] text-white hover:bg-[#4F40C2] dark:bg-[#8E7CF0] dark:text-[#15161E] dark:hover:bg-[#9D8CF7]',
    secondary:
      'bg-[#F0EEFC] text-[#5E4ED8] border border-[#D5CEF7] hover:bg-[#E4E0FA] dark:bg-[#2E2A4A] dark:text-[#A99BF9] dark:border-[#474074] dark:hover:bg-[#38335B]',
    sage:
      'bg-[#2E7330] text-white hover:bg-[#256027] dark:bg-[#8AC985] dark:text-[#15161E] dark:hover:bg-[#9AD495]',
    butter:
      'bg-[#D98A00] text-white hover:bg-[#C07A00] dark:bg-[#FCD574] dark:text-[#15161E] dark:hover:bg-[#FDDC8A]',
    blush:
      'bg-[#C23867] text-white hover:bg-[#A92E58] dark:bg-[#FFAEC6] dark:text-[#15161E] dark:hover:bg-[#FFBBD0]',
    ghost:
      'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-alt)]',
  };
  const sizes = size === 'sm' ? 'px-3 py-1.5 text-xs rounded-lg' : 'px-4 py-2.5 text-sm rounded-xl';
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${variants[variant]} ${sizes} ${className}`}
      {...rest}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : null}
      {children}
    </button>
  );
};

export const Input: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }
> = ({ label, hint, className = '', ...rest }) => (
  <label className="block">
    {label ? (
      <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
        {label}
      </span>
    ) : null}
    <input
      className={`w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 py-2.5 text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:border-[#5E4ED8] dark:focus:border-[#8E7CF0] focus:outline-none focus:ring-2 focus:ring-[#5E4ED8]/20 dark:focus:ring-[#8E7CF0]/25 transition ${className}`}
      {...rest}
    />
    {hint ? <span className="mt-1 block text-[11px] text-[var(--text-muted)]">{hint}</span> : null}
  </label>
);

export const Textarea: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }
> = ({ label, className = '', ...rest }) => (
  <label className="block">
    {label ? (
      <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
        {label}
      </span>
    ) : null}
    <textarea
      className={`w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 py-2.5 text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:border-[#5E4ED8] dark:focus:border-[#8E7CF0] focus:outline-none focus:ring-2 focus:ring-[#5E4ED8]/20 dark:focus:ring-[#8E7CF0]/25 transition ${className}`}
      {...rest}
    />
  </label>
);

export const Modal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ open, title, subtitle, onClose, wide = false, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm animate-fade-in">
      <div className="absolute inset-0" onClick={onClose} />
      <div
        className={`relative z-10 flex max-h-[92dvh] w-full flex-col rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl animate-scale-in ${
          wide ? 'max-w-3xl' : 'max-w-lg'
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-color)] px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-main)]">{title}</h3>
            {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-main)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ icon, title, subtitle, action }) => (
  <div className="flex flex-col items-center justify-center py-14 text-center">
    <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0EEFC] text-[#5E4ED8] dark:bg-[#2E2A4A] dark:text-[#9D8CF7]">
      {icon}
    </div>
    <p className="text-sm font-bold text-[var(--text-main)]">{title}</p>
    {subtitle ? <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
    {action ? <div className="mt-4">{action}</div> : null}
  </div>
);

export const PageLoader: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div className="flex flex-col items-center justify-center py-20 text-[var(--text-muted)]">
    <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-[#8E7CF0]/30 border-t-[#8E7CF0]" />
    <p className="mt-3 text-xs font-medium">{label}</p>
  </div>
);
