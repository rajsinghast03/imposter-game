import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from 'firebase/auth';
import type { GameState, GameAction } from '../game/types';
import { PlayerListEditor } from '../components/PlayerListEditor';
import { CategoryPicker } from '../components/CategoryPicker';
import { Toggle } from '../components/ui/Toggle';
import { useCategories } from '../hooks/useCategories';
import { deal } from '../game/dealer';
import { saveSettings } from '../game/reducer';
import { Play } from 'lucide-react';
import { Page, TopBar, Card, Button, Stepper } from '../components/ui/kit';

const PLAYERS_KEY = 'imposter_saved_players';

interface Props {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  user: User;
}


export function SetupScreen({ state, dispatch, user }: Props) {
  const navigate = useNavigate();
  const { official, custom, loading } = useCategories(user);
  const { players, settings } = state;

  useEffect(() => {
    if (players.length === 0) {
      try {
        const saved = localStorage.getItem(PLAYERS_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            dispatch({ type: 'SET_PLAYERS', players: parsed });
          }
        }
      } catch {}
    }
  }, []);

  useEffect(() => {
    try { localStorage.setItem(PLAYERS_KEY, JSON.stringify(players)); } catch {}
  }, [players]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Default to every category when none are selected yet (e.g. first visit).
  // Runs once per visit, so deliberately deselecting everything isn't undone.
  const defaultedCategories = useRef(false);
  useEffect(() => {
    if (loading || defaultedCategories.current) return;
    defaultedCategories.current = true;
    if (settings.categoryIds.length === 0) {
      const all = [...official, ...custom].map((c) => c.id);
      if (all.length > 0) dispatch({ type: 'SET_SETTINGS', settings: { categoryIds: all } });
    }
  }, [loading, official, custom, settings.categoryIds.length, dispatch]);

  const maxImposters = Math.max(1, Math.floor((players.length - 1) / 2));
  const canStart = players.length >= 3 && settings.categoryIds.length > 0;

  const startGame = () => {
    const all = [...official, ...custom];
    const pool = settings.categoryIds.length > 0
      ? all.filter((c) => settings.categoryIds.includes(c.id))
      : all;
    const selectedCategory = pool[Math.floor(Math.random() * pool.length)];
    if (!selectedCategory) return;
    const clampedCount = Math.min(settings.imposterCount, maxImposters);
    const playerNames = players.map((p) => p.name);
    const result = deal(
      playerNames,
      selectedCategory,
      clampedCount,
      settings.imposterSeesCategory,
      settings.imposterSeesHint,
      settings.impostersSeeEachOther,
    );
    dispatch({ type: 'SET_SETTINGS', settings: { categoryId: selectedCategory.id, categoryName: selectedCategory.name, imposterCount: clampedCount } });
    dispatch({ type: 'START_GAME', roles: result.roles, secretWord: result.secretWord, secretHint: result.secretHint });
    navigate('/game');
  };

  return (
    <Page className="h-dvh overflow-hidden">
      <TopBar onBack={() => navigate('/')} title={<span className="font-display font-bold text-xl text-brand-900">Game Setup</span>} />

      <div className="flex-1 min-h-0 overflow-y-auto im-scroll px-4 sm:px-6 pb-4">
        <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-4 md:gap-6 md:pt-2">
          <Card className="p-4 self-start">
            <div className="flex items-center mb-3">
              <h2 className="font-display font-bold text-lg text-ink">Players</h2>
              <span className="ml-auto im-chip">{players.length}</span>
            </div>
            <PlayerListEditor players={players} onChange={(p) => dispatch({ type: 'SET_PLAYERS', players: p })} />
          </Card>

          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="font-display font-bold text-lg text-ink mb-3">Category</h2>
              {loading ? (
                <p className="font-semibold text-ink-soft">Loading…</p>
              ) : (
                <CategoryPicker
                  official={official}
                  custom={custom}
                  selectedIds={settings.categoryIds}
                  user={user}
                  onToggle={(id) =>
                    dispatch({ type: 'SET_SETTINGS', settings: { categoryIds: settings.categoryIds.includes(id) ? settings.categoryIds.filter((x) => x !== id) : [...settings.categoryIds, id] } })
                  }
                  onSetIds={(ids) => dispatch({ type: 'SET_SETTINGS', settings: { categoryIds: ids } })}
                />
              )}
            </Card>

            <Card className="p-4">
              <h2 className="font-display font-bold text-lg text-ink mb-1">Settings</h2>
              <div className="flex items-center justify-between py-2.5">
                <div>
                  <div className="font-bold text-[15px] text-ink">Impostors</div>
                  <div className="text-[13px] text-ink-soft">Max {maxImposters} for {players.length} players</div>
                </div>
                <Stepper
                  label="impostors"
                  value={Math.min(settings.imposterCount, maxImposters)}
                  canDec={settings.imposterCount > 1}
                  canInc={settings.imposterCount < maxImposters}
                  onDec={() => dispatch({ type: 'SET_SETTINGS', settings: { imposterCount: Math.max(1, settings.imposterCount - 1) } })}
                  onInc={() => dispatch({ type: 'SET_SETTINGS', settings: { imposterCount: Math.min(maxImposters, settings.imposterCount + 1) } })}
                />
              </div>
              <div className="divide-y divide-brand-100 border-t border-brand-100">
                <Toggle label="Impostor sees category" description="Gives the impostor a category clue" checked={settings.imposterSeesCategory} onChange={(v) => dispatch({ type: 'SET_SETTINGS', settings: { imposterSeesCategory: v } })} />
                <Toggle label="Impostor sees hint word" description="Shows a related hint word to the impostor" checked={settings.imposterSeesHint} onChange={(v) => dispatch({ type: 'SET_SETTINGS', settings: { imposterSeesHint: v } })} />
                <Toggle label="Impostors see each other" description="Only matters with 2+ impostors" checked={settings.impostersSeeEachOther} onChange={(v) => dispatch({ type: 'SET_SETTINGS', settings: { impostersSeeEachOther: v } })} />
              </div>
            </Card>
          </div>
        </div>
      </div>

      <div className="px-4 sm:px-6 pt-2 im-safe-bottom">
        <div className="max-w-5xl mx-auto md:flex md:justify-end">
          <Button variant="sun" size="lg" block className="md:w-auto md:px-12" onClick={startGame} disabled={!canStart}>
            {canStart ? <><Play size={20} fill="currentColor" /> Start Game · {players.length} players</>
              : players.length < 3 ? 'Add at least 3 players' : 'Pick at least 1 category'}
          </Button>
        </div>
      </div>
    </Page>
  );
}
