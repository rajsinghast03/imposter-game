import { useState } from 'react';
import { Music, X, ChevronDown, Settings2, Square, Play } from 'lucide-react';
import { MUSIC_PRESETS, parseMusicLink, type MusicSource } from '../lib/music';
import { Button } from './ui/kit';

const LAST_KEY = 'imposter_music_last';

function loadLast(): MusicSource | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    return raw ? (JSON.parse(raw) as MusicSource) : null;
  } catch {
    return null;
  }
}

/**
 * Floating background-music player, mounted once in App (outside the routes)
 * so music keeps playing while you move between screens. Plays on this device
 * only. "Hide" shrinks it to the 🎵 bubble so it doesn't cover game buttons;
 * the iframe stays mounted (just moved off-screen), so the music keeps going.
 */
export function MusicPlayer() {
  const [source, setSource] = useState<MusicSource | null>(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [last, setLast] = useState<MusicSource | null>(loadLast);

  function play(next: MusicSource) {
    setSource(next);
    setLast(next);
    setError('');
    setOpen(false);
    setHidden(false);
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify(next));
    } catch {
      /* private mode: just don't remember it */
    }
  }

  function playLink() {
    const parsed = parseMusicLink(link);
    if (!parsed) {
      setError('Paste a YouTube or Spotify link (song, playlist, album or live).');
      return;
    }
    setLink('');
    play(parsed);
  }

  const iframeSize =
    source?.kind === 'spotify' ? 'w-[260px] h-[80px] rounded-xl' : 'w-[200px] h-[113px] rounded-lg';

  return (
    <div
      className="fixed z-40 left-3 flex flex-col items-start gap-2 pointer-events-none"
      // Sits above the sticky full-width buttons at the bottom of Setup/Game screens.
      style={{ bottom: 'calc(max(env(safe-area-inset-bottom), 16px) + 84px)' }}
    >
      {open && (
        <div
          className="im-card p-4 w-[min(320px,calc(100vw-24px))] animate-slide-up pointer-events-auto"
          style={{ background: 'rgba(255,255,255,0.97)' }}
        >
          <div className="flex items-center mb-3">
            <h2 className="font-display font-bold text-ink text-lg flex items-center gap-2">
              <Music size={18} /> Background music
            </h2>
            <button
              onClick={() => setOpen(false)}
              className="ml-auto p-1.5 rounded-lg text-ink-soft hover:bg-brand-50"
              aria-label="Close music panel"
            >
              <X size={18} />
            </button>
          </div>

          <p className="im-label mb-2">Free radio</p>
          <div className="flex flex-col gap-2 mb-4">
            {MUSIC_PRESETS.map((p) => (
              <Button
                key={p.embedUrl}
                variant={source?.embedUrl === p.embedUrl ? 'violet' : 'white'}
                size="sm"
                block
                onClick={() => play(p)}
              >
                {p.label}
              </Button>
            ))}
            {last && !MUSIC_PRESETS.some((p) => p.embedUrl === last.embedUrl) && (
              <Button
                variant={source?.embedUrl === last.embedUrl ? 'violet' : 'white'}
                size="sm"
                block
                onClick={() => play(last)}
              >
                ↺ Last played ({last.label})
              </Button>
            )}
          </div>

          <p className="im-label mb-2">Your own song or playlist</p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              playLink();
            }}
          >
            <input
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setError('');
              }}
              placeholder="YouTube or Spotify link"
              inputMode="url"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-brand-200 bg-white text-ink text-sm focus:outline-none focus:ring-2 focus:ring-brand-400"
            />
            <Button type="submit" variant="sun" size="sm" aria-label="Play link">
              <Play size={16} />
            </Button>
          </form>
          {error && <p className="text-danger text-xs font-bold mt-2">{error}</p>}
          <p className="text-ink-faint text-xs mt-3">
            Plays on this device only. Spotify plays full songs if you're logged in to Spotify in
            this browser, otherwise 30-second previews.
          </p>
        </div>
      )}

      {source ? (
        <div
          className={
            hidden
              ? 'fixed -left-[10000px] top-0' /* off-screen, still playing */
              : 'im-card p-1.5 flex items-end gap-1.5 pointer-events-auto'
          }
          style={hidden ? undefined : { background: 'rgba(255,255,255,0.95)' }}
          aria-hidden={hidden}
        >
          <iframe
            key={source.embedUrl}
            src={source.embedUrl}
            title={source.label}
            className={`${iframeSize} border-0 block`}
            allow="autoplay; encrypted-media; clipboard-write; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
          />
          <div className="flex flex-col gap-1">
            <button
              onClick={() => setOpen((v) => !v)}
              className="p-2 rounded-lg text-ink-soft hover:bg-brand-50"
              aria-label="Change music"
              title="Change music"
            >
              <Settings2 size={16} />
            </button>
            <button
              onClick={() => {
                setHidden(true);
                setOpen(false);
              }}
              className="p-2 rounded-lg text-ink-soft hover:bg-brand-50"
              aria-label="Hide player"
              title="Hide (music keeps playing)"
            >
              <ChevronDown size={16} />
            </button>
            <button
              onClick={() => {
                setSource(null);
                setOpen(false);
              }}
              className="p-2 rounded-lg text-danger hover:bg-danger-soft"
              aria-label="Stop music"
              title="Stop music"
            >
              <Square size={16} />
            </button>
          </div>
        </div>
      ) : null}

      {(!source || hidden) && !open && (
        <button
          onClick={() => (source ? setHidden(false) : setOpen(true))}
          className={`pointer-events-auto w-11 h-11 rounded-full border border-white shadow-float flex items-center justify-center hover:scale-105 transition-transform ${
            source ? 'bg-brand-500 text-white animate-pulse-slow' : 'bg-white/90 text-brand-600'
          }`}
          aria-label={source ? 'Show music player' : 'Background music'}
          title={source ? 'Music playing: tap to show' : 'Background music'}
        >
          <Music size={20} />
        </button>
      )}
    </div>
  );
}
