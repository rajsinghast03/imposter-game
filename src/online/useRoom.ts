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

/**
 * Bumps whenever the tab comes back to the foreground or the network returns.
 * Mobile browsers often freeze the realtime connection while the screen is
 * locked or another app is open; re-subscribing forces a fresh sync instead of
 * leaving the player stuck on an old screen.
 */
function useResyncKey(): number {
  const [key, setKey] = useState(0);
  useEffect(() => {
    const bump = () => {
      if (document.visibilityState === 'visible') setKey((k) => k + 1);
    };
    document.addEventListener('visibilitychange', bump);
    window.addEventListener('online', bump);
    window.addEventListener('pageshow', bump);
    return () => {
      document.removeEventListener('visibilitychange', bump);
      window.removeEventListener('online', bump);
      window.removeEventListener('pageshow', bump);
    };
  }, []);
  return key;
}

export function useRoom(code: string, uid: string) {
  // Tag the snapshot with its code so a stale room never shows after navigating.
  const [snap, setSnap] = useState<{ code: string; room: Room | null } | null>(null);
  const [secret, setSecret] = useState<PlayerSecret | null>(null);
  const [error, setError] = useState<string | null>(null);
  const resync = useResyncKey();

  useEffect(
    () => subscribeRoom(code, (room) => { setError(null); setSnap({ code, room }); }, (e) => setError(e.message)),
    [code, resync],
  );

  useEffect(() => subscribeSecret(code, uid, setSecret), [code, uid, resync]);

  const room = snap && snap.code === code ? snap.room : undefined;
  // Only trust a secret that belongs to the game currently being played.
  const currentSecret = room && secret && secret.gameNo === room.gameNo ? secret : null;

  return { room, secret: currentSecret, error };
}
