import { useState } from 'react';
import type { GameState } from '../game/types';
import { livingPlayers } from '../game/selectors';
import { Shuffle, Users, Skull, UserX, User, X } from 'lucide-react';
import { Page, Button, Avatar } from './ui/kit';

interface Props {
  state: GameState;
  startingPlayerName: string;
  onEliminate: (playerIndex: number) => void;
}


export function DiscussionScreen({ state, startingPlayerName, onEliminate }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const alive = livingPlayers(state);

  const selectedPlayer = selected !== null ? alive.find((p) => p.index === selected) : null;

  return (
    <Page tone="night" className="h-dvh overflow-hidden">
      <header className="im-safe-top px-4 sm:px-6 pb-2">
        <div className="max-w-3xl mx-auto flex items-center gap-3 min-h-[44px]">
          <div>
            <h1 className="font-display font-bold text-2xl text-white">Discussion</h1>
            <p className="text-sm font-bold text-white/60">Category: <span className="text-white/90">{state.settings.categoryName}</span></p>
          </div>
          <span className="ml-auto rounded-full bg-white/15 px-3 py-1 font-display font-bold text-white">{alive.length} alive</span>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto im-scroll px-4 sm:px-6 pb-3">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex items-center gap-3 rounded-3xl px-4 py-3" style={{ background: 'linear-gradient(180deg,#FFE070,#FFC21F)' }}>
            <span className="w-10 h-10 rounded-2xl bg-white/50 flex items-center justify-center text-sun-text"><Shuffle size={18} /></span>
            <div>
              <p className="text-xs font-extrabold text-sun-text/70 uppercase tracking-wide">Starts the discussion</p>
              <p className="font-display font-bold text-xl text-sun-text">{startingPlayerName}</p>
            </div>
          </div>

          <section className="im-card-night p-4">
            <h2 className="flex items-center gap-2 font-display font-semibold text-white"><Users size={18} /> Players alive</h2>
            <p className="text-sm font-bold text-white/60 mb-3">Talk it out, then tap who the group votes out</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {alive.map((p) => {
                const isSelected = selected === p.index;
                return (
                  <button
                    key={p.index}
                    onClick={() => setSelected(isSelected ? null : p.index)}
                    aria-pressed={isSelected}
                    className={isSelected
                      ? 'relative flex items-center gap-2.5 rounded-2xl px-3 py-3 bg-white text-ink ring-4 ring-danger/80 text-left'
                      : 'relative flex items-center gap-2.5 rounded-2xl px-3 py-3 bg-white/10 border border-white/15 text-white text-left active:scale-[0.98]'}
                  >
                    <Avatar name={p.name} size={32} />
                    <span className="font-bold truncate">{p.name}</span>
                    {isSelected && <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-danger flex items-center justify-center"><X size={13} strokeWidth={3} className="text-white" /></span>}
                  </button>
                );
              })}
            </div>
          </section>

          {state.eliminations.length > 0 && (
            <section className="im-card-night p-4">
              <h2 className="flex items-center gap-2 font-display font-semibold text-white/80 mb-2"><Skull size={18} /> Eliminated ({state.eliminations.length})</h2>
              <ul className="space-y-2">
                {state.eliminations.map((e, i) => {
                  const player = state.players[e.playerIndex];
                  return (
                    <li key={i} className="flex items-center gap-3 opacity-80">
                      {e.wasImposter ? <UserX size={18} className="text-[#FF8FA3]" /> : <User size={18} className="text-white/50" />}
                      <span className="flex-1 font-bold text-white/80">{player.name}</span>
                      <span className={e.wasImposter ? 'rounded-full px-2 py-0.5 text-[11px] font-extrabold bg-danger text-white' : 'rounded-full px-2 py-0.5 text-[11px] font-extrabold bg-ok text-white'}>
                        {e.wasImposter ? 'IMPOSTOR' : 'INNOCENT'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      <div className="px-4 sm:px-6 pt-2 im-safe-bottom">
        <div className="max-w-3xl mx-auto">
          <Button
            variant={selectedPlayer ? 'danger' : 'glass'}
            size="lg"
            block
            disabled={selected === null}
            onClick={() => selected !== null && onEliminate(selected)}
          >
            {selectedPlayer ? `Vote out ${selectedPlayer.name}` : 'Tap a player to vote out'}
          </Button>
        </div>
      </div>
    </Page>
  );
}
