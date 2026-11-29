import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Trophy, RotateCcw, Home, Crown, ChevronDown } from 'lucide-react';
import type { Room, RoomResult } from '../../online/types';
import { playerName, REVEAL_DURATION_MS } from '../../online/types';
import { backToLobby } from '../../online/roomRepo';
import { recordOnlineGame } from '../../lib/scoresRepo';
import { RevealSequence } from './RevealSequence';
import { Card, Button, Avatar, Confetti } from '../ui/kit';
import { Mascot } from '../ui/Mascot';
import { cx } from '../ui/cx';

interface Props {
  room: Room;
  user: User;
  onLeave: () => void;
}

/** ms since the host revealed, or null if the reveal is too old (or unknown) to animate. */
function revealElapsed(result: RoomResult): number | null {
  if (!result.revealedAt) return null;
  const elapsed = Date.now() - result.revealedAt.toMillis();
  return elapsed < REVEAL_DURATION_MS - 1000 ? Math.max(0, elapsed) : null;
}

export function Results({ room, user, onLeave }: Props) {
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
  const impostorNames = result.imposterUids.map((uid) => playerName(room, uid)).join(' & ');
  const wonThisRound = (uid: string) => civiliansWon !== result.imposterUids.includes(uid);

  const verdict = result.accusedUid
    ? `${playerName(room, result.accusedUid)} was voted out — ${result.imposterUids.includes(result.accusedUid) ? 'and was the impostor!' : 'but was innocent.'}`
    : 'The vote was tied — nobody was voted out.';

  // Room leaderboard (falls back to this round's points for rooms without scores yet).
  const scores = room.scores ?? {};
  const board = room.order
    .map((uid) => ({ uid, pts: scores[uid] ?? (wonThisRound(uid) ? 3 : 1) }))
    .sort((a, b) => b.pts - a.pts);

  const clueOf = (uid: string) => room.clues.find((c) => c.uid === uid);
  const votersOf = (uid: string) =>
    Object.entries(room.votes).filter(([, s]) => s === uid).map(([v]) => (v === myUid ? 'you' : playerName(room, v)));

  return (
    <div className="flex-1 min-h-0 flex flex-col relative">
      <Confetti pieces={civiliansWon ? 34 : 22} />
      <div className="flex-1 min-h-0 overflow-y-auto im-scroll px-4 sm:px-6 relative">
        <div className="max-w-5xl mx-auto grid md:grid-cols-[0.9fr_1.1fr] items-center gap-2 md:gap-8 py-2 md:py-6">
          {/* Visual */}
          <div className="flex justify-center relative">
            <div className="absolute w-44 h-44 md:w-80 md:h-80 rounded-full bg-sun/30 blur-3xl" />
            {civiliansWon ? (
              <div className="relative flex flex-col items-center anim-stamp">
                <Trophy className="w-24 h-24 md:w-44 md:h-44 text-sun-deep drop-shadow-[0_10px_20px_rgba(217,154,0,0.45)]" fill="#FFD84D" strokeWidth={1.4} />
              </div>
            ) : (
              <Mascot mood="happy" className="relative w-28 h-32 md:w-72 md:h-80 animate-float" />
            )}
          </div>

          {/* Content */}
          <div className="text-center md:text-left anim-rise">
            <h1 className="font-display font-bold text-5xl md:text-6xl text-brand-900">Game Over!</h1>
            <p className="mt-1 font-display font-semibold text-xl md:text-2xl text-ink">
              The Impostor{result.imposterUids.length > 1 ? 's were' : ' was'}: <span className="text-brand-600">{impostorNames}</span>
            </p>
            <p className="mt-1 font-semibold text-ink-soft">{verdict}</p>
            <div className="mt-3 flex flex-wrap justify-center md:justify-start items-center gap-2">
              <span className={civiliansWon ? 'im-chip !bg-ok-soft !text-ok' : 'im-chip !bg-danger-soft !text-danger'}>
                {civiliansWon ? 'Players win!' : result.imposterUids.length > 1 ? 'Impostors win!' : 'Impostor wins!'}
              </span>
              {played && (
                <span className={iWon ? 'im-chip !bg-sun !text-sun-text' : 'im-chip'}>{iWon ? 'You won 🎉' : 'You lost'}</span>
              )}
              {played && (
                <span className="text-xs font-bold text-ink-faint">
                  {user.isAnonymous ? 'Sign in with Google to save your stats'
                    : statsSaved === 'saved' ? `+${iWon ? 3 : 1} added to your stats`
                    : statsSaved === 'failed' ? "Couldn't save to your stats"
                    : 'Saving to your stats…'}
                </span>
              )}
            </div>

            {/* Leaderboard */}
            <Card className="mt-4 p-2 text-left">
              <ol>
                {board.map(({ uid, pts }, i) => (
                  <li key={uid} className={cx('flex items-center gap-3 px-3 py-2 rounded-2xl', uid === myUid && 'bg-brand-50')}>
                    <span className="w-5 text-center font-display font-bold text-ink-soft">{i + 1}</span>
                    {i === 0 ? <Crown size={20} className="text-sun-deep" fill="currentColor" /> : <span className="w-5" />}
                    <Avatar name={playerName(room, uid)} size={32} />
                    <span className="font-bold text-ink truncate">
                      {playerName(room, uid)}
                      {result.imposterUids.includes(uid) && <span className="ml-1.5 text-[10px] font-extrabold text-danger align-middle">IMPOSTOR</span>}
                    </span>
                    <span className={cx('ml-auto text-xs font-extrabold', wonThisRound(uid) ? 'text-ok' : 'text-ink-faint')}>
                      +{wonThisRound(uid) ? 3 : 1}
                    </span>
                    <span className="w-16 text-right font-display font-bold text-ink">{pts} {pts === 1 ? 'pt' : 'pts'}</span>
                  </li>
                ))}
              </ol>
            </Card>

            {/* Round details */}
            <details className="mt-3 im-card p-3 text-left group">
              <summary className="cursor-pointer list-none flex items-center font-display font-semibold text-ink">
                Round details · word was <span className="ml-1 text-brand-600">{result.secretWord}</span>
                <ChevronDown size={18} className="ml-auto text-ink-faint transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-3 grid sm:grid-cols-2 gap-2">
                {[...room.order].sort((a, b) => (result.tally[b] ?? 0) - (result.tally[a] ?? 0)).map((uid) => {
                  const clue = clueOf(uid);
                  const votes = result.tally[uid] ?? 0;
                  const by = votersOf(uid);
                  return (
                    <div key={uid} className={cx('im-tile p-2.5', result.imposterUids.includes(uid) && '!border-danger/40')}>
                      <div className="flex items-center gap-2">
                        <span className={cx('font-bold truncate', result.imposterUids.includes(uid) ? 'text-danger' : 'text-ink')}>{playerName(room, uid)}</span>
                        <span className="ml-auto font-display font-bold text-brand-700">{votes} vote{votes === 1 ? '' : 's'}</span>
                      </div>
                      <p className={cx('text-sm font-semibold text-ink-soft break-words', clue?.skipped && 'italic')}>
                        {!clue ? '—' : clue.skipped ? (clue.timedOut ? '⏱ Ran out of time' : 'Skipped') : `“${clue.text}”`}
                      </p>
                      {by.length > 0 && <p className="text-[11px] font-bold text-ink-faint truncate">← {by.join(', ')}</p>}
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-xs font-bold text-ink-faint">Category: {result.categoryName}</p>
            </details>

            {error && <p className="mt-3 font-bold text-danger" role="alert">{error}</p>}
          </div>
        </div>
      </div>

      <div className="px-4 sm:px-6 pt-2 im-safe-bottom relative">
        <div className="max-w-5xl mx-auto md:grid md:grid-cols-[0.9fr_1.1fr] md:gap-8">
          <div className="hidden md:block" />
          <div className="grid grid-cols-2 gap-3">
            {isHost ? (
              <Button variant="violet" size="lg" onClick={() => backToLobby(room.code).catch((e) => setError((e as Error).message))}>
                <RotateCcw size={19} /> Play Again
              </Button>
            ) : (
              <div className="flex items-center justify-center gap-2 rounded-2xl bg-white/70 border border-white px-3 text-sm font-bold text-ink-soft text-center">
                <span className="w-2 h-2 rounded-full bg-brand-500 animate-pulse flex-shrink-0" /> Waiting for host…
              </div>
            )}
            <Button variant="white" size="lg" onClick={onLeave}>
              <Home size={19} /> Back Home
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
