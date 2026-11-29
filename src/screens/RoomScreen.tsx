import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { User } from 'firebase/auth';
import { LogIn } from 'lucide-react';
import { useRoom, loadOnlineName, saveOnlineName } from '../online/useRoom';
import { joinRoom, leaveRoom, normalizeCode, revealResults, skipTurn } from '../online/roomRepo';
import { activeVoters, currentTurnUid, turnDeadlineMs, TIMEOUT_GRACE_MS, MAX_NAME_LENGTH } from '../online/types';
import { useCountdown } from '../online/useCountdown';
import type { Room } from '../online/types';
import { Lobby } from '../components/online/Lobby';
import { CluePhase } from '../components/online/CluePhase';
import { VotingPhase } from '../components/online/VotingPhase';
import { Results } from '../components/online/Results';
import { useCategories } from '../hooks/useCategories';
import { Page, TopBar, Logo, Card, Button } from '../components/ui/kit';
import { Mascot } from '../components/ui/Mascot';

interface Props {
  user: User;
}

const PHASE_LABEL: Record<Room['status'], string> = {
  lobby: 'Lobby',
  clues: 'Clues',
  voting: 'Voting',
  results: 'Results',
};

/**
 * The host's client drives the transitions that need the hidden answer
 * (revealing results) or that nobody else can unblock (skipping a player who left).
 */
function useHostAutomation(room: Room | null | undefined, uid: string) {
  const isHost = !!room && room.hostUid === uid;

  const turnUid = room && room.status === 'clues' ? currentTurnUid(room) : null;
  const turnPlayerLeft = !!room && !!turnUid && !room.players[turnUid];

  const voters = room ? activeVoters(room) : [];
  const allVoted = !!room && room.status === 'voting' && voters.length > 0 && voters.every((v) => room.votes[v]);

  useEffect(() => {
    if (isHost && room && turnUid && turnPlayerLeft) {
      skipTurn(room.code, uid, turnUid).catch(() => {});
    }
  }, [isHost, room, turnUid, turnPlayerLeft, uid]);

  // Enforce the turn timer. The grace period lets the player's own client
  // auto-send a typed draft first; if it did, this skip is rejected as stale.
  useCountdown(
    isHost && room ? turnDeadlineMs(room) : null,
    () => {
      if (room && turnUid) skipTurn(room.code, uid, turnUid, 'timeout').catch(() => {});
    },
    TIMEOUT_GRACE_MS,
  );

  useEffect(() => {
    if (isHost && room && allVoted) {
      // Small pause so the last voter sees their vote land before the reveal.
      const t = setTimeout(() => revealResults(room.code).catch(() => {}), 800);
      return () => clearTimeout(t);
    }
  }, [isHost, room, allVoted]);
}

export function RoomScreen({ user }: Props) {
  const navigate = useNavigate();
  const params = useParams();
  const code = normalizeCode(params.code ?? '');
  const { room, secret, error } = useRoom(code, user.uid);
  useHostAutomation(room, user.uid);

  const [name, setName] = useState(() => loadOnlineName(user));
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const isMember = !!room?.players[user.uid];
  const isHost = room?.hostUid === user.uid;
  // Loaded once for the whole room (not per lobby visit), so the host can
  // restart instantly. Only the host deals, so only the host fetches.
  const categories = useCategories(isHost ? user : undefined);

  const handleJoin = async () => {
    if (!name.trim()) return;
    setJoining(true);
    setJoinError(null);
    try {
      saveOnlineName(name);
      await joinRoom(code, user.uid, name);
    } catch (e) {
      setJoinError((e as Error).message);
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async (to = '/online') => {
    if (isMember && room) {
      const msg = isHost
        ? 'You are the host. If you leave, the game cannot continue. Leave anyway?'
        : 'Leave this room?';
      if (room.status !== 'lobby' || isHost) {
        if (!window.confirm(msg)) return;
      }
      await leaveRoom(code, user.uid).catch(() => {});
    }
    navigate(to);
  };

  // In-game phases use the immersive "night" look; menus stay light.
  const tone: 'light' | 'night' = room && (room.status === 'clues' || room.status === 'voting') ? 'night' : 'light';

  const header = (
    <TopBar
      tone={tone}
      onBack={() => handleLeave()}
      backLabel="Leave"
      title={
        <span className="inline-flex items-center gap-2">
          <Logo size="sm" tone={tone} />
          {room && room.status !== 'lobby' && (
            <span className={tone === 'night' ? 'im-chip !bg-white/15 !text-white' : 'im-chip'}>{PHASE_LABEL[room.status]}</span>
          )}
        </span>
      }
      right={
        <span className={tone === 'night' ? 'font-display font-semibold text-white/70 text-sm' : 'font-display font-semibold text-ink-soft text-sm'}>
          {code}
        </span>
      }
    />
  );

  const centered = (content: React.ReactNode) => (
    <Page>
      {header}
      <main className="flex-1 flex items-center justify-center px-5 pb-10">
        <Card className="w-full max-w-sm p-6 flex flex-col items-center text-center gap-3">{content}</Card>
      </main>
    </Page>
  );

  if (error) {
    return centered(
      <>
        <Mascot mood="shocked" bust className="w-20 h-20" />
        <p className="font-bold text-danger" role="alert">{error}</p>
      </>,
    );
  }

  if (room === undefined) {
    return (
      <Page className="items-center justify-center">
        <Mascot bust className="w-20 h-20 animate-pulse" />
      </Page>
    );
  }

  if (room === null) {
    return centered(
      <>
        <Mascot mood="shocked" bust className="w-24 h-24" />
        <h1 className="font-display font-bold text-2xl text-ink">Room not found</h1>
        <p className="font-semibold text-ink-soft">Check the code, or ask the host for a new one.</p>
        <Button variant="sun" block onClick={() => navigate('/online?mode=join')}>Try another code</Button>
      </>,
    );
  }

  if (!isMember) {
    if (room.status !== 'lobby') {
      return centered(
        <>
          <Mascot bust className="w-24 h-24" />
          <h1 className="font-display font-bold text-2xl text-ink">Game in progress</h1>
          <p className="font-semibold text-ink-soft">You can join when this round ends and the host returns to the lobby.</p>
        </>,
      );
    }
    const count = Object.keys(room.players).length;
    return centered(
      <>
        <Mascot bust className="w-20 h-20" />
        <h1 className="font-display font-bold text-2xl text-ink">Join room {room.code}</h1>
        <p className="im-chip">{count} player{count === 1 ? '' : 's'} waiting</p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
          maxLength={MAX_NAME_LENGTH}
          placeholder="Your name"
          aria-label="Your name"
          className="im-input mt-1"
          autoFocus
        />
        <Button variant="sun" size="lg" block onClick={handleJoin} disabled={!name.trim() || joining}>
          <LogIn size={19} /> {joining ? 'Joining…' : 'Join'}
        </Button>
        {joinError && <p className="font-bold text-danger text-sm" role="alert">{joinError}</p>}
      </>,
    );
  }

  return (
    <Page tone={tone} className="h-dvh overflow-hidden">
      {header}
      {room.status === 'lobby' && <Lobby room={room} user={user} categories={categories} />}
      {room.status === 'clues' && <CluePhase room={room} myUid={user.uid} secret={secret} />}
      {room.status === 'voting' && <VotingPhase room={room} myUid={user.uid} secret={secret} />}
      {/* keyed per game so each game's reveal plays fresh */}
      {room.status === 'results' && <Results key={room.gameNo} room={room} user={user} onLeave={() => handleLeave('/')} />}
    </Page>
  );
}
