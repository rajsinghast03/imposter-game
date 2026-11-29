/**
 * The Impostor mascot: a shadowy detective in a purple fedora and trench coat.
 * Pure SVG (scales crisply, no image assets).
 */
type Mood = 'sly' | 'happy' | 'shocked';

interface Props {
  mood?: Mood;
  className?: string;
  /** Only the head + hat (for small spots). */
  bust?: boolean;
}

export function Mascot({ mood = 'sly', className, bust = false }: Props) {
  return (
    <svg
      viewBox={bust ? '20 0 160 150' : '0 0 200 230'}
      className={className}
      role="img"
      aria-label="Impostor detective mascot"
    >
      <defs>
        <linearGradient id="m-coat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5A30D0" />
          <stop offset="1" stopColor="#2E1478" />
        </linearGradient>
        <linearGradient id="m-hat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8A62FF" />
          <stop offset="1" stopColor="#5B2DD6" />
        </linearGradient>
        <radialGradient id="m-face" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#2A1660" />
          <stop offset="1" stopColor="#150A38" />
        </radialGradient>
      </defs>

      {/* Coat */}
      {!bust && (
        <g>
          <path d="M28 230 C30 180 52 150 100 146 C148 150 170 180 172 230 Z" fill="url(#m-coat)" />
          {/* Collar flaps */}
          <path d="M100 150 L66 140 L74 186 Z" fill="#6C3CE9" />
          <path d="M100 150 L134 140 L126 186 Z" fill="#6C3CE9" />
          <path d="M100 150 L84 196 L100 230 L116 196 Z" fill="#241066" />
          <circle cx="92" cy="206" r="3" fill="#8A62FF" />
          <circle cx="92" cy="220" r="3" fill="#8A62FF" />
        </g>
      )}

      {/* Head */}
      <ellipse cx="100" cy="104" rx="46" ry="48" fill="url(#m-face)" />

      {/* Eyes */}
      {mood === 'sly' && (
        <g className="im-blink">
          <path d="M68 104 Q80 92 94 100 Q86 114 72 112 Z" fill="#FFFFFF" />
          <path d="M132 104 Q120 92 106 100 Q114 114 128 112 Z" fill="#FFFFFF" />
          <circle cx="84" cy="105" r="4" fill="#150A38" />
          <circle cx="116" cy="105" r="4" fill="#150A38" />
        </g>
      )}
      {mood === 'happy' && (
        <g fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round">
          <path d="M70 106 Q81 94 92 106" />
          <path d="M108 106 Q119 94 130 106" />
          <path d="M86 126 Q100 138 114 126" strokeWidth="5" />
        </g>
      )}
      {mood === 'shocked' && (
        <g>
          <ellipse cx="81" cy="104" rx="11" ry="13" fill="#FFFFFF" />
          <ellipse cx="119" cy="104" rx="11" ry="13" fill="#FFFFFF" />
          <circle cx="81" cy="106" r="4.5" fill="#150A38" />
          <circle cx="119" cy="106" r="4.5" fill="#150A38" />
          <ellipse cx="100" cy="132" rx="6" ry="7" fill="#FFFFFF" opacity="0.9" />
        </g>
      )}

      {/* Hat */}
      <g className="im-hat-tip">
        <ellipse cx="100" cy="70" rx="80" ry="15" fill="#4A1FB8" />
        <path d="M54 68 C54 40 66 18 100 18 C134 18 146 40 146 68 Z" fill="url(#m-hat)" />
        <path d="M78 22 C88 30 112 30 122 22" stroke="#4A1FB8" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M55 56 C80 64 120 64 145 56 L146 68 C120 76 80 76 54 68 Z" fill="#24106B" />
        <path d="M66 40 C70 30 78 25 88 23" stroke="#B8A2FF" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.7" />
      </g>
    </svg>
  );
}

/** Small hat + eyes mark used next to the wordmark. */
export function HatMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
      <ellipse cx="32" cy="36" rx="17" ry="11" fill="#1F0E52" />
      <path d="M22 37 Q27 32 31 36 Q27 40 23 39 Z" fill="#FFFFFF" />
      <path d="M42 37 Q37 32 33 36 Q37 40 41 39 Z" fill="#FFFFFF" />
      <ellipse cx="32" cy="24" rx="30" ry="6.5" fill="#4A1FB8" />
      <path d="M15 23 C15 11 21 3 32 3 C43 3 49 11 49 23 Z" fill="#6C3CE9" />
      <path d="M15 18 C25 21 39 21 49 18 L49 23 C39 26 25 26 15 23 Z" fill="#24106B" />
    </svg>
  );
}
