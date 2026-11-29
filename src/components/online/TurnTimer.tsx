import { Timer } from 'lucide-react';

interface Props {
  msLeft: number;
  totalSeconds: number;
}

/** Yellow timer pill with a draining ring; turns red in the last 10 seconds. */
export function TurnTimer({ msLeft, totalSeconds }: Props) {
  const secs = Math.ceil(msLeft / 1000);
  const urgent = secs <= 10;
  const frac = Math.max(0, Math.min(1, msLeft / (totalSeconds * 1000)));

  return (
    <div
      role="timer"
      aria-label={`${secs} seconds left`}
      className={
        urgent
          ? 'inline-flex items-center gap-2 rounded-full pl-2 pr-4 py-1.5 font-display font-bold text-2xl text-white animate-pulse'
          : 'inline-flex items-center gap-2 rounded-full pl-2 pr-4 py-1.5 font-display font-bold text-2xl text-sun'
      }
      style={{
        background: urgent ? 'rgba(244,63,94,0.85)' : 'rgba(20,8,60,0.55)',
        border: `2px solid ${urgent ? '#FDA4AF' : '#FFC933'}`,
        boxShadow: urgent ? '0 0 24px rgba(244,63,94,0.55)' : '0 0 22px rgba(255,201,51,0.35)',
      }}
    >
      <span className="relative w-8 h-8">
        <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
          <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
          <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round"
            strokeDasharray={`${frac * 94.2} 94.2`} style={{ transition: 'stroke-dasharray 0.25s linear' }} />
        </svg>
        <Timer size={14} className="absolute inset-0 m-auto" />
      </span>
      {secs}s
    </div>
  );
}
