import { useState } from 'react';
import { Trophy, Skull, RotateCcw } from 'lucide-react';
import type { Room } from '../../online/types';
import { playerName } from '../../online/types';
import { backToLobby } from '../../online/roomRepo';
import { ClueFeed } from './ClueFeed';
import { S, sectionTitle, primaryBtn } from '../../online/style';

interface Props {
  room: Room;
  myUid: string;
}

export function Results({ room, myUid }: Props) {
  const [error, setError] = useState<string | null>(null);
  const result = room.result;
  if (!result) return null;

  const isHost = room.hostUid === myUid;
  const civiliansWon = result.winner === 'civilians';
  const iWasImposter = result.imposterUids.includes(myUid);
  const iWon = room.order.includes(myUid) && (iWasImposter ? !civiliansWon : civiliansWon);
  const accent = civiliansWon ? S.green : S.red;

  const verdict = result.accusedUid
    ? `${playerName(room, result.accusedUid)} got the most votes — and was ${result.imposterUids.includes(result.accusedUid) ? '' : 'NOT '}the impostor.`
    : 'The vote was tied, so nobody was caught.';

  const ranked = room.order
    .map((uid) => ({ uid, votes: result.tally[uid] ?? 0 }))
    .sort((a, b) => b.votes - a.votes);

  return (
    <>
      <div className="flex-1 overflow-y-auto scroll-hidden px-4 py-4 space-y-4 max-w-md w-full mx-auto animate-fade-in">
        <div className="text-center pt-2 animate-bounce-in">
          <div
            className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-3"
            style={{ background: `${accent}1f`, border: `1.5px solid ${accent}4d` }}
          >
            {civiliansWon ? <Trophy size={38} style={{ color: accent }} /> : <Skull size={38} style={{ color: accent }} />}
          </div>
          <p style={{ color: accent, fontFamily: S.anton, fontSize: '30px', letterSpacing: '0.04em' }}>
            {civiliansWon ? 'PLAYERS WIN!' : result.imposterUids.length > 1 ? 'IMPOSTORS WIN!' : 'IMPOSTOR WINS!'}
          </p>
          {room.order.includes(myUid) && (
            <p style={{ color: S.ink, fontFamily: S.mono, fontSize: '12px', letterSpacing: '0.08em' }}>
              {iWon ? 'YOU WON 🎉' : 'YOU LOST'}
            </p>
          )}
          <p className="mt-2" style={{ color: S.dim, fontFamily: S.inter, fontSize: '14px' }}>{verdict}</p>
        </div>

        <section className="rounded-2xl p-4 space-y-3" style={{ background: S.card, border: `1px solid ${S.border}` }}>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl p-3 text-center" style={{ background: S.surface }}>
              <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '9px', letterSpacing: '0.10em' }}>SECRET WORD</p>
              <p style={{ color: S.ink, fontFamily: S.anton, fontSize: '22px' }}>{result.secretWord}</p>
            </div>
            <div className="rounded-xl p-3 text-center" style={{ background: S.surface }}>
              <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '9px', letterSpacing: '0.10em' }}>
                IMPOSTOR{result.imposterUids.length > 1 ? 'S' : ''}
              </p>
              <p style={{ color: S.red, fontFamily: S.inter, fontWeight: 700, fontSize: '15px' }}>
                {result.imposterUids.map((uid) => playerName(room, uid)).join(', ')}
              </p>
            </div>
          </div>

          <div>
            <h2 style={sectionTitle} className="mb-2">VOTES</h2>
            <div className="space-y-1.5">
              {ranked.map(({ uid, votes }) => {
                const voters = Object.entries(room.votes).filter(([, s]) => s === uid).map(([v]) => playerName(room, v));
                return (
                  <div key={uid} className="rounded-xl px-3 py-2" style={{ background: S.surface }}>
                    <div className="flex items-center">
                      <span style={{ color: result.imposterUids.includes(uid) ? S.red : S.ink, fontFamily: S.inter, fontWeight: 600 }}>
                        {playerName(room, uid)}
                      </span>
                      <span className="ml-auto" style={{ color: S.lemon, fontFamily: S.anton, fontSize: '18px' }}>{votes}</span>
                    </div>
                    {voters.length > 0 && (
                      <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px' }}>FROM {voters.join(', ').toUpperCase()}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <div>
          <p className="mb-2" style={{ color: S.lemon, fontFamily: S.bebas, letterSpacing: '0.08em', fontSize: '16px' }}>CLUES</p>
          <ClueFeed room={room} myUid={myUid} imposterUids={result.imposterUids} autoScroll={false} />
        </div>

        {error && <p className="text-center" style={{ color: S.red, fontFamily: S.mono, fontSize: '12px' }}>{error}</p>}
      </div>

      <div className="px-4 py-4 safe-bottom" style={{ borderTop: `1px solid ${S.border}`, background: `${S.bg}dd`, backdropFilter: 'blur(8px)' }}>
        {isHost ? (
          <button
            onClick={() => backToLobby(room.code).catch((e) => setError((e as Error).message))}
            className="w-full max-w-md mx-auto py-4 rounded-2xl btn-press flex items-center justify-center gap-2"
            style={primaryBtn(true)}
          >
            <RotateCcw size={18} /> PLAY AGAIN
          </button>
        ) : (
          <p className="text-center py-2" style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>
            WAITING FOR HOST TO START THE NEXT GAME…
          </p>
        )}
      </div>
    </>
  );
}
