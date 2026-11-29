import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { User } from 'firebase/auth';
import { ArrowLeft, LogIn } from 'lucide-react';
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
import { S, inputStyle, primaryBtn } from '../online/style';

interface Props {
  user: User;
}

const PHASE_LABEL: Record<Room['status'], string> = {
  lobby: 'LOBBY',
  clues: 'CLUES',
  voting: 'VOTING',
  results: 'RESULTS',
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

  const handleLeave = async () => {
    if (isMember && room) {
      const msg = isHost
        ? 'You are the host. If you leave, the game cannot continue. Leave anyway?'
        : 'Leave this room?';
      if (room.status !== 'lobby' || isHost) {
        if (!window.confirm(msg)) return;
      }
      await leaveRoom(code, user.uid).catch(() => {});
    }
    navigate('/online');
  };

  const header = (
    <div
      className="flex items-center gap-3 px-4 pb-2.5 flex-shrink-0"
      style={{ borderBottom: `1px solid ${S.border}`, paddingTop: 'max(env(safe-area-inset-top), 10px)' }}
    >
      <button
        onClick={handleLeave}
        className="w-9 h-9 rounded-xl flex items-center justify-center online-btn"
        style={{ background: S.surface, border: `1px solid ${S.border}`, color: S.dim }}
        aria-label="Leave room"
      >
        <ArrowLeft size={18} />
      </button>
      <h1 style={{ fontFamily: S.anton, color: S.ink, letterSpacing: '0.05em', fontSize: '18px' }}>
        ROOM {code}
      </h1>
      {room && (
        <span
          className="ml-auto rounded-full px-2.5 py-1"
          style={{ background: 'rgba(245,213,71,0.10)', color: S.lemon, fontFamily: S.mono, fontSize: '11px', letterSpacing: '0.08em' }}
        >
          {PHASE_LABEL[room.status]}
        </span>
      )}
    </div>
  );

  const centered = (content: React.ReactNode) => (
    <div className="min-h-dvh flex flex-col" style={{ background: S.bg }}>
      {header}
      <div className="flex-1 flex flex-col items-center justify-center px-6 gap-4 max-w-md w-full mx-auto">{content}</div>
    </div>
  );

  if (error) {
    return centered(<p style={{ color: S.red, fontFamily: S.mono, fontSize: '12px' }}>{error}</p>);
  }

  if (room === undefined) {
    return centered(
      <div className="w-7 h-7 rounded-full border-2 animate-spin" style={{ borderColor: 'rgba(245,213,71,0.25)', borderTopColor: S.lemon }} />,
    );
  }

  if (room === null) {
    return centered(
      <>
        <p style={{ color: S.ink, fontFamily: S.anton, fontSize: '24px' }}>ROOM NOT FOUND</p>
        <p style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }} className="text-center">
          CHECK THE CODE, OR ASK THE HOST FOR A NEW ONE
        </p>
        <button onClick={() => navigate('/online')} className="w-full py-4 rounded-2xl online-btn" style={primaryBtn(true)}>
          BACK
        </button>
      </>,
    );
  }

  if (!isMember) {
    if (room.status !== 'lobby') {
      return centered(
        <>
          <p style={{ color: S.ink, fontFamily: S.anton, fontSize: '24px' }}>GAME IN PROGRESS</p>
          <p style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }} className="text-center">
            YOU CAN JOIN WHEN THIS ROUND ENDS AND THE HOST RETURNS TO THE LOBBY
          </p>
        </>,
      );
    }
    return centered(
      <>
        <p style={{ color: S.ink, fontFamily: S.anton, fontSize: '28px', letterSpacing: '0.04em' }}>JOIN THE GAME</p>
        <p style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>
          {Object.keys(room.players).length} PLAYER{Object.keys(room.players).length === 1 ? '' : 'S'} WAITING
        </p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
          maxLength={MAX_NAME_LENGTH}
          placeholder="Your name"
          className="w-full rounded-xl px-4 py-3 focus:outline-none"
          style={inputStyle}
          autoFocus
        />
        <button
          onClick={handleJoin}
          disabled={!name.trim() || joining}
          className="w-full py-4 rounded-2xl online-btn flex items-center justify-center gap-2 disabled:opacity-40"
          style={primaryBtn(!!name.trim())}
        >
          <LogIn size={18} /> {joining ? 'JOINING…' : 'JOIN'}
        </button>
        {joinError && <p style={{ color: S.red, fontFamily: S.mono, fontSize: '12px' }}>{joinError}</p>}
      </>,
    );
  }

  return (
    <div className="h-dvh flex flex-col overflow-hidden" style={{ background: S.bg }}>
      {header}
      {room.status === 'lobby' && <Lobby room={room} user={user} categories={categories} />}
      {room.status === 'clues' && <CluePhase room={room} myUid={user.uid} secret={secret} />}
      {room.status === 'voting' && <VotingPhase room={room} myUid={user.uid} secret={secret} />}
      {/* keyed per game so each game's reveal plays fresh */}
      {room.status === 'results' && <Results key={room.gameNo} room={room} myUid={user.uid} />}
    </div>
  );
}
