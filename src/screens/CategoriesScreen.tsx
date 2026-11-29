import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from 'firebase/auth';
import type { Category } from '../game/types';
import { useCategories } from '../hooks/useCategories';
import { useGuestCategories } from '../hooks/useGuestCategories';
import { CategoryEditor } from '../components/CategoryEditor';
import { Modal } from '../components/ui/Modal';
import { Page, TopBar, Card, Button } from '../components/ui/kit';
import { Mascot } from '../components/ui/Mascot';
import {
  createCustomCategory,
  updateCustomCategory,
  deleteCustomCategory,
} from '../lib/categoriesRepo';
import { Plus, Pencil, Trash2 } from 'lucide-react';

interface Props {
  user: User;
}

export function CategoriesScreen({ user }: Props) {
  const navigate = useNavigate();
  const isGuest = user.isAnonymous;

  const { official, loading } = useCategories(user);
  const guest = useGuestCategories();

  const [tab, setTab] = useState<'official' | 'custom'>('official');
  const [editing, setEditing] = useState<Category | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  // For logged-in users: Firebase custom categories (re-fetched via useCategories)
  const [firebaseCustom, setFirebaseCustom] = useState<Category[]>([]);

  // Use guest hook for anonymous, Firebase for logged-in
  const customList = isGuest ? guest.categories : firebaseCustom;

  const refreshCustom = async () => {
    if (isGuest) return; // guest hook auto-syncs
    const { custom } = await (async () => {
      const mod = await import('../lib/categoriesRepo');
      const cust = await mod.listMyCustomCategories(user.uid);
      return { custom: cust };
    })();
    setFirebaseCustom(custom);
  };

  // Initialise firebase custom on mount for logged-in users
  useState(() => {
    if (!isGuest) {
      import('../lib/categoriesRepo').then(({ listMyCustomCategories }) =>
        listMyCustomCategories(user.uid).then(setFirebaseCustom)
      );
    }
  });

  const handleCreate = async (data: { name: string; emoji: string; entries: { word: string; hint: string }[] }) => {
    if (isGuest) {
      guest.create(data);
    } else {
      await createCustomCategory(user.uid, data);
      await refreshCustom();
    }
    setCreating(false);
  };

  const handleUpdate = async (data: { name: string; emoji: string; entries: { word: string; hint: string }[] }) => {
    if (!editing) return;
    if (isGuest) {
      guest.update(editing.id, data);
    } else {
      await updateCustomCategory(user.uid, editing.id, data);
      await refreshCustom();
    }
    setEditing(null);
  };

  const handleDelete = async (categoryId: string) => {
    if (isGuest) {
      guest.remove(categoryId);
    } else {
      await deleteCustomCategory(user.uid, categoryId);
      await refreshCustom();
    }
    setDeleting(null);
  };

  const list = tab === 'official' ? official : customList;

  return (
    <Page className="h-dvh overflow-hidden">
      <TopBar
        onBack={() => navigate('/')}
        title={<span className="font-display font-bold text-xl text-brand-900">Categories</span>}
        right={tab === 'custom' ? <Button variant="sun" size="sm" onClick={() => setCreating(true)}><Plus size={16} /> New</Button> : undefined}
      />

      <div className="px-4 sm:px-6 pt-1 pb-2">
        <div className="max-w-4xl mx-auto flex rounded-2xl p-1 gap-1 bg-white/70 border border-white shadow-card" role="tablist">
          {(['official', 'custom'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={tab === t ? 'flex-1 py-2.5 rounded-xl font-display font-semibold bg-brand-700 text-white' : 'flex-1 py-2.5 rounded-xl font-display font-semibold text-ink-soft'}
            >
              {t === 'official' ? `Official (${official.length})` : `Mine (${customList.length})`}
            </button>
          ))}
        </div>
        {tab === 'custom' && isGuest && (
          <p className="max-w-4xl mx-auto mt-2 rounded-2xl px-4 py-2.5 bg-sun/25 text-sm font-bold text-sun-text">
            Guest mode — saved on this device only. Sign in with Google to sync.
          </p>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto im-scroll px-4 sm:px-6 pb-6">
        <div className="max-w-4xl mx-auto">
          {loading && <p className="py-12 text-center font-semibold text-ink-soft">Loading…</p>}

          {!loading && tab === 'custom' && customList.length === 0 && (
            <Card className="mt-2 p-8 flex flex-col items-center text-center gap-3">
              <Mascot bust className="w-20 h-20" />
              <h2 className="font-display font-bold text-xl text-ink">No custom categories yet</h2>
              <p className="font-semibold text-ink-soft">Make your own word list — inside jokes welcome.</p>
              <Button variant="sun" onClick={() => setCreating(true)}><Plus size={18} /> Create category</Button>
            </Card>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-1">
            {list.map((cat) => (
              <Card key={cat.id} className="p-3.5 flex items-center gap-3 anim-rise">
                <span className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center text-2xl flex-shrink-0" aria-hidden="true">
                  {cat.emoji || cat.name.slice(0, 1)}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-ink truncate">{cat.name}</div>
                  <div className="text-xs font-bold text-ink-faint">{cat.entries.length} words</div>
                </div>
                {tab === 'custom' && (
                  <div className="flex gap-1">
                    <button onClick={() => setEditing(cat)} className="im-icon-btn w-9 h-9" aria-label={`Edit ${cat.name}`}><Pencil size={15} /></button>
                    <button onClick={() => setDeleting(cat.id)} className="im-icon-btn w-9 h-9 !text-danger" aria-label={`Delete ${cat.name}`}><Trash2 size={15} /></button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      </div>

      <Modal open={creating} title="New Category" onClose={() => setCreating(false)}>
        <CategoryEditor onSave={handleCreate} onCancel={() => setCreating(false)} />
      </Modal>

      <Modal open={!!editing} title="Edit Category" onClose={() => setEditing(null)}>
        {editing && <CategoryEditor initial={editing} onSave={handleUpdate} onCancel={() => setEditing(null)} />}
      </Modal>

      <Modal open={!!deleting} title="Delete category?" onClose={() => setDeleting(null)}>
        <p className="font-semibold text-ink-soft mb-5">This can't be undone.</p>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="white" onClick={() => setDeleting(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => deleting && handleDelete(deleting)}>Delete</Button>
        </div>
      </Modal>
    </Page>
  );
}
