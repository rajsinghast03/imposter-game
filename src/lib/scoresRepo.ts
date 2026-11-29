import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  increment,
  serverTimestamp,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  getDocs,
  runTransaction,
} from 'firebase/firestore';
import { db } from './firebase';

export interface CareerStats {
  displayName: string;
  gamesPlayed: number;
  careerWins: number;
  careerLosses: number;
  careerPoints: number;
  lastPlayedAt: unknown;
  // Online-only counters (subset of the career totals above); absent until a first online game.
  onlineGames?: number;
  onlineWins?: number;
}

export interface GameRecord {
  id: string;
  categoryName: string;
  result: 'civilians' | 'imposters';
  hostRole: 'civilian' | 'imposter'; // the signed-in player's role in that game
  playerCount: number;
  playedAt: unknown;
  mode?: 'local' | 'online'; // missing on games recorded before online mode = local
}

export async function getCareerStats(uid: string): Promise<CareerStats | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as CareerStats;
}

export async function getRecentGames(uid: string, count = 10): Promise<GameRecord[]> {
  const snap = await getDocs(
    query(
      collection(db, 'users', uid, 'games'),
      orderBy('playedAt', 'desc'),
      limit(count),
    ),
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as GameRecord);
}

export async function recordGame(params: {
  uid: string;
  displayName: string;
  hostRole: 'civilian' | 'imposter';
  result: 'civilians' | 'imposters';
  categoryName: string;
  playerCount: number;
}): Promise<void> {
  const { uid, displayName, hostRole, result, categoryName, playerCount } = params;
  const won =
    (result === 'civilians' && hostRole === 'civilian') ||
    (result === 'imposters' && hostRole === 'imposter');

  const userRef = doc(db, 'users', uid);
  const snap = await getDoc(userRef);

  const pointsDelta = won ? 3 : 1;

  if (!snap.exists()) {
    await setDoc(userRef, {
      displayName,
      gamesPlayed: 1,
      careerWins: won ? 1 : 0,
      careerLosses: won ? 0 : 1,
      careerPoints: pointsDelta,
      lastPlayedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(userRef, {
      displayName,
      gamesPlayed: increment(1),
      careerWins: increment(won ? 1 : 0),
      careerLosses: increment(won ? 0 : 1),
      careerPoints: increment(pointsDelta),
      lastPlayedAt: serverTimestamp(),
    });
  }

  await addDoc(collection(db, 'users', uid, 'games'), {
    categoryName,
    result,
    hostRole,
    playerCount,
    mode: 'local',
    playedAt: serverTimestamp(),
  });
}

/**
 * Record one finished online game for the signed-in player. Every player's own
 * device records their own result. The history doc id is fixed per room + game,
 * and the check-and-write runs in a transaction, so a refresh or re-sync never
 * counts the same game twice. Resolves true if this call recorded it.
 */
export async function recordOnlineGame(params: {
  uid: string;
  displayName: string;
  roomCode: string;
  gameNo: number;
  role: 'civilian' | 'imposter';
  result: 'civilians' | 'imposters';
  categoryName: string;
  playerCount: number;
}): Promise<boolean> {
  const { uid, displayName, roomCode, gameNo, role, result, categoryName, playerCount } = params;
  const won = (result === 'civilians') === (role === 'civilian');
  const userRef = doc(db, 'users', uid);
  const gameRef = doc(db, 'users', uid, 'games', `online-${roomCode}-${gameNo}`);

  return runTransaction(db, async (tx) => {
    const [gameSnap, userSnap] = await Promise.all([tx.get(gameRef), tx.get(userRef)]);
    if (gameSnap.exists()) return false; // already counted

    tx.set(gameRef, {
      categoryName,
      result,
      hostRole: role,
      playerCount,
      mode: 'online',
      roomCode,
      playedAt: serverTimestamp(),
    });

    const delta = {
      gamesPlayed: 1,
      careerWins: won ? 1 : 0,
      careerLosses: won ? 0 : 1,
      careerPoints: won ? 3 : 1,
      onlineGames: 1,
      onlineWins: won ? 1 : 0,
    };
    if (!userSnap.exists()) {
      tx.set(userRef, { displayName, ...delta, lastPlayedAt: serverTimestamp() });
    } else {
      tx.update(userRef, {
        displayName,
        ...Object.fromEntries(Object.entries(delta).map(([k, v]) => [k, increment(v)])),
        lastPlayedAt: serverTimestamp(),
      });
    }
    return true;
  });
}
