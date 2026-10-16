import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useState, useCallback, useMemo, type ReactNode } from 'react';

import { ToastContext, type ToastMessage } from './use-toast';

const RADIX_BASE = 36;
const STRING_SUBSTRING_START = 2;
const STRING_SUBSTRING_END = 9;
const DEFAULT_TOAST_DURATION_MS = 5000;

function ToastItem({ toast, onClose }: { toast: ToastMessage; onClose: (id: string) => void }) {
  return (
    <div
      className={`rounded-overlay shadow-floating pointer-events-auto flex items-start gap-3 border p-4 transition-all ${
        toast.type === 'error'
          ? 'bg-destructive/10 border-destructive text-destructive'
          : toast.type === 'success'
            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
            : 'bg-card border-border text-foreground'
      }`}
    >
      {toast.type === 'error' && <AlertCircle className="mt-0.5 size-5 shrink-0" />}
      {toast.type === 'success' && <CheckCircle2 className="mt-0.5 size-5 shrink-0" />}
      {toast.type === 'info' && <Info className="mt-0.5 size-5 shrink-0" />}
      <div className="text-label sm:text-body flex-1">
        {toast.title && <h4 className="mb-0.5 font-semibold">{toast.title}</h4>}
        <p>{toast.message}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          onClose(toast.id);
        }}
        className="text-muted-foreground hover:text-foreground cursor-pointer"
        aria-label="Đóng thông báo"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = Math.random()
        .toString(RADIX_BASE)
        .substring(STRING_SUBSTRING_START, STRING_SUBSTRING_END);
      const newToast: ToastMessage = { ...toast, id };
      setToasts((prev) => [...prev, newToast]);

      setTimeout(() => {
        removeToast(id);
      }, DEFAULT_TOAST_DURATION_MS);
    },
    [removeToast],
  );

  const value = useMemo(
    () => ({ toasts, showToast, removeToast }),
    [toasts, showToast, removeToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="aria-live-polite pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onClose={removeToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
