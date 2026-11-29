import type { OnlineSettings } from './types';

// v2: hint-word default changed to ON; a fresh key drops settings saved under the old OFF default.
const KEY = 'imposter_online_settings_v2';
const LEGACY_KEYS = ['imposter_online_settings'];

/** Host's last-used online settings, so a new room starts the way they like it. */
export function loadOnlineSettings(): OnlineSettings | null {
  try {
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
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
