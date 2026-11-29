import { Timer } from 'lucide-react';
import { S } from '../../online/style';

interface Props {
  msLeft: number;
  totalSeconds: number;
}

/** Seconds left + a shrinking bar; turns red in the last 10 seconds. */
export function TurnTimer({ msLeft, totalSeconds }: Props) {
  const secs = Math.ceil(msLeft / 1000);
  const urgent = secs <= 10;
  const color = urgent ? S.red : S.lemon;
  const pct = Math.min(100, (msLeft / (totalSeconds * 1000)) * 100);

  return (
    <div className="flex items-center gap-2" role="timer" aria-label={`${secs} seconds left`}>
      <Timer size={14} style={{ color }} className={urgent ? 'animate-pulse' : undefined} />
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(245,213,71,0.10)' }}>
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: color, transition: 'width 0.25s linear, background 0.3s' }}
        />
      </div>
      <span style={{ color, fontFamily: S.mono, fontSize: '13px', minWidth: '34px', textAlign: 'right', fontWeight: 700 }}>
        {secs}s
      </span>
    </div>
  );
}
