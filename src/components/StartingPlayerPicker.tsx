import { useEffect, useRef, useState } from 'react';
import { Shuffle, ArrowRight } from 'lucide-react';
import { Button } from './ui/kit';

interface Props {
  players: string[];
  winner: string;
  onDone: () => void;
}


// Intervals simulate a slot machine slowing down
const SCHEDULE = [
  60, 60, 60, 60, 60, 60, 60, 60,   // fast
  80, 80, 80, 80, 80,                // medium-fast
  110, 110, 110,                      // medium
  160, 160,                           // slowing
  230, 230,                           // slow
  320,                                // very slow
  450,                                // final approach
];

export function StartingPlayerPicker({ players, winner, onDone }: Props) {
  const [current, setCurrent] = useState(players[0]);
  const [done, setDone] = useState(false);
  const stepRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Build a sequence: cycle through players randomly, end on winner
    const sequence: string[] = [];
    const shuffled = [...players].sort(() => Math.random() - 0.5);
    for (let i = 0; i < SCHEDULE.length - 1; i++) {
      sequence.push(shuffled[i % shuffled.length]);
    }
    sequence.push(winner); // always end on winner

    const tick = () => {
      const step = stepRef.current;
      if (step >= sequence.length) {
        setDone(true);
        return;
      }
      setCurrent(sequence[step]);
      stepRef.current = step + 1;
      timerRef.current = setTimeout(tick, SCHEDULE[step]);
    };

    timerRef.current = setTimeout(tick, 200); // small delay before start
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, []);

  return (
    <div className="im-night fixed inset-0 z-50 flex flex-col items-center justify-center px-6 im-safe-top im-safe-bottom">
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center gap-7">
        <div className="text-center">
          <p className="inline-flex items-center gap-2 text-sm font-bold text-white/70"><Shuffle size={16} className="text-sun" /> Picking who starts</p>
          <h1 className="font-display font-bold text-3xl text-white mt-1">Who starts the discussion?</h1>
        </div>

        <div
          className="w-full rounded-3xl flex items-center justify-center py-10 px-6 transition-all"
          style={{
            background: done ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.10)',
            border: `2px solid ${done ? '#FFC933' : 'rgba(255,255,255,0.2)'}`,
            boxShadow: done ? '0 0 50px rgba(255,201,51,0.45)' : 'none',
          }}
        >
          <div key={done ? 'done' : current} className="text-center" style={{ animation: done ? 'none' : 'slotFlicker 0.05s ease' }}>
            <div className={done ? 'font-display font-bold text-brand-900 anim-stamp' : 'font-display font-bold text-white'} style={{ fontSize: current.length > 10 ? '34px' : '46px' }}>
              {current}
            </div>
            {done && <div className="mt-1 font-bold text-ink-soft">goes first!</div>}
          </div>
        </div>

        {!done && (
          <div className="flex items-center gap-2" aria-hidden="true">
            {players.map((p) => (
              <div key={p} className="rounded-full transition-all duration-75 h-1.5" style={{ width: p === current ? 24 : 6, background: p === current ? '#FFC933' : 'rgba(255,255,255,0.3)' }} />
            ))}
          </div>
        )}

        {done && (
          <Button variant="sun" size="lg" block onClick={onDone} className="animate-fade-in">
            Start Discussion <ArrowRight size={20} />
          </Button>
        )}
      </div>

      <style>{`
        @keyframes slotFlicker {
          0% { opacity: 0.3; transform: scaleY(0.85); }
          100% { opacity: 1; transform: scaleY(1); }
        }
      `}</style>
    </div>
  );
}
