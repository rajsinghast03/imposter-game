import { useState } from 'react';
import { Send, SkipForward } from 'lucide-react';
import type { Room, PlayerSecret } from '../../online/types';
import { currentTurnUid, playerName, turnDeadlineMs, clueSeconds, MAX_CLUE_LENGTH } from '../../online/types';
import { submitClue, skipTurn } from '../../online/roomRepo';
import { useCountdown } from '../../online/useCountdown';
import { RoleBanner } from './RoleBanner';
import { ClueFeed } from './ClueFeed';
import { TurnTimer } from './TurnTimer';
import { S, inputStyle } from '../../online/style';

interface Props {
  room: Room;
  myUid: string;
  secret: PlayerSecret | null;
}

export function CluePhase({ room, myUid, secret }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const turnUid = currentTurnUid(room);
  const myTurn = turnUid === myUid;
  const isHost = room.hostUid === myUid;
  const inGame = room.order.includes(myUid);

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await submitClue(room.code, myUid, text);
      setText('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  // Time's up on my turn: send whatever I've typed. With nothing typed, the
  // host's client skips me once the grace period passes.
  const msLeft = useCountdown(turnDeadlineMs(room), () => {
    if (myTurn) send();
  });

  return (
    <>
      <div className="px-4 pt-3 max-w-md w-full mx-auto space-y-2.5">
        {inGame && <RoleBanner secret={secret} />}

        {/* Turn order: who's done, who's up, who's next */}
        <div className="flex items-center gap-1.5 overflow-x-auto online-scroll pb-0.5">
          {room.order.map((uid, i) => {
            const done = i < room.clues.length;
            const now = uid === turnUid;
            return (
              <span
                key={uid}
                className="flex-shrink-0 rounded-full px-2.5 py-1"
                style={{
                  fontFamily: S.mono,
                  fontSize: '11px',
                  background: now ? S.lemon : done ? 'rgba(245,213,71,0.08)' : S.surface,
                  color: now ? '#14141A' : done ? S.dim : S.fade,
                  border: `1px solid ${now ? S.lemon : S.border}`,
                  fontWeight: now ? 700 : 400,
                }}
              >
                {done ? '✓ ' : ''}{uid === myUid ? 'YOU' : playerName(room, uid).toUpperCase()}
              </span>
            );
          })}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto online-scroll px-4 py-2.5 max-w-md w-full mx-auto">
        <ClueFeed room={room} myUid={myUid} msLeft={msLeft} />
      </div>

      <div className="px-4 pt-2.5 pb-4" style={{ borderTop: `1px solid ${S.border}`, background: S.bg }}>
        <div className="max-w-md mx-auto space-y-2">
          {msLeft !== null && turnUid && <TurnTimer msLeft={msLeft} totalSeconds={clueSeconds(room)} />}
          {error && <p style={{ color: S.red, fontFamily: S.mono, fontSize: '11px' }}>{error}</p>}
          {myTurn ? (
            <div className="flex gap-2">
              <input
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                maxLength={MAX_CLUE_LENGTH}
                enterKeyHint="send"
                placeholder={msLeft === 0 ? 'Time up — sending…' : 'A word or sentence about the secret…'}
                disabled={msLeft === 0 && !text.trim()}
                className="flex-1 min-w-0 rounded-xl px-4 py-3 focus:outline-none"
                // 16px stops iOS Safari from zooming the page when the input is focused.
                style={{ ...inputStyle, fontSize: '16px', border: '1px solid rgba(245,213,71,0.40)' }}
              />
              <button
                onClick={send}
                disabled={!text.trim() || sending}
                className="w-12 rounded-xl flex items-center justify-center online-btn disabled:opacity-40"
                style={{ background: S.lemon, color: '#14141A' }}
                aria-label="Send clue"
              >
                <Send size={18} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-h-[44px]">
              <p className="flex-1" style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>
                {turnUid ? `WAITING FOR ${playerName(room, turnUid).toUpperCase()}…` : 'MOVING TO VOTING…'}
              </p>
              {isHost && turnUid && (
                <button
                  onClick={() => skipTurn(room.code, myUid, turnUid).catch((e) => setError((e as Error).message))}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl online-btn"
                  style={{ background: S.surface, border: `1px solid ${S.border}`, color: S.fade, fontFamily: S.mono, fontSize: '11px' }}
                >
                  <SkipForward size={13} /> SKIP
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
