import { useState } from 'react';
import { Check, Vote } from 'lucide-react';
import type { Room, PlayerSecret } from '../../online/types';
import { activeVoters, playerName } from '../../online/types';
import { castVote, revealResults } from '../../online/roomRepo';
import { SecretCard } from './SecretCard';
import { ClueFeed } from './ClueFeed';
import { S, sectionTitle, secondaryBtn } from '../../online/style';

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

  const vote = (suspect: string) => {
    setError(null);
    castVote(room.code, myUid, suspect).catch((e) => setError((e as Error).message));
  };

  return (
    <div className="flex-1 overflow-y-auto scroll-hidden px-4 py-4 space-y-4 max-w-md w-full mx-auto">
      {canVote && <SecretCard secret={secret} />}

      <section className="rounded-2xl p-4" style={{ background: S.card, border: '1px solid rgba(245,213,71,0.25)' }}>
        <div className="flex items-center gap-2 mb-1">
          <Vote size={16} style={{ color: S.lemon }} />
          <h2 style={sectionTitle}>WHO IS THE IMPOSTOR?</h2>
          <span className="ml-auto" style={{ color: S.fade, fontFamily: S.mono, fontSize: '11px' }}>
            {votedCount}/{voters.length} VOTED
          </span>
        </div>
        <p className="mb-3" style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px' }}>
          {canVote ? 'YOU CAN CHANGE YOUR VOTE UNTIL EVERYONE HAS VOTED' : 'YOU ARE WATCHING THIS ROUND'}
        </p>

        <div className="space-y-2">
          {room.order.map((uid) => {
            const left = !room.players[uid];
            const isMe = uid === myUid;
            const selected = myVote === uid;
            const hasVoted = !!room.votes[uid];
            return (
              <button
                key={uid}
                onClick={() => vote(uid)}
                disabled={!canVote || isMe || left}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl btn-press disabled:cursor-default"
                style={{
                  background: selected ? 'rgba(245,213,71,0.10)' : S.surface,
                  border: selected ? '1px solid rgba(245,213,71,0.50)' : `1px solid ${S.border}`,
                  opacity: left ? 0.4 : 1,
                }}
              >
                <span className="flex-1 text-left truncate" style={{ color: S.ink, fontFamily: S.inter, fontWeight: 600 }}>
                  {playerName(room, uid)}
                  {isMe && <span style={{ color: S.fade, fontWeight: 400 }}> (you)</span>}
                </span>
                {hasVoted && (
                  <span style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px' }}>VOTED</span>
                )}
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{
                    background: selected ? S.lemon : 'transparent',
                    border: selected ? `2px solid ${S.lemon}` : isMe || left ? '2px solid transparent' : '2px solid rgba(245,213,71,0.25)',
                  }}
                >
                  {selected && <Check size={11} strokeWidth={3} style={{ color: '#14141A' }} />}
                </span>
              </button>
            );
          })}
        </div>

        {error && <p className="mt-2" style={{ color: S.red, fontFamily: S.mono, fontSize: '11px' }}>{error}</p>}

        {isHost && votedCount < voters.length && (
          <button
            onClick={() => revealResults(room.code).catch((e) => setError((e as Error).message))}
            className="w-full mt-3 py-3 rounded-xl btn-press"
            style={secondaryBtn}
          >
            REVEAL NOW ({votedCount}/{voters.length} VOTED)
          </button>
        )}
      </section>

      <div>
        <p className="mb-2" style={{ color: S.lemon, fontFamily: S.bebas, letterSpacing: '0.08em', fontSize: '16px' }}>ALL CLUES</p>
        <ClueFeed room={room} myUid={myUid} autoScroll={false} />
      </div>
    </div>
  );
}
