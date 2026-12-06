// YouTube search — the only part of the music player that needs a key.
// Uses the free YouTube Data API v3 (10,000 units/day; ~100 searches/day).
// Create a key at console.cloud.google.com, enable "YouTube Data API v3",
// restrict it to *your domains* (Vercel URL + localhost) under
// "HTTP referrers", then set VITE_YOUTUBE_API_CONFIG (see README). Never commit it.
//
// Naming: Vercel warns about env vars that combine a public prefix (VITE_) with
// a sensitive keyword (KEY/SECRET/TOKEN/…) because those ship to the browser.
// This one is *meant* to be public — a quota-capped, referrer-restricted
// browser key, exactly like the Firebase config — so it's named _CONFIG to
// declare that intent. The value still ships in the JS bundle; a truly private
// secret must never carry a VITE_ prefix. (Old _KEY name read as a fallback
// in case it was already configured that way.)

export const YOUTUBE_API_CONFIG: string | undefined =
  import.meta.env.VITE_YOUTUBE_API_CONFIG ?? import.meta.env.VITE_YOUTUBE_API_KEY;

export interface YouTubeHit {
  videoId: string;
  title: string;
  channel: string;
  thumb: string;
}

/** No-key and quota states are shown with their own message in the player. */
export class YouTubeSearchError extends Error {
  readonly code: 'no-key' | 'quota' | 'failed';
  constructor(code: 'no-key' | 'quota' | 'failed', message: string) {
    super(message);
    this.code = code;
  }
}

interface RawSearchResponse {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelTitle?: string;
      thumbnails?: Record<string, { url?: string }>;
    };
  }>;
  error?: {
    message?: string;
    errors?: Array<{ reason?: string }>;
  };
}

function decodeEntities(value: string): string {
  // YouTube titles come HTML-escaped ("Kesariya &#39;Arijit…&#39;").
  const el = document.createElement('textarea');
  el.innerHTML = value;
  return el.value;
}

export async function searchYouTube(rawQuery: string): Promise<YouTubeHit[]> {
  const q = rawQuery.trim();
  if (!q) return [];
  if (!YOUTUBE_API_CONFIG) throw new YouTubeSearchError('no-key', 'VITE_YOUTUBE_API_CONFIG is not set');

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoEmbeddable', 'true'); // skip videos that refuse to embed
  url.searchParams.set('maxResults', '8');
  url.searchParams.set('q', q);
  url.searchParams.set('key', YOUTUBE_API_CONFIG);

  const res = await fetch(url);
  const body = (await res.json().catch(() => ({}))) as RawSearchResponse;

  if (!res.ok) {
    const reason = body.error?.errors?.[0]?.reason ?? '';
    if (reason.includes('quotaExceeded') || reason.includes('dailyLimitExceeded') || res.status === 403) {
      throw new YouTubeSearchError('quota', 'Daily YouTube search quota used up');
    }
    throw new YouTubeSearchError('failed', body.error?.message ?? `HTTP ${res.status}`);
  }

  return (body.items ?? [])
    .filter((item) => item.id?.videoId && item.snippet?.title)
    .map((item) => {
      const t = item.snippet!.thumbnails ?? {};
      return {
        videoId: item.id!.videoId!,
        title: decodeEntities(item.snippet!.title!),
        channel: decodeEntities(item.snippet!.channelTitle ?? ''),
        thumb: t.medium?.url ?? t.default?.url ?? '',
      };
    });
}
