import { useState } from 'react';
import { Check, Vote } from 'lucide-react';
import type { Room, PlayerSecret } from '../../online/types';
import { activeVoters, playerName } from '../../online/types';
import { castVote, revealResults } from '../../online/roomRepo';
import { RoleBanner } from './RoleBanner';
import { Avatar, Button } from '../ui/kit';
import { cx } from '../ui/cx';

interface Props {
  room: Room;
  myUid: string;
  secret: PlayerSecret | null;
}

export function VotingPhase({ room, myUid, secret }: Props) {
  const [error, setError] = useState<string | null>(null);
  const isHost = room.hostUid === myUid;
  const voters = activeVoters(room);
  const canVote = voters.includes(myUid);
  const myVote = room.votes[myUid];
  const votedCount = voters.filter((uid) => room.votes[uid]).length;
  const allVoted = voters.length > 0 && votedCount === voters.length;
  const clueOf = (uid: string) => room.clues.find((c) => c.uid === uid);

  const vote = (suspect: string) => {
    setError(null);
    castVote(room.code, myUid, suspect).catch((e) => setError((e as Error).message));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col px-4 sm:px-6">
      <div className="max-w-4xl w-full mx-auto space-y-3 pt-1">
        {canVote && <RoleBanner secret={secret} compact />}
        <div className="flex items-center gap-2">
          <Vote size={22} className="text-sun" />
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">Who is the impostor?</h2>
          <span className="ml-auto rounded-full bg-white/15 px-3 py-1 font-display font-bold text-white">
            {votedCount}/{voters.length}
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto im-scroll py-3">
        <div className="max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
          {room.order.map((uid) => {
            const left = !room.players[uid];
            const isMe = uid === myUid;
            const selected = myVote === uid;
            const hasVoted = !!room.votes[uid];
            const clue = clueOf(uid);
            const name = playerName(room, uid);
            return (
              <button
                key={uid}
                onClick={() => vote(uid)}
                disabled={!canVote || isMe || left || allVoted}
                aria-pressed={selected}
                className={cx(
                  'relative text-left rounded-3xl p-3.5 flex flex-col transition',
                  selected ? 'bg-white text-ink ring-4 ring-sun shadow-float' : 'bg-white/10 border border-white/15 text-white',
                  !selected && !isMe && !left && canVote && !allVoted && 'hover:bg-white/15 active:scale-[0.98]',
                  left && 'opacity-40',
                )}
                style={{ minHeight: 110 }}
              >
                <div className="flex items-center gap-2">
                  <Avatar name={name} size={34} />
                  <span className="font-display font-bold truncate">{name}</span>
                  {isMe && <span className={cx('text-[10px] font-extrabold', selected ? 'text-ink-faint' : 'text-white/50')}>YOU</span>}
                </div>
                <p
                  className={cx(
                    'mt-2 line-clamp-3 text-[14px] font-bold leading-snug break-words',
                    selected ? 'text-ink-soft' : 'text-white/80',
                    clue?.skipped && 'italic font-semibold opacity-70',
                  )}
                >
                  {!clue ? '—' : clue.skipped ? (clue.timedOut ? '⏱ Ran out of time' : 'Skipped') : `“${clue.text}”`}
                </p>
                {selected && (
                  <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-sun flex items-center justify-center shadow-float">
                    <Check size={16} strokeWidth={3} className="text-sun-text" />
                  </span>
                )}
                {hasVoted && (
                  <span className={cx('mt-auto pt-2 text-[11px] font-extrabold', selected ? 'text-ok' : 'text-[#86EFAC]')}>✓ Voted</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-4xl w-full mx-auto pt-2 im-safe-bottom space-y-2">
        {error && <p className="text-sm font-bold text-[#FF8FA3]" role="alert">{error}</p>}
        <p className={cx('text-center font-bold', allVoted ? 'text-sun' : 'text-white/80')}>
          {allVoted ? 'Everyone has voted — get ready…'
            : !canVote ? 'You are watching this round'
            : myVote ? `You voted ${playerName(room, myVote)} · tap another to change`
            : 'Tap the player you suspect'}
        </p>
        {isHost && !allVoted && (
          <Button variant="glass" block onClick={() => revealResults(room.code).catch((e) => setError((e as Error).message))}>
            Reveal now ({votedCount}/{voters.length} voted)
          </Button>
        )}
      </div>
    </div>
  );
}
