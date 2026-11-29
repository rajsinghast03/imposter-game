import { useState } from 'react';
import type { User } from 'firebase/auth';
import type { Category } from '../game/types';
import { Check } from 'lucide-react';
import { cx } from './ui/cx';

interface Props {
  official: Category[];
  custom: Category[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  onSetIds: (ids: string[]) => void;
  user: User | null | undefined;
}

export function CategoryPicker({ official, custom, selectedIds, onToggle, onSetIds, user }: Props) {
  const [tab, setTab] = useState<'official' | 'custom'>('official');

  const list = tab === 'official' ? official : custom;
  const count = selectedIds.length;
  const listIds = list.map((c) => c.id);
  const allSelected = listIds.length > 0 && listIds.every((id) => selectedIds.includes(id));

  const handleSelectAll = () => {
    if (allSelected) onSetIds(selectedIds.filter((id) => !listIds.includes(id)));
    else onSetIds(Array.from(new Set([...selectedIds, ...listIds])));
  };

  return (
    <div className="space-y-3">
      <div className="flex rounded-2xl p-1 gap-1 bg-brand-100" role="tablist">
        {(['official', 'custom'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx(
              'flex-1 py-2 rounded-xl font-display font-semibold text-sm transition',
              tab === t ? 'bg-white text-brand-800 shadow-sm' : 'text-ink-soft',
            )}
          >
            {t === 'official' ? 'Official' : 'My Categories'}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <span className="flex-1 text-sm font-bold text-ink-soft">
          {count === 0 ? 'None selected' : count === 1 ? '1 selected' : `${count} selected — one picked at random`}
        </span>
        {list.length > 0 && (
          <button onClick={handleSelectAll} className="flex-shrink-0 px-3 py-1.5 rounded-xl font-display font-semibold text-sm text-brand-700 bg-brand-50 border border-brand-100">
            {allSelected ? 'Deselect all' : 'Select all'}
          </button>
        )}
      </div>

      {tab === 'custom' && custom.length === 0 && (
        <p className="text-center py-4 text-sm font-semibold text-ink-soft">
          {!user || user.isAnonymous ? 'Create custom categories in the Categories screen.' : 'No custom categories yet — create one in Categories.'}
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-2">
        {list.map((cat) => {
          const isSelected = selectedIds.includes(cat.id);
          return (
            <button
              key={cat.id}
              onClick={() => onToggle(cat.id)}
              aria-pressed={isSelected}
              className={cx(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition border',
                isSelected ? 'bg-brand-50 border-brand-400' : 'bg-white border-brand-100',
              )}
            >
              <span className="w-9 h-9 rounded-xl bg-brand-100 flex items-center justify-center text-lg flex-shrink-0" aria-hidden="true">
                {cat.emoji || cat.name.slice(0, 1)}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-ink truncate">{cat.name}</span>
                <span className="block text-xs font-semibold text-ink-faint">{cat.entries.length} words</span>
              </span>
              <span
                className={cx(
                  'w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 border-2',
                  isSelected ? 'bg-brand-600 border-brand-600' : 'border-brand-200',
                )}
              >
                {isSelected && <Check size={14} strokeWidth={3} className="text-white" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
