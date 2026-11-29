import type { GameState } from '../game/types';
import { Trophy, RotateCcw, Home } from 'lucide-react';
import { Page, Card, Button, Avatar, Confetti } from './ui/kit';
import { Mascot } from './ui/Mascot';

interface Props {
  state: GameState;
  onReplay: () => void;
  onHome: () => void;
  canReplay: boolean;
}

export function GameOverScreen({ state, onReplay, onHome, canReplay }: Props) {
  const civiliansWon = state.result === 'civilians';
  const imposters = state.players.filter((_, i) => state.roles[i]?.role === 'imposter');
  const names = imposters.map((p) => p.name).join(' & ');

  return (
    <Page className="h-dvh overflow-hidden">
      <Confetti pieces={civiliansWon ? 34 : 22} />
      <div className="flex-1 min-h-0 overflow-y-auto im-scroll px-5 sm:px-6 relative im-safe-top">
        <div className="max-w-5xl mx-auto min-h-full grid md:grid-cols-[0.9fr_1.1fr] items-center gap-2 md:gap-8 py-4">
          <div className="flex justify-center relative">
            <div className="absolute w-44 h-44 md:w-80 md:h-80 rounded-full bg-sun/30 blur-3xl" />
            {civiliansWon ? (
              <Trophy className="relative w-28 h-28 md:w-44 md:h-44 text-sun-deep anim-stamp drop-shadow-[0_10px_20px_rgba(217,154,0,0.45)]" fill="#FFD84D" strokeWidth={1.4} />
            ) : (
              <Mascot mood="happy" className="relative w-32 h-36 md:w-72 md:h-80 animate-float" />
            )}
          </div>

          <div className="text-center md:text-left anim-rise">
            <h1 className="font-display font-bold text-5xl md:text-6xl text-brand-900">Game Over!</h1>
            <p className="mt-1 font-display font-semibold text-xl md:text-2xl text-ink">
              The Impostor{imposters.length > 1 ? 's were' : ' was'}: <span className="text-brand-600">{names}</span>
            </p>
            <span className={civiliansWon ? 'mt-3 im-chip !bg-ok-soft !text-ok' : 'mt-3 im-chip !bg-danger-soft !text-danger'}>
              {civiliansWon ? 'Players win — impostors unmasked!' : imposters.length > 1 ? 'Impostors win — they stayed hidden!' : 'Impostor wins — stayed hidden!'}
            </span>

            <Card className="mt-4 p-4 text-left">
              <div className="grid grid-cols-2 gap-3">
                <div className="im-tile p-3 text-center">
                  <p className="im-label">Secret word</p>
                  <p className="font-display font-bold text-2xl text-brand-900 break-words">{state.secretWord}</p>
                </div>
                <div className="im-tile p-3 text-center">
                  <p className="im-label">Category</p>
                  <p className="font-display font-semibold text-lg text-ink break-words">{state.settings.categoryName}</p>
                </div>
              </div>
              <ul className="mt-3 flex flex-wrap gap-2">
                {imposters.map((p) => (
                  <li key={p.name} className="inline-flex items-center gap-2 rounded-full bg-danger-soft pl-1 pr-3 py-1">
                    <Avatar name={p.name} size={26} />
                    <span className="font-bold text-danger">{p.name}</span>
                    <span className="text-[10px] font-extrabold text-danger/70">IMPOSTOR</span>
                  </li>
                ))}
              </ul>
            </Card>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button variant="violet" size="lg" onClick={onReplay} disabled={!canReplay}>
                <RotateCcw size={19} /> Play Again
              </Button>
              <Button variant="white" size="lg" onClick={onHome}>
                <Home size={19} /> Back Home
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Page>
  );
}
