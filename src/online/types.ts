import type { Timestamp } from 'firebase/firestore';
import type { Role } from '../game/types';

export type RoomStatus = 'lobby' | 'clues' | 'voting' | 'results';

export interface RoomPlayer {
  name: string;
  joinedAt: number;
}

export interface Clue {
  uid: string;
  text: string;
  skipped?: boolean;
  timedOut?: boolean; // skipped because the turn timer ran out
  at: number;
}

export interface OnlineSettings {
  imposterCount: number;
  imposterSeesCategory: boolean;
  imposterSeesHint: boolean;
  impostersSeeEachOther: boolean;
  clueRounds: number; // always 1 now (kept for older rooms)
  clueSeconds: number; // per-turn time limit; 0 = no timer
  categoryIds: string[];
}

export interface RoomResult {
  imposterUids: string[];
  secretWord: string;
  categoryName: string;
  accusedUid: string | null; // null = tie / no votes
  tally: Record<string, number>;
  winner: 'civilians' | 'imposters';
  everyoneVoted?: boolean; // false when the host closed voting early
  revealedAt?: Timestamp; // server time of the reveal; drives the synced reveal animation
}

export interface Room {
  code: string;
  hostUid: string;
  status: RoomStatus;
  players: Record<string, RoomPlayer>;
  order: string[]; // clue-giving order for the current game (uids)
  clues: Clue[];
  votes: Record<string, string>; // voterUid -> suspectUid
  turnStartedAt: Timestamp | null; // server time the current clue turn began
  scores?: Record<string, number>; // room leaderboard across games: +3 win, +1 loss (same as career stats)
  settings: OnlineSettings;
  gameNo: number;
  result: RoomResult | null;
  createdAt: number;
  expiresAt: Timestamp; // enable a Firestore TTL policy on this field to auto-clean rooms
}

/** rooms/{code}/secrets/{uid} — readable only by that player. */
export interface PlayerSecret {
  gameNo: number;
  role: Role;
  word?: string;
  hint?: string;
  categoryName?: string;
  coImposterNames?: string[];
}

/** rooms/{code}/private/answer — readable only by the host. */
export interface RoomAnswer {
  gameNo: number;
  imposterUids: string[];
  secretWord: string;
  categoryName: string;
}

export const MAX_PLAYERS = 15;
export const MAX_CLUE_LENGTH = 80;
export const MAX_NAME_LENGTH = 20;
export const DEFAULT_CLUE_SECONDS = 60;
/** Length of the synced countdown + impostor reveal animation. */
export const REVEAL_DURATION_MS = 10800;
/** Extra time the host waits past the deadline, so a player's auto-sent draft wins the race. */
export const TIMEOUT_GRACE_MS = 2000;

/** Per-turn limit in seconds (rooms created before the timer existed get the default). */
export function clueSeconds(room: Room): number {
  return room.settings.clueSeconds ?? DEFAULT_CLUE_SECONDS;
}

/** When the current clue turn ends (ms since epoch), or null if untimed / not in the clue phase. */
export function turnDeadlineMs(room: Room): number | null {
  const secs = clueSeconds(room);
  if (room.status !== 'clues' || secs <= 0 || !room.turnStartedAt) return null;
  return room.turnStartedAt.toMillis() + secs * 1000;
}

/** Whose turn it is to give a clue, or null when the clue phase is over. */
export function currentTurnUid(room: Room): string | null {
  const total = room.order.length * room.settings.clueRounds;
  if (room.order.length === 0 || room.clues.length >= total) return null;
  return room.order[room.clues.length % room.order.length];
}

export function currentClueRound(room: Room): number {
  if (room.order.length === 0) return 1;
  return Math.min(
    room.settings.clueRounds,
    Math.floor(room.clues.length / room.order.length) + 1,
  );
}

export function playerName(room: Room, uid: string): string {
  return room.players[uid]?.name ?? 'Left the game';
}

/** Players from this game's order who are still in the room. */
export function activeVoters(room: Room): string[] {
  return room.order.filter((uid) => room.players[uid]);
}

/** Most votes is accused; a tie at the top (or no votes) means nobody is caught. */
export function tallyVotes(room: Room): { tally: Record<string, number>; accusedUid: string | null } {
  const voters = new Set(activeVoters(room));
  const tally: Record<string, number> = {};
  for (const [voter, suspect] of Object.entries(room.votes)) {
    if (!voters.has(voter)) continue;
    tally[suspect] = (tally[suspect] ?? 0) + 1;
  }
  let best = 0;
  let leaders: string[] = [];
  for (const [uid, n] of Object.entries(tally)) {
    if (n > best) { best = n; leaders = [uid]; }
    else if (n === best) leaders.push(uid);
  }
  return { tally, accusedUid: leaders.length === 1 ? leaders[0] : null };
}
