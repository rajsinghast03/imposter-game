import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { subscribeRoom, subscribeSecret } from './roomRepo';
import type { Room, PlayerSecret } from './types';

const NAME_KEY = 'imposter_online_name';

export function loadOnlineName(user: User): string {
  try {
    const saved = localStorage.getItem(NAME_KEY);
    if (saved) return saved;
  } catch {
    // storage blocked
  }
  return user.displayName?.split(' ')[0] ?? '';
}

export function saveOnlineName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name.trim());
  } catch {
    // storage blocked
  }
}

export function useRoom(code: string, uid: string) {
  // Tag the snapshot with its code so a stale room never shows after navigating.
  const [snap, setSnap] = useState<{ code: string; room: Room | null } | null>(null);
  const [secret, setSecret] = useState<PlayerSecret | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => subscribeRoom(code, (room) => setSnap({ code, room }), (e) => setError(e.message)),
    [code],
  );

  const room = snap && snap.code === code ? snap.room : undefined;

  useEffect(() => subscribeSecret(code, uid, setSecret), [code, uid]);

  // Only trust a secret that belongs to the game currently being played.
  const currentSecret = room && secret && secret.gameNo === room.gameNo ? secret : null;

  return { room, secret: currentSecret, error };
}
