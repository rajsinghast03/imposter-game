import { useState } from 'react';
import type { PlayerRole } from '../game/types';
import { Eye, Drama, Shuffle, ArrowRight, Users, Lightbulb, Tag, Smartphone } from 'lucide-react';
import { Page, Button } from './ui/kit';
import { Mascot } from './ui/Mascot';

interface Props {
  playerName: string;
  role: PlayerRole;
  isLast: boolean;
  startingPlayerName?: string;
  onDone: () => void;
}

export function RoleRevealCard({ playerName, role, isLast, startingPlayerName, onDone }: Props) {
  const [revealed, setRevealed] = useState(false);
  const isImp = role.role === 'imposter';

  const handleHide = () => {
    setRevealed(false);
    onDone();
  };

  return (
    <Page tone="night" className="items-center justify-between px-5 im-safe-top im-safe-bottom">
      <div className="text-center pt-4 anim-rise">
        <p className="inline-flex items-center gap-1.5 text-sm font-bold text-white/70"><Smartphone size={15} /> Pass the phone to</p>
        <h1 className="font-display font-bold text-5xl text-white mt-1 break-words">{playerName}</h1>
        {isLast && startingPlayerName && (
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1.5 text-sm font-bold text-white/90">
            <Shuffle size={14} className="text-sun" /> {startingPlayerName} starts the discussion
          </p>
        )}
      </div>

      <div className="w-full max-w-sm">
        {!revealed ? (
          <button
            onClick={() => setRevealed(true)}
            className="w-full rounded-[2rem] border-2 border-dashed border-white/30 bg-white/5 hover:bg-white/10 py-10 flex flex-col items-center gap-3 transition active:scale-[0.98] anim-rise"
          >
            <Mascot bust className="w-24 h-24" />
            <span className="inline-flex items-center gap-2 font-display font-bold text-2xl text-white"><Eye size={22} /> Tap to reveal</span>
            <span className="text-sm font-bold text-white/60">Make sure nobody else is looking!</span>
          </button>
        ) : (
          <div className="relative pt-5 animate-bounce-in">
            <div className="absolute top-0 inset-x-0 flex justify-center z-10">
              <span
                className={isImp ? 'inline-flex items-center gap-2 rounded-2xl px-4 py-2 font-display font-bold text-white shadow-float' : 'inline-flex items-center gap-2 rounded-2xl px-4 py-2 font-display font-bold text-brand-900 shadow-float'}
                style={{ background: isImp ? 'linear-gradient(180deg,#8A62FF,#4A1FB8)' : 'linear-gradient(180deg,#FFE070,#FFC21F)', border: '2px solid rgba(255,255,255,0.35)' }}
              >
                {isImp ? <><Drama size={20} /> YOU ARE THE IMPOSTOR</> : 'YOU ARE NOT THE IMPOSTOR'}
              </span>
            </div>
            <div className="rounded-3xl bg-white/95 text-ink text-center px-5 pt-9 pb-6 shadow-float">
              {isImp ? (
                <>
                  <p className="font-display font-bold text-3xl text-brand-900">Blend in!</p>
                  <p className="font-semibold text-ink-soft">You don't know the word. Don't get caught.</p>
                  <div className="mt-3 flex flex-col items-center gap-2">
                    {role.hint && (
                      <span className="inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 font-display font-bold text-lg text-sun-text" style={{ background: 'linear-gradient(180deg,#FFF2B8,#FFE07A)' }}>
                        <Lightbulb size={18} className="text-sun-edge" /> Hint: {role.hint}
                      </span>
                    )}
                    {role.categoryName && (
                      <span className="inline-flex items-center gap-1.5 rounded-2xl px-3 py-1.5 font-bold text-brand-800 bg-brand-100"><Tag size={15} /> {role.categoryName}</span>
                    )}
                    {role.coImposterNames && role.coImposterNames.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-2xl px-3 py-1.5 font-bold text-danger bg-danger-soft"><Users size={15} /> With {role.coImposterNames.join(', ')}</span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="font-display font-semibold text-lg text-ink-soft">Secret Word:</p>
                  <p className="font-display font-bold text-5xl text-brand-900 leading-tight break-words">{role.word}</p>
                  {role.categoryName && (
                    <span className="mt-2 inline-flex items-center gap-1.5 rounded-2xl px-3 py-1.5 font-bold text-brand-800 bg-brand-100"><Tag size={15} /> {role.categoryName}</span>
                  )}
                  <p className="mt-3 text-sm font-bold text-ink-faint">Find the impostor — don't say the word!</p>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="w-full max-w-sm pb-2">
        {revealed ? (
          <Button variant="sun" size="lg" block onClick={handleHide}>
            {isLast ? <>Start Discussion <ArrowRight size={20} /></> : <>Done — pass the phone <ArrowRight size={18} /></>}
          </Button>
        ) : (
          <p className="text-center text-sm font-bold text-white/50">Only {playerName} should look</p>
        )}
      </div>
    </Page>
  );
}
