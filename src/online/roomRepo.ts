import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  updateDoc,
  writeBatch,
  deleteField,
  increment,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { deal, randomPickIndices } from '../game/dealer';
import type { Category } from '../game/types';
import type { MusicSource } from '../lib/music';
import {
  type Room,
  type RoomAnswer,
  type RoomResult,
  type PlayerSecret,
  type OnlineSettings,
  type Clue,
  MAX_PLAYERS,
  MAX_CLUE_LENGTH,
  MAX_NAME_LENGTH,
  DEFAULT_CLUE_SECONDS,
  currentTurnUid,
  tallyVotes,
  activeVoters,
} from './types';

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
// No 0/O/1/I/L — easy to read out loud over a call.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

const roomRef = (code: string) => doc(db, 'rooms', code);
const secretRef = (code: string, uid: string) => doc(db, 'rooms', code, 'secrets', uid);
const answerRef = (code: string) => doc(db, 'rooms', code, 'private', 'answer');

function randomCode(): string {
  const arr = new Uint32Array(CODE_LENGTH);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('');
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

function cleanName(name: string): string {
  return name.trim().slice(0, MAX_NAME_LENGTH);
}

const expiry = () => Timestamp.fromMillis(Date.now() + ROOM_TTL_MS);

export const DEFAULT_ONLINE_SETTINGS: OnlineSettings = {
  imposterCount: 1,
  imposterSeesCategory: true,
  imposterSeesHint: true,
  impostersSeeEachOther: false,
  clueRounds: 1,
  clueSeconds: DEFAULT_CLUE_SECONDS,
  categoryIds: [],
};

// ---------------------------------------------------------------- lobby

export async function createRoom(
  hostUid: string,
  hostName: string,
  settings: OnlineSettings,
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    const created = await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef(code));
      if (snap.exists()) return false;
      const room: Omit<Room, 'code'> = {
        hostUid,
        status: 'lobby',
        players: { [hostUid]: { name: cleanName(hostName), joinedAt: Date.now() } },
        order: [],
        clues: [],
        votes: {},
        turnStartedAt: null,
        settings,
        gameNo: 0,
        result: null,
        createdAt: Date.now(),
        expiresAt: expiry(),
      };
      tx.set(roomRef(code), room);
      return true;
    });
    if (created) return code;
  }
  throw new Error('Could not create a room, please try again.');
}

export async function joinRoom(code: string, uid: string, name: string): Promise<void> {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) throw new Error('Room not found. Check the code.');
    const room = snap.data() as Room;
    const already = !!room.players[uid];
    if (!already && room.status !== 'lobby') {
      throw new Error('This game has already started. Wait for the next round.');
    }
    if (!already && Object.keys(room.players).length >= MAX_PLAYERS) {
      throw new Error(`Room is full (max ${MAX_PLAYERS}).`);
    }
    tx.update(roomRef(code), {
      [`players.${uid}`]: {
        name: cleanName(name),
        joinedAt: room.players[uid]?.joinedAt ?? Date.now(),
      },
    });
  });
}

export async function roomExists(code: string): Promise<boolean> {
  return (await getDoc(roomRef(code))).exists();
}

export async function leaveRoom(code: string, uid: string): Promise<void> {
  await updateDoc(roomRef(code), { [`players.${uid}`]: deleteField() });
}

/** Host only. */
export async function kickPlayer(code: string, uid: string): Promise<void> {
  await updateDoc(roomRef(code), { [`players.${uid}`]: deleteField() });
}

/** Host only. */
export async function updateRoomSettings(code: string, settings: OnlineSettings): Promise<void> {
  await updateDoc(roomRef(code), { settings });
}

/**
 * Host only: set the synced room music, or null to stop it for everyone.
 * `seq` must bump on every pick so clients can tell picks apart reliably.
 */
export async function setRoomMusic(
  code: string,
  hostUid: string,
  hostName: string,
  seq: number,
  source: MusicSource | null,
): Promise<void> {
  const music = source
    ? { ...source, startedAt: serverTimestamp(), seq, byId: hostUid, byName: hostName || 'Host' }
    : null;
  await updateDoc(roomRef(code), { music });
}

// ---------------------------------------------------------------- game

/** Host only. Deals roles, writes every player's private secret and starts the clue phase. */
export async function startGame(room: Room, pool: Category[]): Promise<void> {
  const uids = Object.keys(room.players);
  if (uids.length < 3) throw new Error('Need at least 3 players.');
  const usable = pool.filter((c) => c.entries.length > 0);
  if (usable.length === 0) throw new Error('Pick at least one category.');

  const category = usable[randomPickIndices(usable.length, 1)[0]];

  // Random clue order — whoever lands first opens the round.
  const order = randomPickIndices(uids.length, uids.length).map((i) => uids[i]);
  const names = order.map((uid) => room.players[uid].name);

  const maxImposters = Math.max(1, Math.floor((order.length - 1) / 2));
  const imposterCount = Math.min(room.settings.imposterCount, maxImposters);
  const dealt = deal(
    names,
    category,
    imposterCount,
    room.settings.imposterSeesCategory,
    room.settings.imposterSeesHint,
    room.settings.impostersSeeEachOther,
  );

  const gameNo = room.gameNo + 1;
  const batch = writeBatch(db);

  dealt.roles.forEach((r) => {
    const secret: PlayerSecret = { gameNo, role: r.role };
    if (r.role === 'civilian') {
      secret.word = dealt.secretWord;
      secret.categoryName = category.name;
    } else {
      if (r.hint) secret.hint = r.hint;
      if (r.categoryName) secret.categoryName = r.categoryName;
      if (r.coImposterNames) secret.coImposterNames = r.coImposterNames;
    }
    batch.set(secretRef(room.code, order[r.playerIndex]), secret);
  });

  const answer: RoomAnswer = {
    gameNo,
    imposterUids: dealt.roles.filter((r) => r.role === 'imposter').map((r) => order[r.playerIndex]),
    secretWord: dealt.secretWord,
    categoryName: category.name,
  };
  batch.set(answerRef(room.code), answer);

  batch.update(roomRef(room.code), {
    status: 'clues',
    order,
    clues: [],
    votes: {},
    turnStartedAt: serverTimestamp(),
    result: null,
    gameNo,
    'settings.imposterCount': imposterCount,
    'settings.clueRounds': 1, // one clue each, then vote
    expiresAt: expiry(),
  });

  await batch.commit();
}

