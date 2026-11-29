import { useState } from 'react';
import type { CategoryEntry } from '../game/types';
import { Plus, X, AlertCircle } from 'lucide-react';
import { Button } from './ui/kit';

interface Props {
  initial?: { name: string; emoji: string; entries: CategoryEntry[] };
  onSave: (data: { name: string; emoji: string; entries: CategoryEntry[] }) => Promise<void>;
  onCancel: () => void;
}


export function CategoryEditor({ initial, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [entries, setEntries] = useState<CategoryEntry[]>(initial?.entries ?? []);
  const [newWord, setNewWord] = useState('');
  const [newHint, setNewHint] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const addEntry = () => {
    const word = newWord.trim();
    const hint = newHint.trim();
    if (!word || !hint) return;
    if (entries.some((e) => e.word.toLowerCase() === word.toLowerCase())) return;
    setEntries([...entries, { word, hint }]);
    setNewWord('');
    setNewHint('');
  };

  const removeEntry = (i: number) => setEntries(entries.filter((_, idx) => idx !== i));

  const handleSave = async () => {
    if (!name.trim()) { setError('Category name is required.'); return; }
    if (entries.length < 1) { setError('Add at least 1 word.'); return; }
    if (entries.length > 50) { setError('Maximum 50 words allowed.'); return; }
    setError('');
    setSaving(true);
    try {
      await onSave({ name: name.trim(), emoji: initial?.emoji ?? '★', entries });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 min-h-0 flex flex-col">
      <div>
        <label htmlFor="cat-name" className="im-label">Category name</label>
        <input id="cat-name" placeholder="e.g., Office Inside Jokes" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="im-input mt-1.5" />
      </div>

      <div className="min-h-0 flex flex-col">
        <div className="flex items-center justify-between mb-1.5">
          <span className="im-label">Words ({entries.length}/50)</span>
          <span className="text-xs font-bold text-ink-faint">Word + hint required</span>
        </div>
        <div className="flex gap-2 mb-2">
          <input placeholder="Word" aria-label="Word" value={newWord} onChange={(e) => setNewWord(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addEntry()} className="im-input flex-1 min-w-0 !py-2.5" />
          <input placeholder="Hint" aria-label="Hint" value={newHint} onChange={(e) => setNewHint(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addEntry()} className="im-input flex-1 min-w-0 !py-2.5" />
          <button onClick={addEntry} disabled={!newWord.trim() || !newHint.trim()} className="im-btn im-btn-violet px-3.5" aria-label="Add word">
            <Plus size={18} strokeWidth={2.5} />
          </button>
        </div>

        <ul className="space-y-1.5 max-h-48 overflow-y-auto im-scroll">
          {entries.map((e, i) => (
            <li key={i} className="flex items-center justify-between rounded-xl px-3 py-2 bg-brand-50 border border-brand-100">
              <span className="text-sm font-bold text-ink truncate">{e.word}<span className="font-semibold text-ink-faint"> · {e.hint}</span></span>
              <button onClick={() => removeEntry(i)} className="ml-2 text-ink-faint hover:text-danger" aria-label={`Remove ${e.word}`}><X size={15} /></button>
            </li>
          ))}
        </ul>
      </div>

      {error && (
        <p className="flex items-center gap-2 rounded-xl px-3 py-2 bg-danger-soft text-danger text-sm font-bold" role="alert">
          <AlertCircle size={15} className="flex-shrink-0" /> {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 pt-1">
        <Button variant="white" onClick={onCancel}>Cancel</Button>
        <Button variant="sun" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </div>
  );
}
