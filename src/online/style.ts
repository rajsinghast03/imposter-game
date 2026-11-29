// Shared palette for the online screens (same tokens as the local game screens).
export const S = {
  bg: '#14141A',
  surface: '#1A1A22',
  card: '#1E1E28',
  border: 'rgba(245,213,71,0.10)',
  lemon: '#F5D547',
  ink: '#F5F2E8',
  dim: '#A09A88',
  fade: '#5C5848',
  red: '#f87171',
  green: '#4ade80',
  mono: 'JetBrains Mono, monospace' as const,
  anton: 'Anton, sans-serif' as const,
  bebas: 'Bebas Neue, sans-serif' as const,
  inter: 'Inter, sans-serif' as const,
};

export const sectionTitle = {
  fontFamily: S.bebas,
  color: S.lemon,
  letterSpacing: '0.08em',
  fontSize: '16px',
} as const;

export const inputStyle = {
  background: S.surface,
  border: `1px solid ${S.border}`,
  color: S.ink,
  fontFamily: S.inter,
  fontSize: '16px', // below 16px iOS Safari zooms the page on focus
} as const;

export const primaryBtn = (enabled: boolean) =>
  enabled
    ? { background: S.lemon, color: '#14141A', boxShadow: '0 4px 0 #C9AB22', fontFamily: S.anton, letterSpacing: '0.06em', fontSize: '18px' }
    : { background: S.surface, border: `1px solid ${S.border}`, color: S.fade, fontFamily: S.mono, fontSize: '13px' };

export const secondaryBtn = {
  background: S.surface,
  border: `1px solid ${S.border}`,
  color: S.dim,
  fontFamily: S.mono,
  fontSize: '13px',
  letterSpacing: '0.04em',
} as const;
