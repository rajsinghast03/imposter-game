import { useEffect, useState } from 'react';
import { useNavigate, useBlocker } from 'react-router-dom';
import type { User } from 'firebase/auth';
import type { GameState, GameAction } from '../game/types';
import { RoleRevealCard } from '../components/RoleRevealCard';
import { DiscussionScreen } from '../components/DiscussionScreen';
import { GameOverScreen } from '../components/GameOverScreen';
import { recordGame } from '../lib/scoresRepo';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import { Page, Button } from '../components/ui/kit';
import { Mascot } from '../components/ui/Mascot';
import { Modal } from '../components/ui/Modal';
import { StartingPlayerPicker } from '../components/StartingPlayerPicker';
import { useCategories } from '../hooks/useCategories';
import { deal } from '../game/dealer';

interface Props {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  user: User;
}


export function GameScreen({ state, dispatch, user }: Props) {
  const navigate = useNavigate();
  const { official, custom } = useCategories(user);
  const [showExitWarning, setShowExitWarning] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  // Who opens the discussion. Re-picked at the start of every round (replay and
  // after each elimination) — a useState initializer alone only runs on mount,
  // which made the same player start every round.
  const [startingPlayerName, setStartingPlayerName] = useState(
    () => pickStarter(state.players.map((p) => p.name)),
  );

  const allCategories = [...official, ...custom];
  const pool = state.settings.categoryIds.length > 0
    ? allCategories.filter((c) => state.settings.categoryIds.includes(c.id))
    : allCategories;
  const canReplay = pool.length > 0 && state.players.length >= 3;

  const handleReplay = () => {
    if (!canReplay) return;
    const selectedCategory = pool[Math.floor(Math.random() * pool.length)];
    const maxImposters = Math.max(1, Math.floor((state.players.length - 1) / 2));
    const clampedCount = Math.min(state.settings.imposterCount, maxImposters);
    const playerNames = state.players.map((p) => p.name);
    const result = deal(
      playerNames,
      selectedCategory,
      clampedCount,
      state.settings.imposterSeesCategory,
      state.settings.imposterSeesHint,
      state.settings.impostersSeeEachOther,
    );
    setStartingPlayerName((prev) => pickStarter(playerNames, prev));
    dispatch({ type: 'SET_SETTINGS', settings: { categoryId: selectedCategory.id, categoryName: selectedCategory.name, imposterCount: clampedCount } });
    dispatch({ type: 'START_GAME', roles: result.roles, secretWord: result.secretWord, secretHint: result.secretHint });
  };

  const isActiveGame = state.phase === 'reveal' || state.phase === 'discussion' || state.phase === 'eliminated';

  const blocker = useBlocker(isActiveGame);

  useEffect(() => {
    if (blocker.state === 'blocked') {
      setShowExitWarning(true);
    }
  }, [blocker.state]);

  useEffect(() => {
    if (!isActiveGame) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isActiveGame]);

  useEffect(() => {
    if (state.phase === 'gameOver' && state.result && !user.isAnonymous) {
      const hostRole = state.roles[0]?.role ?? 'civilian';
      recordGame({
        uid: user.uid,
        displayName: user.displayName ?? 'Unknown',
        hostRole,
        result: state.result,
        categoryName: state.settings.categoryName,
        playerCount: state.players.length,
      }).catch(console.error);
    }
  }, [state.phase]);

  if (state.phase === 'setup') {
    navigate('/setup');
    return null;
  }

  const handleConfirmExit = () => {
    setShowExitWarning(false);
    dispatch({ type: 'RESET' });
    blocker.proceed?.();
  };

  const handleCancelExit = () => {
    setShowExitWarning(false);
    blocker.reset?.();
  };

  if (state.phase === 'reveal') {
    const player = state.players[state.revealIndex];
    const role = state.roles[state.revealIndex];
    const isLast = state.revealIndex === state.players.length - 1;

    return (
      <>
        <RoleRevealCard
          playerName={player.name}
          role={role}
          isLast={isLast}
          startingPlayerName={isLast ? startingPlayerName : undefined}
          onDone={() => {
            if (isLast) {
              setShowPicker(true);
            } else {
              dispatch({ type: 'NEXT_REVEAL' });
            }
          }}
        />
        {showPicker && (
          <StartingPlayerPicker
            players={state.players.map((p) => p.name)}
            winner={startingPlayerName}
            onDone={() => {
              setShowPicker(false);
              dispatch({ type: 'NEXT_REVEAL' });
            }}
          />
        )}
        {showExitWarning && <ExitWarningModal onConfirm={handleConfirmExit} onCancel={handleCancelExit} />}
      </>
    );
  }

  if (state.phase === 'eliminated') {
    const idx = state.pendingElimination!;
    const player = state.players[idx];
    const wasImposter = state.roles[idx]?.role === 'imposter';

    const continueGame = () => {
      // Next discussion round: pick a new starter among survivors
      // (excluding the player just voted out).
      const survivors = state.players
        .filter((p, i) => p.isAlive && i !== idx)
        .map((p) => p.name);
      setStartingPlayerName((prev) => pickStarter(survivors, prev));
      dispatch({ type: 'ACK_ELIMINATION' });
    };

    return (
      <>
        <Page tone="night" className="items-center justify-center px-6 text-center overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: `radial-gradient(circle at 50% 38%, ${wasImposter ? 'rgba(74,222,128,0.30)' : 'rgba(244,63,94,0.30)'} 0%, transparent 60%)` }}
          />
          <Mascot mood={wasImposter ? 'shocked' : 'sly'} className="relative w-40 h-44 animate-bounce-in" />
          <span className={wasImposter
            ? 'relative mt-2 inline-flex rounded-full px-5 py-2 font-display font-bold text-lg bg-ok text-white shadow-float anim-stamp'
            : 'relative mt-2 inline-flex rounded-full px-5 py-2 font-display font-bold text-lg bg-danger text-white shadow-float anim-stamp'}
          >
            {wasImposter ? 'Impostor found!' : 'Innocent!'}
          </span>
          <h2 className="relative mt-4 font-display font-bold text-6xl text-white break-words max-w-full">{player.name}</h2>
          <p className="relative mt-1 font-display font-semibold text-xl text-white/85">
            {wasImposter ? 'was hiding among you!' : 'was not the impostor'}
          </p>
          <Button variant="sun" size="lg" className="relative mt-10 px-12" onClick={continueGame}>
            Continue <ArrowRight size={20} />
          </Button>
        </Page>
        {showExitWarning && <ExitWarningModal onConfirm={handleConfirmExit} onCancel={handleCancelExit} />}
      </>
    );
  }

  if (state.phase === 'discussion') {
    return (
      <>
        <DiscussionScreen
          state={state}
          startingPlayerName={startingPlayerName}
          onEliminate={(idx) => dispatch({ type: 'MARK_ELIMINATED', playerIndex: idx })}
        />
        {showExitWarning && <ExitWarningModal onConfirm={handleConfirmExit} onCancel={handleCancelExit} />}
      </>
    );
  }

  if (state.phase === 'gameOver') {
    return (
      <GameOverScreen
        state={state}
        onReplay={handleReplay}
        canReplay={canReplay}
        onHome={() => { dispatch({ type: 'RESET' }); navigate('/'); }}
      />
    );
  }

  return null;
}

/** Random player name, avoiding `previous` when anyone else is available. */
function pickStarter(names: string[], previous?: string): string {
  const candidates = names.length > 1 ? names.filter((n) => n !== previous) : names;
  return candidates[Math.floor(Math.random() * candidates.length)] ?? '';
}

function ExitWarningModal({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal open onClose={onCancel}>
      <div className="text-center mb-5">
        <span className="w-16 h-16 rounded-2xl bg-sun/30 text-sun-edge flex items-center justify-center mx-auto mb-3"><AlertTriangle size={30} /></span>
        <h2 className="font-display font-bold text-2xl text-ink">End the game?</h2>
        <p className="font-semibold text-ink-soft">The game is still in progress. All progress will be lost.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="white" onClick={onCancel}>Keep playing</Button>
        <Button variant="danger" onClick={onConfirm}>End game</Button>
      </div>
    </Modal>
  );
}
