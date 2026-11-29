import { useEffect, useMemo, useState } from 'react';
import type { Room, RoomResult } from '../../online/types';
import { playerName, REVEAL_DURATION_MS } from '../../online/types';
import { S } from '../../online/style';

/** Timeline, in ms after the host revealed. Every device derives the same frame from the same clock. */
const T = {
  countdownEnd: 3000,
  accusedName: 3700,
  truthStart: 5600,
  spinStart: 6000,
  spinEnd: 8600,
  verdict: 9100,
  end: REVEAL_DURATION_MS,
};

/** Slot-machine tick times: fast at first, slowing to a stop on the impostor. */
const SPIN_TICKS: number[] = (() => {
  const ticks: number[] = [];
  let t = T.spinStart;
  let gap = 55;
  while (t < T.spinEnd) {
    ticks.push(t);
    t += gap;
    gap *= 1.11;
  }
  ticks.push(T.spinEnd);
  return ticks;
})();

interface Props {
  room: Room;
  result: RoomResult;
  /** ms since the reveal when this component mounted (0 = just happened). */
  startAt: number;
  onDone: () => void;
}

export function RevealSequence({ room, result, startAt, onDone }: Props) {
  const [mountedAt] = useState(() => performance.now());
  const [t, setT] = useState(startAt);

  useEffect(() => {
    const id = setInterval(() => {
      const now = startAt + (performance.now() - mountedAt);
      setT(now);
      if (now >= T.end) {
        clearInterval(id);
        onDone();
      }
    }, 50);
    return () => clearInterval(id);
  }, [startAt, mountedAt, onDone]);

  const caught = result.winner === 'civilians';
  const accused = result.accusedUid;
  const accusedVotes = accused ? result.tally[accused] ?? 0 : 0;
  const impostors = result.imposterUids;

  // Name shown in the slot at time t. Built backwards from the final tick so it
  // always lands on the (first) impostor, identically on every device.
  const slotName = useMemo(() => {
    const names = room.order.length > 0 ? room.order : impostors;
    const land = Math.max(0, names.indexOf(impostors[0]));
    const ticked = SPIN_TICKS.filter((x) => x <= t).length;
    const stepsFromEnd = SPIN_TICKS.length - Math.max(1, ticked);
    const n = names.length;
    const idx = (((land - stepsFromEnd) % n) + n) % n;
    return playerName(room, names[idx]);
  }, [t, room, impostors]);

  const landed = t >= T.spinEnd;
  const digit = t < T.countdownEnd ? 3 - Math.floor(t / 1000) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center select-none"
      style={{ background: 'radial-gradient(ellipse at 50% 40%, #1E1E28 0%, #0B0B10 75%)' }}
      onClick={onDone}
      role="dialog"
      aria-live="assertive"
      aria-label="Revealing the impostor"
    >
      <div className="absolute inset-0 crt-grid pointer-events-none opacity-60" />
      {landed && t < T.spinEnd + 800 && (
        <div key="flash" className={`absolute inset-0 pointer-events-none ${caught ? 'anim-flash-green' : 'anim-flash-red'}`} />
      )}

      <div className="relative w-full max-w-sm">
        {/* 1 — countdown */}
        {digit !== null && (
          <>
            <p className="anim-rise" style={{ color: S.lemon, fontFamily: S.anton, fontSize: '28px', letterSpacing: '0.05em' }}>
              {result.everyoneVoted === false ? 'VOTING CLOSED!' : 'EVERYONE HAS VOTED!'}
            </p>
            <p className="mt-1" style={{ color: S.dim, fontFamily: S.mono, fontSize: '13px', letterSpacing: '0.1em' }}>
              REVEALING THE IMPOSTOR IN
            </p>
            <div className="h-44 flex items-center justify-center">
              <span
                key={digit}
                className="anim-count-pop text-lemon-glow"
                style={{ fontFamily: S.anton, fontSize: '140px', lineHeight: 1 }}
              >
                {digit}
              </span>
            </div>
            <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '12px' }}>
              {'•'.repeat(3 - digit + 1)}{'◦'.repeat(digit - 1)}
            </p>
          </>
        )}

        {/* 2 — who the group voted out */}
        {t >= T.countdownEnd && t < T.truthStart && (
          <>
            <p className="anim-rise" style={{ color: S.dim, fontFamily: S.mono, fontSize: '13px', letterSpacing: '0.12em' }}>
              {accused ? 'THE GROUP VOTED OUT…' : 'THE VOTES ARE IN…'}
            </p>
            <div className="h-40 flex flex-col items-center justify-center">
              {t >= T.accusedName && (
                accused ? (
                  <>
                    <span
                      className="anim-stamp inline-block px-5 py-2 rounded-xl"
                      style={{ fontFamily: S.anton, fontSize: '48px', color: S.ink, border: `3px solid ${S.lemon}`, letterSpacing: '0.03em', maxWidth: '100%', overflowWrap: 'anywhere' }}
                    >
                      {playerName(room, accused).toUpperCase()}
                    </span>
                    <span className="mt-4 anim-rise" style={{ color: S.lemon, fontFamily: S.mono, fontSize: '13px' }}>
                      {accusedVotes} VOTE{accusedVotes === 1 ? '' : 'S'}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="anim-stamp inline-block px-5 py-2 rounded-xl" style={{ fontFamily: S.anton, fontSize: '48px', color: S.lemon, border: `3px solid ${S.lemon}` }}>
                      IT'S A TIE!
                    </span>
                    <span className="mt-4 anim-rise" style={{ color: S.dim, fontFamily: S.mono, fontSize: '13px' }}>NOBODY WAS VOTED OUT</span>
                  </>
                )
              )}
            </div>
          </>
        )}

        {/* 3 — the truth: slot machine lands on the impostor */}
        {t >= T.truthStart && (
          <>
            <p className="anim-rise" style={{ color: S.dim, fontFamily: S.mono, fontSize: '13px', letterSpacing: '0.12em' }}>
              {impostors.length > 1 ? 'THE REAL IMPOSTORS ARE…' : 'THE REAL IMPOSTOR IS…'}
            </p>
            <div
              className="relative mx-auto mt-4 h-24 rounded-2xl flex items-center justify-center overflow-hidden"
              style={{
                background: '#101016',
                border: `2px solid ${landed ? S.red : 'rgba(245,213,71,0.35)'}`,
                boxShadow: landed ? '0 0 40px rgba(239,68,68,0.45)' : '0 0 24px rgba(245,213,71,0.15)',
                transition: 'border-color 0.2s, box-shadow 0.3s',
              }}
            >
              <div className="absolute inset-x-0 top-0 h-6 pointer-events-none" style={{ background: 'linear-gradient(#101016, transparent)' }} />
              <div className="absolute inset-x-0 bottom-0 h-6 pointer-events-none" style={{ background: 'linear-gradient(transparent, #101016)' }} />
              <span
                key={landed ? 'landed' : slotName}
                className={landed ? 'anim-glitch' : undefined}
                style={{
                  fontFamily: S.anton,
                  fontSize: '42px',
                  letterSpacing: '0.03em',
                  color: landed ? S.red : t >= T.spinStart ? S.ink : S.fade,
                  overflowWrap: 'anywhere',
                  padding: '0 12px',
                }}
              >
                {t < T.spinStart ? '? ? ?' : landed ? impostors.map((u) => playerName(room, u)).join(' & ').toUpperCase() : slotName.toUpperCase()}
              </span>
            </div>

            <div className="h-28 flex flex-col items-center justify-center">
              {t >= T.verdict && (
                <>
                  <span
                    className="anim-stamp"
                    style={{ fontFamily: S.anton, fontSize: '44px', color: caught ? S.green : S.red, letterSpacing: '0.04em' }}
                  >
                    {caught ? 'CAUGHT! 🎯' : 'GOT AWAY! 😈'}
                  </span>
                  <span className="mt-1 anim-rise" style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>
                    {caught ? 'PLAYERS WIN' : impostors.length > 1 ? 'IMPOSTORS WIN' : 'IMPOSTOR WINS'}
                  </span>
                </>
              )}
            </div>
          </>
        )}
      </div>

      <p className="absolute bottom-6 inset-x-0" style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.12em' }}>
        TAP TO SKIP
      </p>
    </div>
  );
}
