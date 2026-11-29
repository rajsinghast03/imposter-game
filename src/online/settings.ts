import type { OnlineSettings } from './types';

const KEY = 'imposter_online_settings';

/** Host's last-used online settings, so a new room starts the way they like it. */
export function loadOnlineSettings(): OnlineSettings | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as OnlineSettings) : null;
  } catch {
    return null;
  }
}

export function saveOnlineSettings(settings: OnlineSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // storage blocked
  }
}
