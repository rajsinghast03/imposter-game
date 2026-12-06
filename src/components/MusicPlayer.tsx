import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronDown, Loader2, Music, Play, Settings2, Square, Users, X } from 'lucide-react';
import { MUSIC_PRESETS, PARTY_PRESETS, parseMusicLink, youtubeEmbed, type MusicSource } from '../lib/music';
import { searchYouTube, YOUTUBE_API_CONFIG, YouTubeSearchError, type YouTubeHit } from '../lib/youtube';
import { OFFLINE } from '../lib/firebase';
import { normalizeCode, setRoomMusic, subscribeRoom } from '../online/roomRepo';
import { joinableMusicSource, musicKey, type RoomMusic } from '../online/types';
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

/** Where the synced room music lives while the music panel renders. */
interface RoomMusicSnapshot {
  code: string;
  music: RoomMusic | null;
  hostUid: string;
  isMember: boolean;
  myName: string;
}

interface Props {
  uid: string;
}

/**
 * Floating background-music player, mounted once in App (outside the routes)
 * so music keeps playing while you move between screens. Plays on this device
 * only — except in an online room: the host's pick is written to the room doc
 * and everyone gets a join card that starts the video at the right spot.
 * "Hide" shrinks it to the 🎵 bubble so it doesn't cover game buttons; the
 * iframe stays mounted (just moved off-screen), so the music keeps going.
 */
