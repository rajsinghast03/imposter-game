// Background music: turns a pasted YouTube / Spotify link into an embeddable
// player URL. Both embeds are free; nothing here needs an API key.
//   YouTube: any video, live stream, Short, playlist or music.youtube.com link.
//   Spotify: track / album / playlist / episode / show. Full songs play if the
//            listener is logged in to Spotify in this browser, else 30s previews.

export type MusicKind = 'youtube' | 'spotify';

export interface MusicSource {
  kind: MusicKind;
  embedUrl: string;
  label: string;
}

/**
 * Free 24/7 live radios (Lofi Girl's official YouTube streams). Lofi Girl
 * occasionally restarts a stream with a new id; if a preset shows "Video
 * unavailable", grab the new id from youtube.com/@LofiGirl/streams.
 */
export const MUSIC_PRESETS: MusicSource[] = [
  { kind: 'youtube', label: '☕ Lofi hip hop radio', embedUrl: youtubeEmbed('rFZHOHl-L8A') },
  { kind: 'youtube', label: '🌅 Lofi house radio', embedUrl: youtubeEmbed('3PFJ9SETS4M') },
  { kind: 'youtube', label: '🌆 Synthwave radio', embedUrl: youtubeEmbed('4xDzrJKXOOY') },
];

function youtubeEmbed(videoId: string | null, listId?: string | null): string {
  const params = new URLSearchParams({ autoplay: '1', rel: '0', playsinline: '1' });
  if (listId) params.set('list', listId);
  if (videoId && !listId) {
    params.set('loop', '1');
    params.set('playlist', videoId); // YouTube needs this for a single video to loop
  }
  const path = videoId ?? 'videoseries';
  return `https://www.youtube.com/embed/${path}?${params}`;
}

const YT_ID = /^[\w-]{11}$/;

export function parseMusicLink(input: string): MusicSource | null {
  let url: URL;
  try {
    url = new URL(input.trim().startsWith('http') ? input.trim() : `https://${input.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, '');

  if (host === 'youtu.be' || host.endsWith('youtube.com') || host === 'youtube-nocookie.com') {
    const list = url.searchParams.get('list');
    let id: string | null = null;
    if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
    else if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const m = url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/);
      if (m) id = m[1];
    }
    if (id && !YT_ID.test(id)) id = null;
    if (!id && !list) return null;
    return {
      kind: 'youtube',
      embedUrl: youtubeEmbed(id, list),
      label: list ? 'YouTube playlist' : 'YouTube',
    };
  }

  if (host === 'open.spotify.com') {
    // /track/ID, /intl-xx/track/ID, /embed/playlist/ID …
    const m = url.pathname.match(/\/(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{22})/);
    if (!m) return null;
    const [, type, id] = m;
    return {
      kind: 'spotify',
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator`,
      label: `Spotify ${type}`,
    };
  }

  return null;
}
