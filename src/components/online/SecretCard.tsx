import { useState } from 'react';
import { Eye, EyeOff, UserX } from 'lucide-react';
import type { PlayerSecret } from '../../online/types';
import { S } from '../../online/style';

interface Props {
  secret: PlayerSecret | null;
}

/** Your role for this game. Hidden by default in case your screen is visible on a call. */
export function SecretCard({ secret }: Props) {
  const [shown, setShown] = useState(false);
  const isImposter = secret?.role === 'imposter';

  return (
    <button
      onClick={() => setShown((v) => !v)}
      className="w-full rounded-2xl px-4 py-3 text-left btn-press"
      style={{
        background: S.card,
        border: `1px solid ${shown && isImposter ? 'rgba(239,68,68,0.35)' : 'rgba(245,213,71,0.25)'}`,
      }}
    >
      <div className="flex items-center gap-2">
        <span style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.1em' }}>
          {shown ? 'TAP TO HIDE' : 'TAP TO SEE YOUR ROLE'}
        </span>
        <span className="ml-auto" style={{ color: S.dim }}>
          {shown ? <EyeOff size={15} /> : <Eye size={15} />}
        </span>
      </div>

      {shown && (
        <div className="mt-2 animate-fade-in">
          {!secret ? (
            <p style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>LOADING…</p>
          ) : isImposter ? (
            <>
              <div className="flex items-center gap-2">
                <UserX size={20} style={{ color: S.red }} />
                <span style={{ color: S.red, fontFamily: S.anton, fontSize: '24px', letterSpacing: '0.04em' }}>
                  YOU ARE THE IMPOSTOR
                </span>
              </div>
              <div className="mt-1 space-y-0.5" style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>
                {secret.categoryName && <p>CATEGORY: <span style={{ color: S.ink }}>{secret.categoryName}</span></p>}
                {secret.hint && <p>HINT: <span style={{ color: S.ink }}>{secret.hint}</span></p>}
                {secret.coImposterNames && secret.coImposterNames.length > 0 && (
                  <p>PARTNER: <span style={{ color: S.ink }}>{secret.coImposterNames.join(', ')}</span></p>
                )}
                <p style={{ color: S.fade }}>BLEND IN. DON'T GET CAUGHT.</p>
              </div>
            </>
          ) : (
            <>
              <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.1em' }}>
                THE SECRET WORD{secret.categoryName ? ` · ${secret.categoryName.toUpperCase()}` : ''}
              </p>
              <p className="text-lemon-glow" style={{ fontFamily: S.anton, fontSize: '32px', letterSpacing: '0.03em' }}>
                {secret.word}
              </p>
            </>
          )}
        </div>
      )}
    </button>
  );
}