export function MusicPlayer({ uid }: Props) {
  const [source, setSource] = useState<MusicSource | null>(null); // device-only pick
  const [joined, setJoined] = useState<{ key: string; source: MusicSource } | null>(null); // joined room music
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<YouTubeHit[] | null>(null);
  const [last, setLast] = useState<MusicSource | null>(loadLast);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [roomSnap, setRoomSnap] = useState<RoomMusicSnapshot | null>(null);

  // ---- what online room (if any) are we in ------------------------------
  const location = useLocation();
  const pathCode = OFFLINE ? null : (location.pathname.match(/^\/room\/([^/?#]+)/)?.[1] ?? null);
  const roomCode = pathCode ? normalizeCode(pathCode) : null;

  useEffect(() => {
    // (No reset when roomCode goes null: the `room` derivation below guards
    // staleness by comparing codes, and a lingering snapshot makes returning
    // to the same room feel instant.)
    if (!roomCode) return;
    return subscribeRoom(
      roomCode,
      (room) => {
        if (!room) {
          setRoomSnap(null);
          return;
        }
        // Host ended the room music while we had joined it — end it here too.
        // (Leaving the room page is different: the music keeps playing then.)
        if (!room.music && room.players[uid]) setJoined(null);
        setRoomSnap({
          code: room.code,
          music: room.music ?? null,
          hostUid: room.hostUid,
          isMember: !!room.players[uid],
          myName: room.players[uid]?.name ?? '',
        });
      },
      () => setRoomSnap(null),
    );
  }, [roomCode, uid]);

  const room = roomSnap && roomSnap.code === roomCode ? roomSnap : null;
  const inRoom = !!room?.isMember;
  const isHost = !!room && room.hostUid === uid && inRoom;

  const playing = joined?.source ?? source;
  const currentKey = room?.music ? musicKey(room.music) : null;

  // The host's devices auto-join music this same host picked (their click is
  // the gesture that satisfies autoplay; everyone else taps "Join").
  const autoJoinedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!room?.music || !isHost || room.music.byId !== uid || !currentKey) return;
    if (autoJoinedRef.current === currentKey) return;
    autoJoinedRef.current = currentKey;
    setJoined({ key: currentKey, source: joinableMusicSource(room.music) });
    setSource(null);
    setHidden(false);
    setOpen(false);
    setError('');
  }, [room, isHost, uid, currentKey]);

  function joinMusic() {
    if (!room?.music) return;
    setJoined({ key: musicKey(room.music), source: joinableMusicSource(room.music) });
    setSource(null);
    setHidden(false);
    setOpen(false);
    setDismissedKey(null);
    setError('');
  }

  function rememberLast(next: MusicSource) {
    setLast(next);
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify(next));
    } catch {
      /* private mode: just don't remember it */
    }
  }

  function play(next: MusicSource) {
    setLink('');
    setError('');
    setResults(null);
    setOpen(false);
    setHidden(false);
    rememberLast(next);
    if (isHost && room) {
      // Broadcast: written to the room doc; this device auto-joins via the effect above.
      setRoomMusic(room.code, uid, room.myName, (room.music?.seq ?? 0) + 1, next).catch(() => {
        // Couldn't reach the room (offline?) — play on this device only.
        setJoined(null);
        setSource(next);
      });
    } else {
      setJoined(null);
      setSource(next);
    }
  }

  async function submit() {
    const value = link.trim();
    if (!value) return;
    const parsed = parseMusicLink(value);
    if (parsed) {
      play(parsed);
      return;
    }
    if (!YOUTUBE_API_CONFIG) {
      setError('Search needs a free YouTube API key — one-time setup, see the README.');
      return;
    }
    setSearching(true);
    setError('');
    try {
      const hits = await searchYouTube(value);
      setResults(hits);
      setLink('');
      if (hits.length === 0) setError('No videos found — try different words or paste a link.');
    } catch (e) {
      if (e instanceof YouTubeSearchError && e.code === 'quota') {
        setError('Daily search quota is used up — paste a YouTube link instead.');
      } else if (e instanceof YouTubeSearchError) {
        setError(`Search failed (${e.message}) — paste a YouTube link instead.`);
      } else {
        setError('Search failed — paste a YouTube link instead.');
      }
    } finally {
      setSearching(false);
    }
  }

  function stop() {
    const wasRoom = !!joined;
    setJoined(null);
    setSource(null);
    setOpen(false);
    if (wasRoom && isHost && room) {
      // Host's stop ends the music for the whole room.
      setRoomMusic(room.code, uid, room.myName, 0, null).catch(() => {
        /* already stopped locally; nothing else to do */
      });
    } else if (wasRoom && currentKey) {
      // Guests only stop it locally; the panel lets them rejoin.
      setDismissedKey(currentKey);
    }
  }

  // A joined YouTube source carries an extra &start=… param, so compare prefixes.
  function isActive(preset: MusicSource): boolean {
    if (!playing) return false;
    return playing.embedUrl === preset.embedUrl || playing.embedUrl.startsWith(preset.embedUrl);
  }

  const iframeSize =
    playing?.kind === 'spotify' ? 'w-[260px] h-[80px] rounded-xl' : 'w-[200px] h-[113px] rounded-lg';

  const showJoinCard =
    inRoom && !!currentKey && (!joined || joined.key !== currentKey) && dismissedKey !== currentKey;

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

          {inRoom && !!currentKey && !!room?.music && (!joined || joined.key !== currentKey) && (
            <div className="mb-4 p-2.5 rounded-xl bg-brand-50 border border-brand-100">
              <p className="im-label">👥 Room music · picked by {room.music.byName}</p>
              <p className="text-sm font-bold text-ink truncate">{room.music.label}</p>
              <Button variant="sun" size="sm" block className="mt-1.5" onClick={joinMusic}>
                <Play size={14} /> Join in sync
              </Button>
            </div>
          )}

          <p className="im-label mb-2">Free radio</p>
          <div className="flex flex-col gap-2 mb-3">
            {MUSIC_PRESETS.map((p) => (
              <Button key={p.embedUrl} variant={isActive(p) ? 'violet' : 'white'} size="sm" block onClick={() => play(p)}>
                {p.label}
              </Button>
            ))}
          </div>

          <p className="im-label mb-2">Game night</p>
          <div className="flex flex-col gap-2 mb-4">
            {PARTY_PRESETS.map((p) => (
              <Button key={p.embedUrl} variant={isActive(p) ? 'violet' : 'white'} size="sm" block onClick={() => play(p)}>
                {p.label}
              </Button>
            ))}
          </div>

          {last && !MUSIC_PRESETS.concat(PARTY_PRESETS).some((p) => isActive(p)) && (
            <Button variant={isActive(last) ? 'violet' : 'white'} size="sm" block className="mb-4" onClick={() => play(last)}>
              ↺ Last played ({last.label})
            </Button>
          )}

          <p className="im-label mb-2">Any song — search or paste a link</p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <input
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setError('');
              }}
              placeholder="Song name, or YouTube/Spotify link"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-brand-200 bg-white text-ink text-sm focus:outline-none focus:ring-2 focus:ring-brand-400"
            />
            <Button type="submit" variant="sun" size="sm" aria-label="Search or play link" disabled={searching}>
              {searching ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
            </Button>
          </form>
          {error && <p className="text-danger text-xs font-bold mt-2">{error}</p>}

          {results && results.length > 0 && (
            <div className="mt-3 max-h-64 overflow-y-auto flex flex-col gap-1">
              {results.map((hit) => (
                <button
                  key={hit.videoId}
                  onClick={() =>
                    play({
                      kind: 'youtube',
                      embedUrl: youtubeEmbed(hit.videoId),
                      label: hit.title,
                    })
                  }
                  className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-brand-50 text-left"
                >
                  {hit.thumb && (
                    <img
                      src={hit.thumb}
                      alt=""
                      loading="lazy"
                      className="w-16 h-9 object-cover rounded-md border border-brand-100 flex-none"
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-ink">{hit.title}</span>
                    <span className="block truncate text-xs font-semibold text-ink-soft">{hit.channel}</span>
                  </span>
                </button>
              ))}
            </div>
          )}

          <p className="text-ink-faint text-xs mt-3">
            {isHost
              ? '👥 Room mode: what you play (and stop) applies to everyone in the room.'
              : inRoom
                ? '👥 The host picks the room music. Anything you pick plays on this device only.'
                : 'Plays on this device only. Spotify plays full songs if you are logged in to Spotify in this browser, otherwise 30-second previews.'}
          </p>
        </div>
      )}

      {showJoinCard && room?.music && (
        <div
          className="im-card p-3 w-[min(320px,calc(100vw-24px))] pointer-events-auto animate-slide-up"
          style={{ background: 'rgba(255,255,255,0.97)' }}
          role="status"
        >
          <p className="im-label flex items-center gap-1.5">
            <Users size={13} className="flex-none" /> {room.music.byName} started room music
          </p>
          <p className="text-sm font-bold text-ink truncate mt-0.5">{room.music.label}</p>
          <div className="flex gap-2 mt-2">
            <div className="flex-1">
              <Button variant="sun" size="sm" block onClick={joinMusic}>
                <Play size={14} /> Join
              </Button>
            </div>
            <Button variant="white" size="sm" onClick={() => currentKey && setDismissedKey(currentKey)}>
              Not now
            </Button>
          </div>
        </div>
      )}

      {playing ? (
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
            key={playing.embedUrl}
            src={playing.embedUrl}
            title={playing.label}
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
            {joined && (
              <span className="im-label text-center leading-none" title="Synced room music">
                👥
              </span>
            )}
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
              onClick={stop}
              className="p-2 rounded-lg text-danger hover:bg-danger-soft"
              aria-label={isHost && joined ? 'Stop music for everyone' : 'Stop music'}
              title={isHost && joined ? 'Stop (ends it for the whole room)' : 'Stop music'}
            >
              <Square size={16} />
            </button>
          </div>
        </div>
      ) : null}

      {(!playing || hidden) && !open && !showJoinCard && (
        <button
          onClick={() => (playing ? setHidden(false) : setOpen(true))}
          className={`pointer-events-auto w-11 h-11 rounded-full border border-white shadow-float flex items-center justify-center hover:scale-105 transition-transform ${
            playing ? 'bg-brand-500 text-white animate-pulse-slow' : 'bg-white/90 text-brand-600'
          }`}
          aria-label={playing ? 'Show music player' : 'Background music'}
          title={playing ? 'Music playing: tap to show' : 'Background music'}
        >
          <Music size={20} />
        </button>
      )}
    </div>
  );
}
