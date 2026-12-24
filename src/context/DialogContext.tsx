import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '../components/ui';

export type DialogTone = 'primary' | 'sage' | 'butter' | 'blush';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
  icon?: 'trash' | 'warning' | 'info' | 'check';
}

export interface AlertOptions {
  title?: string;
  message: string;
  buttonLabel?: string;
  tone?: DialogTone;
}

interface ToastItem {
  id: number;
  message: string;
  tone: DialogTone;
}

interface DialogCtx {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  showAlert: (opts: AlertOptions | string) => Promise<void>;
  toast: (message: string, tone?: DialogTone) => void;
}

const DialogContext = createContext<DialogCtx | null>(null);

const TONE_ICON_BG: Record<DialogTone, string> = {
  primary: 'bg-[#F0EEFC] text-[#5E4ED8] border-[#D5CEF7] dark:bg-[#2E2A4A] dark:text-[#A99BF9] dark:border-[#474074]',
  sage: 'bg-[#EAF6E9] text-[#2E7330] border-[#B7E0B4] dark:bg-[#203122] dark:text-[#8AC985] dark:border-[#3C5C3D]',
  butter: 'bg-[#FFF6D8] text-[#A86200] border-[#FCD574] dark:bg-[#362F1D] dark:text-[#FCD574] dark:border-[#6B5A2D]',
  blush: 'bg-[#FFEBF1] text-[#B5335E] border-[#FFAEC6] dark:bg-[#3A232B] dark:text-[#FFAEC6] dark:border-[#703D4F]',
};

const TOAST_STYLE: Record<DialogTone, string> = {
  primary: 'border-[#D5CEF7] bg-[#F0EEFC] text-[#3F31B0] dark:border-[#474074] dark:bg-[#232138] dark:text-[#C5BAFC]',
  sage: 'border-[#B7E0B4] bg-[#EAF6E9] text-[#215923] dark:border-[#3C5C3D] dark:bg-[#1C2C1E] dark:text-[#9FD69B]',
  butter: 'border-[#FCD574] bg-[#FFF6D8] text-[#804900] dark:border-[#6B5A2D] dark:bg-[#302919] dark:text-[#FCD574]',
  blush: 'border-[#FFAEC6] bg-[#FFEBF1] text-[#962249] dark:border-[#703D4F] dark:bg-[#331E25] dark:text-[#FFB8CE]',
};

type ActiveDialog =
  | { kind: 'confirm'; opts: ConfirmOptions; resolve: (val: boolean) => void }
  | { kind: 'alert'; opts: AlertOptions; resolve: () => void };

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextToastId = useRef(1);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({ kind: 'confirm', opts, resolve });
    });
  }, []);

  const showAlert = useCallback((opts: AlertOptions | string) => {
    const normalized: AlertOptions =
      typeof opts === 'string'
        ? { title: 'Notice', message: opts, tone: 'blush' }
        : opts;
    return new Promise<void>((resolve) => {
      setDialog({ kind: 'alert', opts: normalized, resolve });
    });
  }, []);

  const toast = useCallback((message: string, tone: DialogTone = 'sage') => {
    const id = nextToastId.current++;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const closeCancel = useCallback(() => {
    setDialog((prev) => {
      if (!prev) return null;
      if (prev.kind === 'confirm') prev.resolve(false);
      else prev.resolve();
      return null;
    });
  }, []);

  const closeAccept = useCallback(() => {
    setDialog((prev) => {
      if (!prev) return null;
      if (prev.kind === 'confirm') prev.resolve(true);
      else prev.resolve();
      return null;
    });
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCancel();
      if (e.key === 'Enter' && dialog.kind === 'alert') closeAccept();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeAccept, closeCancel, dialog]);

  const tone: DialogTone = dialog?.opts.tone ?? (dialog?.kind === 'confirm' ? 'blush' : 'primary');

  const renderIcon = () => {
    if (dialog?.kind === 'confirm') {
      const iconKind = dialog.opts.icon ?? (tone === 'blush' ? 'trash' : tone === 'butter' ? 'warning' : tone === 'sage' ? 'check' : 'info');
      if (iconKind === 'trash') return <Trash2 className="h-5 w-5" />;
      if (iconKind === 'warning') return <AlertTriangle className="h-5 w-5" />;
      if (iconKind === 'check') return <CheckCircle2 className="h-5 w-5" />;
      return <Info className="h-5 w-5" />;
    }
    if (tone === 'blush') return <AlertTriangle className="h-5 w-5" />;
    if (tone === 'sage') return <CheckCircle2 className="h-5 w-5" />;
    return <Info className="h-5 w-5" />;
  };

  return (
    <DialogContext.Provider value={{ confirm, showAlert, toast }}>
      {children}

      {/* Global Confirmation / Alert Dialog */}
      {dialog ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="absolute inset-0" onClick={closeCancel} />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl animate-scale-in">
            <button
              onClick={closeCancel}
              aria-label="Close dialog"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-main)] transition"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-start gap-4 pr-6">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${TONE_ICON_BG[tone]}`}
              >
                {renderIcon()}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-extrabold text-[var(--text-main)]">
                  {dialog.opts.title ?? (dialog.kind === 'confirm' ? 'Confirm Action' : 'Notice')}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {dialog.opts.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              {dialog.kind === 'confirm' ? (
                <>
                  <Button variant="ghost" onClick={closeCancel}>
                    {dialog.opts.cancelLabel ?? 'Cancel'}
                  </Button>
                  <Button
                    autoFocus
                    variant={tone}
                    onClick={closeAccept}
                  >
                    {dialog.opts.confirmLabel ?? 'Confirm'}
                  </Button>
                </>
              ) : (
                <Button autoFocus variant={tone} onClick={closeAccept}>
                  {dialog.opts.buttonLabel ?? 'OK'}
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Floating Toast Stack */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[110] flex max-w-sm flex-col gap-2.5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-bold shadow-xl backdrop-blur-md animate-slide-up ${TOAST_STYLE[t.tone]}`}
          >
            {t.tone === 'sage' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : t.tone === 'blush' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </DialogContext.Provider>
  );
};

export const useDialog = () => {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used inside DialogProvider');
  return ctx;
};
