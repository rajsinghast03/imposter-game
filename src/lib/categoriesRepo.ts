import {
  collection,
  getDocs,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  query,
  orderBy,
} from 'firebase/firestore';
import { db, OFFLINE } from './firebase';
import { SEED_CATEGORIES, categorySlug } from '../game/seed-data';
import type { Category, CategoryEntry } from '../game/types';

export async function listOfficialCategories(): Promise<Category[]> {
  if (OFFLINE) {
    // Offline mode: serve the bundled seed categories instead of Firestore.
    return SEED_CATEGORIES
      .map((c) => ({ ...c, id: categorySlug(c.name) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  const snap = await getDocs(
    query(collection(db, 'categories'), orderBy('name')),
  );
  return snap.docs.map((d) => {
    // `entries` are hand-written (seed-data.ts); `aiEntries` are appended by
    // the word generator on the VM (worker/). The rest of the app sees one list.
    const { entries = [], aiEntries = [], ...rest } = d.data() as Partial<Category> & {
      aiEntries?: CategoryEntry[];
    };
    return {
      id: d.id,
      ...rest,
      entries: [
        ...entries,
        ...aiEntries.map(({ word, hint }) => ({ word, hint })),
      ],
    } as Category;
  })
    // A round needs two different words (crew word + imposter decoy), so hide
    // categories emptied from the Telegram bot's Manage screen.
    .filter((c) => c.entries.length >= 2);
}

export async function listMyCustomCategories(uid: string): Promise<Category[]> {
  const snap = await getDocs(
    query(
      collection(db, 'users', uid, 'customCategories'),
      orderBy('name'),
    ),
  );
  return snap.docs.map(
    (d) =>
      ({
        id: d.id,
        locale: 'global' as const,
        isOfficial: false,
        ...d.data(),
      }) as Category,
  );
}

export async function createCustomCategory(
  uid: string,
  data: { name: string; emoji: string; entries: CategoryEntry[] },
): Promise<string> {
  const ref = await addDoc(
    collection(db, 'users', uid, 'customCategories'),
    {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  );
  return ref.id;
}

export async function updateCustomCategory(
  uid: string,
  categoryId: string,
  data: Partial<{ name: string; emoji: string; entries: CategoryEntry[] }>,
): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'customCategories', categoryId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCustomCategory(
  uid: string,
  categoryId: string,
): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'customCategories', categoryId));
}
