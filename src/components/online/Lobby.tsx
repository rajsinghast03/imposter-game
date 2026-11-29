import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Crown, Copy, Check, Share2, X, Play, Minus, Plus } from 'lucide-react';
import type { Room, OnlineSettings } from '../../online/types';
import { MAX_PLAYERS, DEFAULT_CLUE_SECONDS } from '../../online/types';
import { startGame, kickPlayer, updateRoomSettings } from '../../online/roomRepo';
import { saveOnlineSettings } from '../../online/settings';
import { useCategories } from '../../hooks/useCategories';
import { CategoryPicker } from '../CategoryPicker';
import { Toggle } from '../ui/Toggle';
import { S, sectionTitle, primaryBtn } from '../../online/style';

interface Props {
  room: Room;
  user: User;
}

const TIMER_OPTIONS = [0, 30, 45, 60, 90, 120]; // 0 = off

const stepBtn = { background: S.surface, border: `1px solid ${S.border}`, color: S.ink };

function Stepper({ label, sub, value, min, max, onChange, display }: {
  label: string; sub: string; value: number; min: number; max: number; onChange: (v: number) => void;
  display?: string;
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <div>
        <div className="text-sm font-medium" style={{ color: S.ink, fontFamily: S.inter }}>{label}</div>
        <div className="text-xs mt-0.5" style={{ color: S.fade, fontFamily: S.mono }}>{sub}</div>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          className="w-10 h-10 rounded-xl flex items-center justify-center btn-press disabled:opacity-40"
          style={stepBtn}
          aria-label={`Decrease ${label}`}
        >
          <Minus size={16} />
        </button>
        <span style={{ color: S.lemon, fontFamily: S.anton, fontSize: display ? '20px' : '24px', minWidth: display ? '44px' : '24px', textAlign: 'center' }}>
          {display ?? value}
        </span>
        <button
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          className="w-10 h-10 rounded-xl flex items-center justify-center btn-press disabled:opacity-40"
          style={stepBtn}
          aria-label={`Increase ${label}`}
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}

export function Lobby({ room, user }: Props) {
  const isHost = room.hostUid === user.uid;
  // Only the host deals, so only the host needs the category list.
  const { official, custom, loading } = useCategories(isHost ? user : undefined);
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const players = Object.entries(room.players).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
  const s = room.settings;
  const timerSecs = s.clueSeconds ?? DEFAULT_CLUE_SECONDS;
  const timerIdx = Math.max(0, TIMER_OPTIONS.indexOf(timerSecs));
  const maxImposters = Math.max(1, Math.floor((players.length - 1) / 2));
  const canStart = players.length >= 3 && s.categoryIds.length > 0;
  const inviteUrl = `${window.location.origin}/room/${room.code}`;

  const setSettings = (patch: Partial<OnlineSettings>) => {
    const next = { ...s, ...patch };
    saveOnlineSettings(next);
    updateRoomSettings(room.code, next).catch((e) => setError((e as Error).message));
  };

  const share = async () => {
    const text = `Join my Impostor game! Room code: ${room.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Impostor', text, url: inviteUrl });
        return;
      } catch {
        // cancelled — fall back to copying
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${inviteUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not copy — share the code instead.');
    }
  };

  const handleStart = async () => {
    setStarting(true);
    setError(null);
    try {
      const all = [...official, ...custom];
      await startGame(room, all.filter((c) => s.categoryIds.includes(c.id)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto scroll-hidden px-4 py-4 space-y-4 max-w-md w-full mx-auto">
        {/* Room code */}
        <section className="rounded-2xl p-5 text-center" style={{ background: S.card, border: '1px solid rgba(245,213,71,0.25)' }}>
          <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.14em' }}>ROOM CODE</p>
          <p className="text-lemon-glow my-1" style={{ fontFamily: S.anton, fontSize: '48px', letterSpacing: '0.18em' }}>
            {room.code}
          </p>
          <button
            onClick={share}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl btn-press"
            style={{ background: S.surface, border: '1px solid rgba(245,213,71,0.25)', color: S.lemon, fontFamily: S.mono, fontSize: '12px' }}
          >
            {copied ? <><Check size={14} /> COPIED</> : typeof navigator.share === 'function' ? <><Share2 size={14} /> INVITE FRIENDS</> : <><Copy size={14} /> COPY INVITE LINK</>}
          </button>
        </section>

        {/* Players */}
        <section className="rounded-2xl p-4" style={{ background: S.card, border: `1px solid ${S.border}` }}>
          <div className="flex items-center gap-2 mb-3">
            <h2 style={sectionTitle}>PLAYERS</h2>
            <span className="ml-auto rounded-full px-2 py-0.5 text-xs" style={{ background: 'rgba(245,213,71,0.10)', color: S.lemon, fontFamily: S.mono }}>
              {players.length}/{MAX_PLAYERS}
            </span>
          </div>
          <div className="space-y-2">
            {players.map(([uid, p]) => (
              <div key={uid} className="flex items-center gap-3 rounded-xl px-3 py-2.5" style={{ background: S.surface, border: `1px solid ${S.border}` }}>
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                  style={{ background: 'rgba(245,213,71,0.08)', color: S.lemon, fontFamily: S.mono }}
                >
                  {p.name[0]?.toUpperCase() ?? '?'}
                </div>
                <span className="flex-1 truncate" style={{ color: S.ink, fontFamily: S.inter, fontWeight: 600 }}>
                  {p.name}{uid === user.uid && <span style={{ color: S.fade, fontWeight: 400 }}> (you)</span>}
                </span>
                {uid === room.hostUid && <Crown size={15} style={{ color: S.lemon }} aria-label="Host" />}
                {isHost && uid !== user.uid && (
                  <button
                    onClick={() => kickPlayer(room.code, uid).catch((e) => setError((e as Error).message))}
                    className="p-1.5 rounded-lg btn-press"
                    style={{ color: S.fade }}
                    aria-label={`Remove ${p.name}`}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {players.length < 3 && (
            <p className="mt-3 text-center" style={{ color: S.fade, fontFamily: S.mono, fontSize: '11px' }}>
              WAITING FOR AT LEAST 3 PLAYERS…
            </p>
          )}
        </section>

        {isHost ? (
          <>
            <section className="rounded-2xl p-4" style={{ background: S.card, border: `1px solid ${S.border}` }}>
              <h2 style={sectionTitle} className="mb-3">CATEGORY</h2>
              {loading ? (
                <p style={{ color: S.dim, fontFamily: S.mono, fontSize: '12px' }}>LOADING…</p>
              ) : (
                <CategoryPicker
                  official={official}
                  custom={custom}
                  selectedIds={s.categoryIds}
                  user={user}
                  onToggle={(id) => setSettings({
                    categoryIds: s.categoryIds.includes(id) ? s.categoryIds.filter((x) => x !== id) : [...s.categoryIds, id],
                  })}
                  onSetIds={(ids) => setSettings({ categoryIds: ids })}
                />
              )}
            </section>

            <section className="rounded-2xl p-4" style={{ background: S.card, border: `1px solid ${S.border}` }}>
              <h2 style={sectionTitle} className="mb-2">SETTINGS</h2>
              <Stepper
                label="Impostors"
                sub={`MAX ${maxImposters} FOR ${players.length} PLAYERS`}
                value={Math.min(s.imposterCount, maxImposters)}
                min={1}
                max={maxImposters}
                onChange={(v) => setSettings({ imposterCount: v })}
              />
              <Stepper
                label="Clue rounds"
                sub="CLUES EACH PLAYER GIVES BEFORE VOTING"
                value={s.clueRounds}
                min={1}
                max={3}
                onChange={(v) => setSettings({ clueRounds: v })}
              />
              <Stepper
                label="Turn timer"
                sub={timerSecs === 0 ? 'OFF — NO TIME LIMIT' : 'SECONDS TO TYPE EACH CLUE'}
                value={timerIdx}
                display={timerSecs === 0 ? 'OFF' : `${timerSecs}s`}
                min={0}
                max={TIMER_OPTIONS.length - 1}
                onChange={(i) => setSettings({ clueSeconds: TIMER_OPTIONS[i] })}
              />
              <div style={{ borderTop: `1px solid ${S.border}` }} className="pt-1">
                <Toggle
                  label="Impostor sees category"
                  description="Gives impostor a category clue"
                  checked={s.imposterSeesCategory}
                  onChange={(v) => setSettings({ imposterSeesCategory: v })}
                />
                <Toggle
                  label="Impostor sees hint word"
                  description="Shows a related hint word to the impostor"
                  checked={s.imposterSeesHint}
                  onChange={(v) => setSettings({ imposterSeesHint: v })}
                />
                <Toggle
                  label="Impostors see each other"
                  description="Only relevant with multiple impostors"
                  checked={s.impostersSeeEachOther}
                  onChange={(v) => setSettings({ impostersSeeEachOther: v })}
                />
              </div>
            </section>
          </>
        ) : (
          <section className="rounded-2xl p-4 space-y-2" style={{ background: S.card, border: `1px solid ${S.border}` }}>
            <h2 style={sectionTitle}>HOW IT WORKS</h2>
            <ol className="space-y-1.5 list-decimal list-inside" style={{ color: S.dim, fontFamily: S.inter, fontSize: '14px' }}>
              <li>Everyone gets the secret word — except the impostor.</li>
              <li>Take turns typing a clue about the word{timerSecs > 0 ? ` — you get ${timerSecs} seconds` : ''}. Don't make it too obvious!</li>
              <li>After {s.clueRounds === 1 ? 'one round' : `${s.clueRounds} rounds`}, everyone votes for who they think the impostor is.</li>
              <li>Catch the impostor and players win. Pick wrong (or tie) and the impostor wins.</li>
            </ol>
            <p className="pt-1" style={{ color: S.fade, fontFamily: S.mono, fontSize: '11px' }}>
              {s.imposterCount} IMPOSTOR{s.imposterCount > 1 ? 'S' : ''} · {s.categoryIds.length} CATEGOR{s.categoryIds.length === 1 ? 'Y' : 'IES'} · WAITING FOR HOST TO START
            </p>
          </section>
        )}

        {error && <p className="text-center" style={{ color: S.red, fontFamily: S.mono, fontSize: '12px' }}>{error}</p>}
        <div className="pb-2" />
      </div>

      {isHost && (
        <div className="px-4 py-4 safe-bottom" style={{ borderTop: `1px solid ${S.border}`, background: `${S.bg}dd`, backdropFilter: 'blur(8px)' }}>
          <button
            onClick={handleStart}
            disabled={!canStart || starting}
            className="w-full max-w-md mx-auto py-4 px-6 rounded-2xl btn-press flex items-center justify-center gap-2 disabled:opacity-40"
            style={primaryBtn(canStart)}
          >
            {starting ? 'DEALING…' : canStart ? (
              <><Play size={18} fill="#14141A" /> START GAME — {players.length} PLAYERS</>
            ) : players.length < 3 ? 'NEED AT LEAST 3 PLAYERS' : 'PICK AT LEAST 1 CATEGORY'}
          </button>
        </div>
      )}
    </>
  );
}
