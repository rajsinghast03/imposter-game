import { useState, useRef } from 'react';
import type { Player } from '../game/types';
import { GripVertical, Plus, X } from 'lucide-react';
import { Avatar } from './ui/kit';

interface Props {
  players: Player[];
  onChange: (players: Player[]) => void;
}

export function PlayerListEditor({ players, onChange }: Props) {
  const [newName, setNewName] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const dragNode = useRef<HTMLLIElement | null>(null);

  const addPlayer = () => {
    const name = newName.trim();
    if (!name || players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return;
    onChange([...players, { name, isAlive: true, sessionPoints: 0 }]);
    setNewName('');
  };

  const removePlayer = (i: number) => onChange(players.filter((_, idx) => idx !== i));

  const handleDragStart = (e: React.DragEvent, i: number) => {
    setDragIndex(i);
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => { if (dragNode.current) dragNode.current.style.opacity = '0.4'; }, 0);
  };

  const handleDragEnter = (i: number) => {
    if (dragIndex === null || dragIndex === i) return;
    setDragOverIndex(i);
  };

  const handleDragEnd = () => {
    if (dragNode.current) dragNode.current.style.opacity = '1';
    if (dragIndex !== null && dragOverIndex !== null && dragIndex !== dragOverIndex) {
      const reordered = [...players];
      const [moved] = reordered.splice(dragIndex, 1);
      reordered.splice(dragOverIndex, 0, moved);
      onChange(reordered);
    }
    setDragIndex(null);
    setDragOverIndex(null);
    dragNode.current = null;
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          placeholder="Add a player"
          aria-label="Player name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
          maxLength={20}
          className="im-input flex-1 min-w-0"
        />
        <button
          onClick={addPlayer}
          disabled={!newName.trim()}
          className="im-btn im-btn-violet px-4"
          aria-label="Add player"
        >
          <Plus size={20} strokeWidth={2.5} />
        </button>
      </div>

      {players.length === 0 && (
        <p className="text-sm text-center py-2 font-semibold text-ink-soft">Add at least 3 players</p>
      )}

      <ul className="space-y-2">
        {players.map((p, i) => (
          <li
            key={p.name}
            ref={dragIndex === i ? dragNode : null}
            draggable
            onDragStart={(e) => handleDragStart(e, i)}
            onDragEnter={() => handleDragEnter(i)}
            onDragOver={(e) => e.preventDefault()}
            onDragEnd={handleDragEnd}
            className={
              dragOverIndex === i && dragIndex !== i
                ? 'flex items-center gap-2.5 rounded-2xl px-3 py-2 bg-brand-50 border-2 border-brand-400'
                : 'flex items-center gap-2.5 rounded-2xl px-3 py-2 bg-white border border-brand-100'
            }
          >
            <span className="cursor-grab active:cursor-grabbing touch-none select-none text-ink-faint" aria-hidden="true">
              <GripVertical size={16} />
            </span>
            <Avatar name={p.name} size={30} />
            <span className="flex-1 font-bold text-ink truncate">{p.name}</span>
            <button
              onClick={() => removePlayer(i)}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-ink-faint hover:bg-danger-soft hover:text-danger"
              aria-label={`Remove ${p.name}`}
            >
              <X size={16} />
            </button>
          </li>
        ))}
      </ul>

      {players.length >= 2 && <p className="text-xs text-center font-bold text-ink-faint">Drag to reorder</p>}
    </div>
  );
}
