import { useEffect, useRef } from 'react';
import type { Room } from '../../online/types';
import { currentTurnUid, playerName } from '../../online/types';
import { S } from '../../online/style';

interface Props {
  room: Room;
  myUid: string;
  /** Highlight imposters (results screen). */
  imposterUids?: string[];
  autoScroll?: boolean;
  /** Time left on the current turn, when the timer is on. */
  msLeft?: number | null;
}

export function ClueFeed({ room, myUid, imposterUids, autoScroll = true, msLeft = null }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const turnUid = room.status === 'clues' ? currentTurnUid(room) : null;
  const perRound = room.order.length || 1;

  useEffect(() => {
    if (autoScroll) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [room.clues.length, autoScroll]);

  if (room.clues.length === 0 && !turnUid) return null;

  return (
    <div className="space-y-2">
      {room.clues.map((clue, i) => {
        const roundStart = i % perRound === 0;
        const isImposter = imposterUids?.includes(clue.uid);
        return (
          <div key={i}>
            {roundStart && room.settings.clueRounds > 1 && (
              <p className="pt-1 pb-1" style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.12em' }}>
                ROUND {Math.floor(i / perRound) + 1}
              </p>
            )}
            <div
              className="rounded-xl px-3 py-2 animate-fade-in"
              style={{
                background: S.surface,
                border: `1px solid ${isImposter ? 'rgba(239,68,68,0.35)' : S.border}`,
              }}
            >
              <p style={{ color: isImposter ? S.red : clue.uid === myUid ? S.lemon : S.dim, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.06em' }}>
                {playerName(room, clue.uid).toUpperCase()}{clue.uid === myUid ? ' (YOU)' : ''}{isImposter ? ' · IMPOSTOR' : ''}
              </p>
              {clue.skipped ? (
                <p style={{ color: S.fade, fontFamily: S.inter, fontSize: '14px', fontStyle: 'italic' }}>
                  {clue.timedOut ? '⏱ ran out of time' : 'skipped'}
                </p>
              ) : (
                <p style={{ color: S.ink, fontFamily: S.inter, fontSize: '15px', wordBreak: 'break-word' }}>{clue.text}</p>
              )}
            </div>
          </div>
        );
      })}

      {turnUid && (
        <>
          {room.clues.length % perRound === 0 && room.settings.clueRounds > 1 && (
            <p className="pt-1" style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.12em' }}>
              ROUND {Math.floor(room.clues.length / perRound) + 1}
            </p>
          )}
          <div
            className="rounded-xl px-3 py-2 animate-pulse-slow"
            style={{ border: '1px dashed rgba(245,213,71,0.35)' }}
          >
            <p className="flex" style={{ color: S.lemon, fontFamily: S.mono, fontSize: '11px', letterSpacing: '0.06em' }}>
              <span className="flex-1">
                {turnUid === myUid ? 'YOUR TURN — TYPE YOUR CLUE BELOW' : `${playerName(room, turnUid).toUpperCase()} IS TYPING…`}
              </span>
              {msLeft !== null && (
                <span style={{ color: msLeft <= 10000 ? S.red : S.lemon }}>{Math.ceil(msLeft / 1000)}s</span>
              )}
            </p>
          </div>
        </>
      )}
      <div ref={endRef} />
    </div>
  );
}
