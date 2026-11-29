import { useState } from 'react';
import { Send, SkipForward } from 'lucide-react';
import type { Room, PlayerSecret } from '../../online/types';
import { currentTurnUid, currentClueRound, playerName, turnDeadlineMs, clueSeconds, MAX_CLUE_LENGTH } from '../../online/types';
import { useCountdown } from '../../online/useCountdown';
import { TurnTimer } from './TurnTimer';
import { submitClue, skipTurn } from '../../online/roomRepo';
import { SecretCard } from './SecretCard';
import { ClueFeed } from './ClueFeed';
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
      <div className="flex-1 overflow-y-auto scroll-hidden px-4 py-4 space-y-4 max-w-md w-full mx-auto">
        {inGame && <SecretCard secret={secret} />}

        <div className="flex items-center">
          <p style={{ color: S.lemon, fontFamily: S.bebas, letterSpacing: '0.08em', fontSize: '16px' }}>CLUES</p>
          <p className="ml-auto" style={{ color: S.fade, fontFamily: S.mono, fontSize: '11px' }}>
            ROUND {currentClueRound(room)}/{room.settings.clueRounds}
          </p>
        </div>

        <ClueFeed room={room} myUid={myUid} msLeft={msLeft} />
      </div>

      <div className="px-4 py-3 safe-bottom" style={{ borderTop: `1px solid ${S.border}`, background: `${S.bg}ee`, backdropFilter: 'blur(8px)' }}>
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
                placeholder={msLeft === 0 ? 'Time up — sending…' : 'A word or sentence about the secret…'}
                disabled={msLeft === 0 && !text.trim()}
                className="flex-1 min-w-0 rounded-xl px-4 py-3 focus:outline-none"
                style={{ ...inputStyle, border: '1px solid rgba(245,213,71,0.40)' }}
              />
              <button
                onClick={send}
                disabled={!text.trim() || sending}
                className="w-12 rounded-xl flex items-center justify-center btn-press disabled:opacity-40"
                style={{ background: S.lemon, color: '#14141A' }}
                aria-label="Send clue"
              >
                <Send size={18} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <p className="flex-1" style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>
                {turnUid ? `WAITING FOR ${playerName(room, turnUid).toUpperCase()}…` : 'MOVING TO VOTING…'}
              </p>
              {isHost && turnUid && (
                <button
                  onClick={() => skipTurn(room.code, myUid, turnUid).catch((e) => setError((e as Error).message))}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl btn-press"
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
