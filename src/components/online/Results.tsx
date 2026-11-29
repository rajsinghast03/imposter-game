import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Trophy, Skull, RotateCcw } from 'lucide-react';
import type { Room, RoomResult } from '../../online/types';
import { playerName, REVEAL_DURATION_MS } from '../../online/types';
import { backToLobby } from '../../online/roomRepo';
import { recordOnlineGame } from '../../lib/scoresRepo';
import { RevealSequence } from './RevealSequence';
import { S, primaryBtn } from '../../online/style';

interface Props {
  room: Room;
  user: User;
}

/** ms since the host revealed, or null if the reveal is too old (or unknown) to animate. */
function revealElapsed(result: RoomResult): number | null {
  if (!result.revealedAt) return null;
  const elapsed = Date.now() - result.revealedAt.toMillis();
  return elapsed < REVEAL_DURATION_MS - 1000 ? Math.max(0, elapsed) : null;
}

export function Results({ room, user }: Props) {
  const myUid = user.uid;
  const [error, setError] = useState<string | null>(null);
  const [statsSaved, setStatsSaved] = useState<'saved' | 'failed' | null>(null);
  // Decided once on mount: play the reveal only if it just happened, so a
  // player who refreshes later goes straight to the summary.
  const [revealFrom, setRevealFrom] = useState(() => (room.result ? revealElapsed(room.result) : null));
  const finishReveal = useCallback(() => setRevealFrom(null), []);

  // Count this game in the player's career stats (Google accounts only, like
  // local games). Safe to run on every mount: recording is idempotent per game.
  const { code, gameNo, result: roomResult } = room;
  const playedThisGame = room.order.includes(myUid);
  const playerCount = room.order.length;
  useEffect(() => {
    if (!roomResult || user.isAnonymous || !playedThisGame) return;
    recordOnlineGame({
      uid: myUid,
      displayName: user.displayName ?? 'Unknown',
      roomCode: code,
      gameNo,
      role: roomResult.imposterUids.includes(myUid) ? 'imposter' : 'civilian',
      result: roomResult.winner,
      categoryName: roomResult.categoryName,
      playerCount,
    })
      .then(() => setStatsSaved('saved'))
      .catch((e) => {
        console.error('Could not save stats', e);
        setStatsSaved('failed');
      });
  }, [code, gameNo, roomResult, playedThisGame, playerCount, myUid, user.isAnonymous, user.displayName]);

  const result = room.result;
  if (!result) return null;

  if (revealFrom !== null) {
    return <RevealSequence room={room} result={result} startAt={revealFrom} onDone={finishReveal} />;
  }

  const isHost = room.hostUid === myUid;
  const civiliansWon = result.winner === 'civilians';
  const played = room.order.includes(myUid);
  const iWasImposter = result.imposterUids.includes(myUid);
  const iWon = played && (iWasImposter ? !civiliansWon : civiliansWon);
  const accent = civiliansWon ? S.green : S.red;
  const impostorNames = result.imposterUids.map((uid) => playerName(room, uid)).join(' & ');

  const verdict = result.accusedUid
    ? `${playerName(room, result.accusedUid)} was voted out — ${result.imposterUids.includes(result.accusedUid) ? 'and was the impostor!' : 'but was innocent.'}`
    : 'The vote was tied — nobody was voted out.';

  const tiles = [...room.order].sort((a, b) => (result.tally[b] ?? 0) - (result.tally[a] ?? 0));
  const clueOf = (uid: string) => room.clues.find((c) => c.uid === uid);
  const votersOf = (uid: string) =>
    Object.entries(room.votes).filter(([, s]) => s === uid).map(([v]) => (v === myUid ? 'you' : playerName(room, v)));

  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto online-scroll px-4 py-3 space-y-2.5 max-w-md w-full mx-auto anim-rise">
        {/* Verdict */}
        <section
          className="rounded-2xl px-4 py-3 flex items-center gap-3"
          style={{ background: `${accent}14`, border: `1.5px solid ${accent}55` }}
        >
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: `${accent}1f` }}>
            {civiliansWon ? <Trophy size={26} style={{ color: accent }} /> : <Skull size={26} style={{ color: accent }} />}
          </div>
          <div className="min-w-0">
            <p style={{ color: accent, fontFamily: S.anton, fontSize: '24px', letterSpacing: '0.04em', lineHeight: 1.1 }}>
              {civiliansWon ? 'PLAYERS WIN!' : result.imposterUids.length > 1 ? 'IMPOSTORS WIN!' : 'IMPOSTOR WINS!'}
              {played && (
                <span className="ml-2 align-middle rounded-full px-2 py-0.5" style={{ fontFamily: S.mono, fontSize: '10px', background: iWon ? S.lemon : S.surface, color: iWon ? '#14141A' : S.dim }}>
                  {iWon ? 'YOU WON' : 'YOU LOST'}
                </span>
              )}
            </p>
            <p style={{ color: S.dim, fontFamily: S.inter, fontSize: '13px', lineHeight: 1.35 }}>{verdict}</p>
          </div>
        </section>

        {/* Word + impostor */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl px-3 py-2.5 text-center" style={{ background: S.card, border: `1px solid ${S.border}` }}>
            <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '9px', letterSpacing: '0.12em' }}>SECRET WORD</p>
            <p className="truncate" style={{ color: S.lemon, fontFamily: S.anton, fontSize: '21px' }}>{result.secretWord}</p>
            <p className="truncate" style={{ color: S.fade, fontFamily: S.mono, fontSize: '9px' }}>{result.categoryName.toUpperCase()}</p>
          </div>
          <div className="rounded-2xl px-3 py-2.5 text-center" style={{ background: S.card, border: '1px solid rgba(239,68,68,0.30)' }}>
            <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '9px', letterSpacing: '0.12em' }}>
              IMPOSTOR{result.imposterUids.length > 1 ? 'S' : ''}
            </p>
            <p className="truncate" style={{ color: S.red, fontFamily: S.anton, fontSize: '21px' }}>{impostorNames}</p>
            <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '9px' }}>{civiliansWon ? 'CAUGHT' : 'GOT AWAY'}</p>
          </div>
        </div>

        {/* Everyone: clue + votes received */}
        <div className="grid grid-cols-2 gap-2">
          {tiles.map((uid) => {
            const isImp = result.imposterUids.includes(uid);
            const votes = result.tally[uid] ?? 0;
            const clue = clueOf(uid);
            const by = votersOf(uid);
            return (
              <div
                key={uid}
                className="rounded-2xl p-2.5 flex flex-col"
                style={{ background: S.card, border: `1px solid ${isImp ? 'rgba(239,68,68,0.45)' : S.border}` }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="truncate" style={{ color: isImp ? S.red : S.ink, fontFamily: S.inter, fontWeight: 700, fontSize: '14px' }}>
                    {playerName(room, uid)}
                  </span>
                  {uid === myUid && <span style={{ color: S.fade, fontFamily: S.mono, fontSize: '9px' }}>YOU</span>}
                  <span className="ml-auto flex-shrink-0" style={{ color: votes ? S.lemon : S.fade, fontFamily: S.anton, fontSize: '17px' }}>
                    {votes}<span style={{ fontFamily: S.mono, fontSize: '9px', marginLeft: '2px' }}>VOTE{votes === 1 ? '' : 'S'}</span>
                  </span>
                </div>
                {isImp && <span style={{ color: S.red, fontFamily: S.mono, fontSize: '9px', letterSpacing: '0.1em' }}>IMPOSTOR</span>}
                <p className="mt-0.5 line-clamp-2" style={{ color: clue?.skipped ? S.fade : S.dim, fontFamily: S.inter, fontSize: '12px', fontStyle: clue?.skipped ? 'italic' : 'normal', wordBreak: 'break-word' }}>
                  {!clue ? '—' : clue.skipped ? (clue.timedOut ? '⏱ ran out of time' : 'skipped') : `“${clue.text}”`}
                </p>
                {by.length > 0 && (
                  <p className="mt-auto pt-1 truncate" style={{ color: S.fade, fontFamily: S.mono, fontSize: '9px' }}>
                    ← {by.join(', ').toUpperCase()}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {played && (
          <p className="text-center" style={{ color: statsSaved === 'failed' ? S.red : S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.06em' }}>
            {user.isAnonymous ? 'SIGN IN WITH GOOGLE TO SAVE YOUR STATS'
              : statsSaved === 'saved' ? `+${iWon ? 3 : 1} POINTS ADDED TO YOUR STATS`
              : statsSaved === 'failed' ? "COULDN'T SAVE THIS GAME TO YOUR STATS"
              : 'SAVING TO YOUR STATS…'}
          </p>
        )}
        {error && <p className="text-center" style={{ color: S.red, fontFamily: S.mono, fontSize: '12px' }}>{error}</p>}
      </div>

      <div className="px-4 pt-2.5 pb-4" style={{ borderTop: `1px solid ${S.border}`, background: S.bg }}>
        <div className="max-w-md mx-auto">
          {isHost ? (
            <button
              onClick={() => backToLobby(room.code).catch((e) => setError((e as Error).message))}
              className="w-full py-3.5 rounded-2xl online-btn flex items-center justify-center gap-2"
              style={primaryBtn(true)}
            >
              <RotateCcw size={18} /> PLAY AGAIN
            </button>
          ) : (
            <p className="text-center py-2 flex items-center justify-center gap-2" style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: S.lemon }} />
              WAITING FOR HOST TO START THE NEXT GAME…
            </p>
          )}
        </div>
      </div>
    </>
  );
}
