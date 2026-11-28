import type { ToastItem, ToastVariant } from '../../context/toastContextValue';
import { CloseIcon } from './Icons';

interface ToastViewportProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  success: 'border-emerald-200 bg-white text-slate-900 border-l-4 border-l-emerald-600',
  error: 'border-rose-200 bg-white text-slate-900 border-l-4 border-l-rose-600',
  warning: 'border-amber-200 bg-white text-slate-900 border-l-4 border-l-amber-600',
  info: 'border-sky-200 bg-white text-slate-900 border-l-4 border-l-sky-600',
};

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-full sm:max-w-sm"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.variant === 'error' || toast.variant === 'warning' ? 'alert' : 'status'}
          className={`pointer-events-auto flex items-start justify-between gap-3 rounded-lg border p-3.5 shadow-lg ${VARIANT_CLASSES[toast.variant]}`}
        >
          <div className="min-w-0 flex-1 text-sm">
            {toast.title && (
              <p className="font-semibold text-slate-900">{toast.title}</p>
            )}
            <p className="text-slate-700 leading-snug">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
