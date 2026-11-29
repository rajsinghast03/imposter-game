import { UserX } from 'lucide-react';
import type { PlayerSecret } from '../../online/types';
import { S } from '../../online/style';

interface Props {
  secret: PlayerSecret | null;
  compact?: boolean;
}

/** Your role for this game, always visible. */
export function RoleBanner({ secret, compact = false }: Props) {
  if (!secret) {
    return (
      <div className="rounded-2xl px-4 py-3" style={{ background: S.card, border: `1px solid ${S.border}` }}>
        <p style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>LOADING YOUR ROLE…</p>
      </div>
    );
  }

  if (secret.role === 'imposter') {
    const extras = [
      secret.categoryName && ['CATEGORY', secret.categoryName],
      secret.hint && ['HINT', secret.hint],
      secret.coImposterNames?.length && ['PARTNER', secret.coImposterNames.join(', ')],
    ].filter(Boolean) as [string, string][];
    return (
      <div
        className="rounded-2xl px-4 py-2.5 flex items-center gap-3"
        style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.35)' }}
      >
        <UserX size={compact ? 22 : 28} style={{ color: S.red }} className="flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <p style={{ color: S.red, fontFamily: S.anton, fontSize: compact ? '18px' : '22px', letterSpacing: '0.04em', lineHeight: 1.1 }}>
            YOU ARE THE IMPOSTOR
          </p>
          {extras.length > 0 ? (
            <p className="truncate" style={{ color: S.dim, fontFamily: S.mono, fontSize: '11px' }}>
              {extras.map(([k, v], i) => (
                <span key={k}>{i > 0 && ' · '}{k}: <span style={{ color: S.ink }}>{v}</span></span>
              ))}
            </p>
          ) : (
            <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '11px' }}>NO CLUES — BLEND IN!</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl px-4 py-2.5 flex items-baseline gap-3"
      style={{ background: S.card, border: '1px solid rgba(245,213,71,0.30)' }}
    >
      <div className="min-w-0 flex-1">
        <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.1em' }}>
          SECRET WORD{secret.categoryName ? ` · ${secret.categoryName.toUpperCase()}` : ''}
        </p>
        <p className="text-lemon-glow truncate" style={{ fontFamily: S.anton, fontSize: compact ? '22px' : '28px', letterSpacing: '0.03em', lineHeight: 1.15 }}>
          {secret.word}
        </p>
      </div>
    </div>
  );
}
