import { useState } from 'react';
import { Send, SkipForward, Tag } from 'lucide-react';
import type { Room, PlayerSecret } from '../../online/types';
import { currentTurnUid, playerName, turnDeadlineMs, clueSeconds, MAX_CLUE_LENGTH } from '../../online/types';
import { submitClue, skipTurn } from '../../online/roomRepo';
import { useCountdown } from '../../online/useCountdown';
import { RoleBanner } from './RoleBanner';
import { ClueFeed } from './ClueFeed';
import { TurnTimer } from './TurnTimer';
import { Avatar, Button } from '../ui/kit';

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

  const turnName = turnUid ? playerName(room, turnUid) : '';

  return (
    <div className="flex-1 min-h-0 flex flex-col px-4 sm:px-6">
      {/* Status row: who's up · timer · category */}
      <div className="max-w-5xl w-full mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1">
        <div className="justify-self-start min-w-0">
          {turnUid && (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 pl-1 pr-3 py-1 max-w-full">
              <Avatar name={turnName} size={26} />
              <span className="truncate text-sm font-bold text-white/90">{myTurn ? 'Your turn!' : `${turnName} is giving a hint…`}</span>
            </span>
          )}
        </div>
        <div className="justify-self-center">
          {msLeft !== null && turnUid && <TurnTimer msLeft={msLeft} totalSeconds={clueSeconds(room)} />}
        </div>
        <div className="justify-self-end min-w-0">
          {secret?.categoryName && (
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1.5 text-sm font-bold text-white/90">
              <Tag size={14} /> Category: {secret.categoryName}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 max-w-5xl w-full mx-auto grid md:grid-cols-[1fr_1.1fr] gap-4 md:gap-6 pt-2">
        {/* Left: role + turn order */}
        <div className="space-y-3 md:pt-4">
          {inGame && <RoleBanner secret={secret} />}
          <div className="flex items-center gap-1.5 overflow-x-auto im-scroll" aria-label="Turn order">
            {room.order.map((uid, i) => {
              const done = i < room.clues.length;
              const now = uid === turnUid;
              return (
                <span
                  key={uid}
                  className={
                    now ? 'flex-shrink-0 rounded-full px-3 py-1 text-xs font-extrabold bg-sun text-sun-text'
                      : done ? 'flex-shrink-0 rounded-full px-3 py-1 text-xs font-bold bg-white/15 text-white/80'
                        : 'flex-shrink-0 rounded-full px-3 py-1 text-xs font-bold border border-white/20 text-white/55'
                  }
                >
                  {done ? '✓ ' : ''}{uid === myUid ? 'You' : playerName(room, uid)}
                </span>
              );
            })}
          </div>
        </div>

        {/* Right: live clues + input */}
        <div className="min-h-0 flex flex-col md:im-card-night md:p-4">
          <p className="hidden md:block font-display font-semibold text-white/80 mb-2">Clues</p>
          <div className="flex-1 min-h-0 overflow-y-auto im-scroll py-1">
            <ClueFeed room={room} myUid={myUid} />
          </div>

          <div className="pt-3 im-safe-bottom md:pb-0">
            {error && <p className="mb-2 text-sm font-bold text-[#FF8FA3]" role="alert">{error}</p>}
            {myTurn ? (
              <div className="flex gap-2">
                <input
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && send()}
                  maxLength={MAX_CLUE_LENGTH}
                  enterKeyHint="send"
                  aria-label="Your clue"
                  placeholder={msLeft === 0 ? 'Time up — sending…' : 'Type your clue here…'}
                  disabled={msLeft === 0 && !text.trim()}
                  className="im-input flex-1 min-w-0 !rounded-full !border-white"
                />
                <Button variant="sun" onClick={send} disabled={!text.trim() || sending} className="!rounded-full px-5">
                  <Send size={18} /> Submit
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-h-[48px] rounded-full bg-white/10 border border-white/15 pl-4 pr-1.5">
                <p className="flex-1 text-sm font-bold text-white/80 truncate">
                  {turnUid ? `Waiting for ${turnName}…` : 'Moving to voting…'}
                </p>
                {isHost && turnUid && (
                  <Button variant="glass" size="sm" className="!rounded-full" onClick={() => skipTurn(room.code, myUid, turnUid).catch((e) => setError((e as Error).message))}>
                    <SkipForward size={15} /> Skip
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
