import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose?: () => void;
  title?: string;
  children: ReactNode;
}

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Modal({ open, onClose, title, children }: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-brand-900/40 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div
        className="relative w-full max-w-lg im-card rounded-b-none sm:rounded-3xl p-5 pb-6 im-safe-bottom animate-slide-up max-h-[90dvh] flex flex-col"
        style={{ background: 'rgba(255,255,255,0.97)' }}
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full mx-auto mb-4 bg-brand-200" />
        {title && (
          <div className="flex items-center mb-4">
            <h2 className="font-display font-bold text-xl text-ink">{title}</h2>
            {onClose && (
              <button onClick={onClose} className="ml-auto im-icon-btn w-9 h-9" aria-label="Close">
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className="min-h-0 flex flex-col">{children}</div>
      </div>
    </div>
  );
}
