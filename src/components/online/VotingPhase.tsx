import { useState } from 'react';
import { Check, Vote } from 'lucide-react';
import type { Room, PlayerSecret } from '../../online/types';
import { activeVoters, playerName } from '../../online/types';
import { castVote, revealResults } from '../../online/roomRepo';
import { RoleBanner } from './RoleBanner';
import { S, secondaryBtn } from '../../online/style';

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
    <>
      <div className="px-4 pt-3 max-w-md w-full mx-auto space-y-2.5">
        {canVote && <RoleBanner secret={secret} compact />}
        <div className="flex items-center gap-2">
          <Vote size={16} style={{ color: S.lemon }} />
          <h2 style={{ fontFamily: S.anton, color: S.ink, fontSize: '19px', letterSpacing: '0.04em' }}>WHO IS THE IMPOSTOR?</h2>
          <span className="ml-auto rounded-full px-2 py-0.5" style={{ background: 'rgba(245,213,71,0.10)', color: S.lemon, fontFamily: S.mono, fontSize: '11px' }}>
            {votedCount}/{voters.length}
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto online-scroll px-4 py-2.5 max-w-md w-full mx-auto">
        <div className="grid grid-cols-2 gap-2">
          {room.order.map((uid) => {
            const left = !room.players[uid];
            const isMe = uid === myUid;
            const selected = myVote === uid;
            const hasVoted = !!room.votes[uid];
            const clue = clueOf(uid);
            const disabled = !canVote || isMe || left || allVoted;
            return (
              <button
                key={uid}
                onClick={() => vote(uid)}
                disabled={disabled}
                className="relative text-left rounded-2xl p-3 online-btn disabled:cursor-default flex flex-col"
                style={{
                  background: selected ? 'rgba(245,213,71,0.12)' : S.card,
                  border: selected ? `2px solid ${S.lemon}` : `1px solid ${isMe ? 'rgba(245,213,71,0.20)' : S.border}`,
                  opacity: left ? 0.4 : 1,
                  minHeight: '92px',
                }}
              >
                <div className="flex items-center gap-1.5 w-full">
                  <span className="truncate" style={{ color: selected ? S.lemon : S.ink, fontFamily: S.inter, fontWeight: 700, fontSize: '14px' }}>
                    {playerName(room, uid)}
                  </span>
                  {isMe && <span style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px' }}>YOU</span>}
                  <span className="ml-auto flex-shrink-0">
                    {selected ? (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center" style={{ background: S.lemon }}>
                        <Check size={12} strokeWidth={3} style={{ color: '#14141A' }} />
                      </span>
                    ) : hasVoted ? (
                      <span style={{ color: S.green, fontFamily: S.mono, fontSize: '9px' }}>VOTED</span>
                    ) : null}
                  </span>
                </div>
                <p
                  className="mt-1 line-clamp-3"
                  style={{
                    color: clue?.skipped ? S.fade : S.dim,
                    fontFamily: S.inter,
                    fontSize: '13px',
                    lineHeight: 1.35,
                    fontStyle: clue?.skipped ? 'italic' : 'normal',
                    wordBreak: 'break-word',
                  }}
                >
                  {!clue ? '—' : clue.skipped ? (clue.timedOut ? '⏱ ran out of time' : 'skipped') : `“${clue.text}”`}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-4 pt-2.5 pb-4" style={{ borderTop: `1px solid ${S.border}`, background: S.bg }}>
        <div className="max-w-md mx-auto space-y-2">
          {error && <p style={{ color: S.red, fontFamily: S.mono, fontSize: '11px' }}>{error}</p>}
          <p className="text-center" style={{ color: allVoted ? S.lemon : S.dim, fontFamily: S.mono, fontSize: '12px' }}>
            {allVoted ? 'EVERYONE HAS VOTED — GET READY…'
              : !canVote ? 'YOU ARE WATCHING THIS ROUND'
              : myVote ? `YOU VOTED ${playerName(room, myVote).toUpperCase()} · TAP ANOTHER TO CHANGE`
              : 'TAP THE PLAYER YOU SUSPECT'}
          </p>
          {isHost && !allVoted && (
            <button
              onClick={() => revealResults(room.code).catch((e) => setError((e as Error).message))}
              className="w-full py-2.5 rounded-xl online-btn"
              style={secondaryBtn}
            >
              REVEAL NOW ({votedCount}/{voters.length} VOTED)
            </button>
          )}
        </div>
      </div>
    </>
  );
}
