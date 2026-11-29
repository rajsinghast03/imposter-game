import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { HatMark } from './Mascot';
import { cx } from './cx';

// ---------------------------------------------------------------- page shell

export function Page({ tone = 'light', className, children }: { tone?: 'light' | 'night'; className?: string; children: ReactNode }) {
  return <div className={cx(tone === 'night' ? 'im-night' : 'im-page', 'flex flex-col', className)}>{children}</div>;
}

/** App wordmark: hat icon + "Impostor". */
export function Logo({ size = 'md', tone = 'light' }: { size?: 'sm' | 'md'; tone?: 'light' | 'night' }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <HatMark className={size === 'sm' ? 'w-7 h-6' : 'w-9 h-7'} />
      <span
        className={cx('font-display font-bold tracking-tight', size === 'sm' ? 'text-lg' : 'text-xl', tone === 'night' ? 'text-white' : 'text-brand-900')}
      >
        Impostor
      </span>
    </span>
  );
}

/** Top bar: back button, centered title (or logo), optional right slot. */
export function TopBar({
  onBack, title, right, tone = 'light', backLabel = 'Back',
}: { onBack?: () => void; title?: ReactNode; right?: ReactNode; tone?: 'light' | 'night'; backLabel?: string }) {
  return (
    <header className="im-safe-top px-4 pb-2 flex-shrink-0">
      <div className="max-w-5xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-h-[44px]">
        <div className="justify-self-start">
          {onBack && (
            <button
              onClick={onBack}
              className={cx(tone === 'night' ? 'im-icon-btn-night' : 'im-icon-btn', 'sm:w-auto sm:px-3 sm:gap-1.5')}
              aria-label={backLabel}
            >
              <ArrowLeft size={18} strokeWidth={2.5} />
              <span className="hidden sm:inline font-display font-semibold">{backLabel}</span>
            </button>
          )}
        </div>
        <div className="justify-self-center min-w-0">{title ?? <Logo size="sm" tone={tone} />}</div>
        <div className="justify-self-end">{right}</div>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- building blocks

export function Card({ tone = 'light', className, children }: { tone?: 'light' | 'night'; className?: string; children: ReactNode }) {
  return <section className={cx(tone === 'night' ? 'im-card-night' : 'im-card', className)}>{children}</section>;
}

type Variant = 'sun' | 'violet' | 'white' | 'ghost' | 'glass' | 'danger';
// Full class names written out so Tailwind keeps them (it drops classes built at runtime).
const VARIANT_CLASS: Record<Variant, string> = {
  sun: 'im-btn-sun',
  violet: 'im-btn-violet',
  white: 'im-btn-white',
  ghost: 'im-btn-ghost',
  glass: 'im-btn-glass',
  danger: 'im-btn-danger',
};
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
}

export function Button({ variant = 'sun', size = 'md', block, className, children, ...rest }: BtnProps) {
  const sizes = { sm: 'px-3.5 py-2 text-sm', md: 'px-5 py-3 text-base', lg: 'px-6 py-4 text-lg' };
  return (
    <button {...rest} className={cx('im-btn', VARIANT_CLASS[variant], sizes[size], block && 'w-full', className)}>
      {children}
    </button>
  );
}

const AVATAR_COLORS = [
  ['#FFE4B5', '#B45309'], ['#DCD0FF', '#5B2DD6'], ['#C7F0DB', '#047857'], ['#FFD6E0', '#BE123C'],
  ['#CDE7FF', '#1D4ED8'], ['#FFEFA3', '#A16207'], ['#E9D5FF', '#7E22CE'], ['#D1FAE5', '#0F766E'],
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Initial in a soft colored circle, color stable per name. */
export function Avatar({ name, size = 36, className }: { name: string; size?: number; className?: string }) {
  const [bg, fg] = AVATAR_COLORS[hash(name) % AVATAR_COLORS.length];
  return (
    <span
      className={cx('inline-flex items-center justify-center rounded-full font-display font-bold flex-shrink-0', className)}
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.44, boxShadow: '0 0 0 2px #fff' }}
      aria-hidden="true"
    >
      {name.trim()[0]?.toUpperCase() ?? '?'}
    </span>
  );
}

export function Stepper({
  value, display, canDec, canInc, onDec, onInc, label,
}: { value: number; display?: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void; label: string }) {
  const btn = 'w-8 h-8 rounded-xl flex items-center justify-center font-display font-bold text-lg text-brand-800 bg-brand-100 disabled:opacity-30 active:scale-95 transition';
  return (
    <div className="flex items-center gap-1.5">
      <button onClick={onDec} disabled={!canDec} className={btn} aria-label={`Decrease ${label}`}>−</button>
      <span className="min-w-[44px] text-center font-display font-bold text-ink text-base">{display ?? value}</span>
      <button onClick={onInc} disabled={!canInc} className={btn} aria-label={`Increase ${label}`}>+</button>
    </div>
  );
}

/** Falling confetti for celebrations. Decorative. */
export function Confetti({ pieces = 28 }: { pieces?: number }) {
  const colors = ['#FFC933', '#7B4DFF', '#FB7185', '#34D399', '#60A5FA', '#F472B6'];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => {
        const left = (i * 37) % 100;
        const delay = (i * 0.37) % 4;
        const dur = 4 + ((i * 13) % 30) / 10;
        return (
          <span
            key={i}
            className="im-confetti"
            style={{
              left: `${left}%`,
              background: colors[i % colors.length],
              animationDuration: `${dur}s`,
              animationDelay: `-${delay}s`,
              transform: `rotate(${i * 25}deg)`,
              ['--drift' as string]: `${((i % 5) - 2) * 30}px`,
              ['--spin' as string]: `${360 + (i % 4) * 180}deg`,
              width: i % 3 === 0 ? 8 : 10,
              height: i % 3 === 0 ? 8 : 14,
              borderRadius: i % 3 === 0 ? '50%' : 3,
            }}
          />
        );
      })}
    </div>
  );
}