async function appendClue(code: string, actorUid: string, forUid: string, clue: Clue): Promise<void> {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) throw new Error('Room no longer exists.');
    const room = { ...(snap.data() as Room), code };
    if (room.status !== 'clues') throw new Error('The clue phase is over.');
    if (currentTurnUid(room) !== forUid) throw new Error("It's not that player's turn anymore.");
    if (actorUid !== forUid && actorUid !== room.hostUid) throw new Error('Not your turn.');

    const clues = [...room.clues, clue];
    const next = { ...room, clues };
    const done = currentTurnUid(next) === null;
    tx.update(roomRef(code), {
      clues,
      // Restart the clock for the next player.
      turnStartedAt: done ? null : serverTimestamp(),
      ...(done ? { status: 'voting' } : {}),
    });
  });
}

export async function submitClue(code: string, uid: string, text: string): Promise<void> {
  const trimmed = text.trim().slice(0, MAX_CLUE_LENGTH);
  if (!trimmed) throw new Error('Type something first.');
  await appendClue(code, uid, uid, { uid, text: trimmed, at: Date.now() });
}

/** Host only: skip a player who is AFK, has left, or ran out of time. */
export async function skipTurn(
  code: string,
  hostUid: string,
  forUid: string,
  reason: 'manual' | 'timeout' = 'manual',
): Promise<void> {
  await appendClue(code, hostUid, forUid, {
    uid: forUid,
    text: '',
    skipped: true,
    ...(reason === 'timeout' ? { timedOut: true } : {}),
    at: Date.now(),
  });
}

export async function castVote(code: string, voterUid: string, suspectUid: string): Promise<void> {
  if (voterUid === suspectUid) throw new Error("You can't vote for yourself.");
  await updateDoc(roomRef(code), { [`votes.${voterUid}`]: suspectUid });
}

/** Host only: count the votes and reveal the outcome. */
export async function revealResults(code: string): Promise<void> {
  await runTransaction(db, async (tx) => {
    const [roomSnap, answerSnap] = await Promise.all([tx.get(roomRef(code)), tx.get(answerRef(code))]);
    if (!roomSnap.exists() || !answerSnap.exists()) throw new Error('Room data missing.');
    const room = { ...(roomSnap.data() as Room), code };
    const answer = answerSnap.data() as RoomAnswer;
    if (room.status !== 'voting' || answer.gameNo !== room.gameNo) return;

    const { tally, accusedUid } = tallyVotes(room);
    const voters = activeVoters(room);
    const result: RoomResult = {
      imposterUids: answer.imposterUids,
      secretWord: answer.secretWord,
      categoryName: answer.categoryName,
      accusedUid,
      tally,
      winner: accusedUid && answer.imposterUids.includes(accusedUid) ? 'civilians' : 'imposters',
      everyoneVoted: voters.every((v) => room.votes[v]),
    };
    // Room leaderboard: everyone who played gets +3 for a win, +1 for a loss.
    const scoreUpdates = Object.fromEntries(
      room.order.map((uid) => {
        const won = (result.winner === 'civilians') !== result.imposterUids.includes(uid);
        return [`scores.${uid}`, increment(won ? 3 : 1)];
      }),
    );
    tx.update(roomRef(code), {
      status: 'results',
      result: { ...result, revealedAt: serverTimestamp() },
      ...scoreUpdates,
    });
  });
}

/** Host only: back to the lobby with the same players. */
export async function backToLobby(code: string): Promise<void> {
  await updateDoc(roomRef(code), {
    status: 'lobby',
    order: [],
    clues: [],
    votes: {},
    turnStartedAt: null,
    result: null,
  });
}

// ---------------------------------------------------------------- subscriptions

export function subscribeRoom(
  code: string,
  onRoom: (room: Room | null) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    roomRef(code),
    (snap) => onRoom(snap.exists() ? ({ ...(snap.data({ serverTimestamps: 'estimate' }) as Omit<Room, 'code'>), code } as Room) : null),
    onError,
  );
}

export function subscribeSecret(
  code: string,
  uid: string,
  onSecret: (secret: PlayerSecret | null) => void,
) {
  return onSnapshot(
    secretRef(code, uid),
    (snap) => onSecret(snap.exists() ? (snap.data() as PlayerSecret) : null),
    () => onSecret(null),
  );
}
