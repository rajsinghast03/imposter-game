import { useEffect, useRef } from 'react';
import type { Room } from '../../online/types';
import { currentTurnUid, playerName } from '../../online/types';
import { Avatar } from '../ui/kit';

interface Props {
  room: Room;
  myUid: string;
  autoScroll?: boolean;
}

/** Clues as chat bubbles, plus a "typing…" bubble for whoever's turn it is. */
export function ClueFeed({ room, myUid, autoScroll = true }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const turnUid = room.status === 'clues' ? currentTurnUid(room) : null;

  useEffect(() => {
    if (autoScroll) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [room.clues.length, autoScroll]);

  if (room.clues.length === 0 && !turnUid) return null;

  return (
    <ol className="space-y-2.5">
      {room.clues.map((clue, i) => {
        const mine = clue.uid === myUid;
        const name = playerName(room, clue.uid);
        return (
          <li key={i} className={mine ? 'flex flex-row-reverse items-end gap-2 anim-rise' : 'flex items-end gap-2 anim-rise'}>
            <Avatar name={name} size={30} />
            <div
              className={
                mine
                  ? 'max-w-[78%] rounded-2xl rounded-br-md px-3.5 py-2 bg-sun text-sun-text'
                  : 'max-w-[78%] rounded-2xl rounded-bl-md px-3.5 py-2 bg-white/10 text-white border border-white/10'
              }
            >
              <p className={mine ? 'text-[11px] font-extrabold opacity-70' : 'text-[11px] font-extrabold text-white/60'}>
                {mine ? 'You' : name}
              </p>
              {clue.skipped ? (
                <p className="italic font-semibold opacity-70">{clue.timedOut ? '⏱ Ran out of time' : 'Skipped'}</p>
              ) : (
                <p className="font-bold text-[15px] break-words">{clue.text}</p>
              )}
            </div>
          </li>
        );
      })}

      {turnUid && (
        <li className={turnUid === myUid ? 'flex flex-row-reverse items-end gap-2' : 'flex items-end gap-2'}>
          <Avatar name={playerName(room, turnUid)} size={30} />
          <div className="rounded-2xl px-3.5 py-2.5 border border-dashed border-white/30 text-white/80 font-bold text-sm flex items-center gap-2">
            {turnUid === myUid ? 'Your turn — type below' : `${playerName(room, turnUid)} is typing`}
            <span className="flex gap-0.5" aria-hidden="true">
              {[0, 1, 2].map((d) => (
                <span key={d} className="w-1.5 h-1.5 rounded-full bg-white/70 animate-bounce" style={{ animationDelay: `${d * 0.15}s` }} />
              ))}
            </span>
          </div>
        </li>
      )}
      <div ref={endRef} />
    </ol>
  );
}
