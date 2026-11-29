import { Drama, Lightbulb, Tag, Users } from 'lucide-react';
import type { PlayerSecret } from '../../online/types';

interface Props {
  secret: PlayerSecret | null;
  /** A slim one-line version (voting screen). */
  compact?: boolean;
}

/** Your role for this game, always visible. */
export function RoleBanner({ secret, compact = false }: Props) {
  if (!secret) {
    return (
      <div className="im-card-night px-4 py-3 text-center font-bold text-white/70">Loading your role…</div>
    );
  }

  const isImp = secret.role === 'imposter';

  if (compact) {
    return (
      <div className="im-card-night px-4 py-2.5 flex items-center gap-2.5">
        {isImp ? (
          <>
            <Drama size={20} className="text-[#FF8FA3] flex-shrink-0" />
            <span className="font-display font-bold text-[#FF8FA3]">You are the impostor</span>
            {secret.hint && <span className="ml-auto truncate text-sm font-bold text-white/80">Hint: {secret.hint}</span>}
          </>
        ) : (
          <>
            <span className="text-sm font-bold text-white/70">Your word</span>
            <span className="font-display font-bold text-xl text-sun truncate">{secret.word}</span>
            {secret.categoryName && <span className="ml-auto truncate text-xs font-bold text-white/60">{secret.categoryName}</span>}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="relative pt-5">
      {/* Ribbon */}
      <div className="absolute top-0 inset-x-0 flex justify-center z-10">
        <span
          className={
            isImp
              ? 'inline-flex items-center gap-2 rounded-2xl px-4 py-2 font-display font-bold text-white shadow-float'
              : 'inline-flex items-center gap-2 rounded-2xl px-4 py-2 font-display font-bold text-brand-900 shadow-float'
          }
          style={{ background: isImp ? 'linear-gradient(180deg,#8A62FF,#4A1FB8)' : 'linear-gradient(180deg,#FFE070,#FFC21F)', border: '2px solid rgba(255,255,255,0.35)' }}
        >
          {isImp ? <><Drama size={20} /> YOU ARE THE IMPOSTOR</> : <>FIND THE IMPOSTOR</>}
        </span>
      </div>

      <div className="rounded-3xl bg-white/95 text-ink text-center px-5 pt-8 pb-5 shadow-float">
        {isImp ? (
          <>
            <p className="font-display font-semibold text-lg text-ink-soft">You don't know the word</p>
            <p className="font-display font-bold text-3xl sm:text-4xl text-brand-900 leading-tight">Blend in!</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {secret.hint && (
                <span className="inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 font-display font-bold text-sun-text" style={{ background: 'linear-gradient(180deg,#FFF2B8,#FFE07A)' }}>
                  <Lightbulb size={18} className="text-sun-edge" /> Hint: {secret.hint}
                </span>
              )}
              {secret.categoryName && (
                <span className="inline-flex items-center gap-1.5 rounded-2xl px-3 py-2 font-bold text-brand-800 bg-brand-100">
                  <Tag size={16} /> {secret.categoryName}
                </span>
              )}
              {secret.coImposterNames && secret.coImposterNames.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-2xl px-3 py-2 font-bold text-danger bg-danger-soft">
                  <Users size={16} /> With {secret.coImposterNames.join(', ')}
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="font-display font-semibold text-lg text-ink-soft">Secret Word:</p>
            <p className="font-display font-bold text-5xl sm:text-6xl text-brand-900 leading-tight break-words">{secret.word}</p>
            {secret.categoryName && (
              <span className="mt-2 inline-flex items-center gap-1.5 rounded-2xl px-3 py-1.5 font-bold text-brand-800 bg-brand-100">
                <Tag size={15} /> {secret.categoryName}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
