import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Crown, Copy, Check, Share2, X, Play, Minus, Plus, ChevronRight, LayoutGrid, SlidersHorizontal } from 'lucide-react';
import type { Room, OnlineSettings } from '../../online/types';
import type { Category } from '../../game/types';
import { MAX_PLAYERS, DEFAULT_CLUE_SECONDS } from '../../online/types';
import { startGame, kickPlayer, updateRoomSettings } from '../../online/roomRepo';
import { saveOnlineSettings } from '../../online/settings';
import { CategoryPicker } from '../CategoryPicker';
import { Toggle } from '../ui/Toggle';
import { Modal } from '../ui/Modal';
import { S, sectionTitle, primaryBtn } from '../../online/style';

interface Props {
  room: Room;
  user: User;
  /** Host's categories, loaded once per room by the parent (so restarts are instant). */
  categories: { official: Category[]; custom: Category[]; loading: boolean };
}

const TIMER_OPTIONS = [0, 30, 45, 60, 90, 120]; // 0 = off

function Stepper({ label, value, display, canDec, canInc, onDec, onInc }: {
  label: string; value: number; display?: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void;
}) {
  const btn = 'w-9 h-9 rounded-xl flex items-center justify-center online-btn disabled:opacity-30';
  const btnStyle = { background: S.surface, border: `1px solid ${S.border}`, color: S.ink };
  return (
    <div className="flex items-center justify-between py-1.5">
      <span style={{ color: S.ink, fontFamily: S.inter, fontSize: '14px', fontWeight: 500 }}>{label}</span>
      <div className="flex items-center gap-2">
        <button onClick={onDec} disabled={!canDec} className={btn} style={btnStyle} aria-label={`Decrease ${label}`}><Minus size={15} /></button>
        <span style={{ color: S.lemon, fontFamily: S.anton, fontSize: '19px', minWidth: '46px', textAlign: 'center' }}>{display ?? value}</span>
        <button onClick={onInc} disabled={!canInc} className={btn} style={btnStyle} aria-label={`Increase ${label}`}><Plus size={15} /></button>
      </div>
    </div>
  );
}

function RowButton({ icon, label, value, onClick }: { icon: React.ReactNode; label: string; value: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-2.5 py-2 online-btn">
      <span style={{ color: S.lemon }}>{icon}</span>
      <span style={{ color: S.ink, fontFamily: S.inter, fontSize: '14px', fontWeight: 500 }}>{label}</span>
      <span className="ml-auto truncate" style={{ color: S.dim, fontFamily: S.mono, fontSize: '11px' }}>{value}</span>
      <ChevronRight size={16} style={{ color: S.fade }} />
    </button>
  );
}

export function Lobby({ room, user, categories }: Props) {
  const isHost = room.hostUid === user.uid;
  const { official, custom, loading } = categories;
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'categories' | 'options' | null>(null);

  const players = Object.entries(room.players).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
  const s = room.settings;
  const timerSecs = s.clueSeconds ?? DEFAULT_CLUE_SECONDS;
  const timerIdx = Math.max(0, TIMER_OPTIONS.indexOf(timerSecs));
  const maxImposters = Math.max(1, Math.floor((players.length - 1) / 2));
  const imposters = Math.min(s.imposterCount, maxImposters);
  const selectedPool = [...official, ...custom].filter((c) => s.categoryIds.includes(c.id));
  // Only startable once the categories have actually loaded — starting with an
  // empty list used to fail silently on a quick restart.
  const canStart = players.length >= 3 && !loading && selectedPool.length > 0;
  const inviteUrl = `${window.location.origin}/room/${room.code}`;
  const canShare = typeof navigator.share === 'function';

  const optionsSummary = [
    s.imposterSeesCategory && 'category',
    s.imposterSeesHint && 'hint',
    s.impostersSeeEachOther && 'see each other',
  ].filter(Boolean).join(', ') || 'no clues';

  const setSettings = (patch: Partial<OnlineSettings>) => {
    const next = { ...s, ...patch };
    saveOnlineSettings(next);
    updateRoomSettings(room.code, next).catch((e) => setError((e as Error).message));
  };

  const share = async () => {
    const text = `Join my Impostor game! Room code: ${room.code}`;
    if (canShare) {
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
      await startGame(room, selectedPool);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const startLabel = starting ? 'DEALING…'
    : players.length < 3 ? `WAITING FOR PLAYERS (${players.length}/3)`
    : loading ? 'LOADING CATEGORIES…'
    : selectedPool.length === 0 ? 'PICK A CATEGORY'
    : null;

  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto online-scroll px-4 py-3 space-y-3 max-w-md w-full mx-auto">
        {/* Room code */}
        <section
          className="rounded-2xl px-4 py-3 flex items-center gap-3"
          style={{ background: S.card, border: '1px solid rgba(245,213,71,0.25)' }}
        >
          <div className="min-w-0">
            <p style={{ color: S.fade, fontFamily: S.mono, fontSize: '10px', letterSpacing: '0.14em' }}>ROOM CODE</p>
            <p className="text-lemon-glow" style={{ fontFamily: S.anton, fontSize: '34px', letterSpacing: '0.16em', lineHeight: 1.05 }}>
              {room.code}
            </p>
          </div>
          <button
            onClick={share}
            className="ml-auto flex items-center gap-1.5 px-3 py-2.5 rounded-xl online-btn flex-shrink-0"
            style={{ background: S.lemon, color: '#14141A', fontFamily: S.mono, fontSize: '12px', fontWeight: 700 }}
          >
            {copied ? <><Check size={14} /> COPIED</> : canShare ? <><Share2 size={14} /> INVITE</> : <><Copy size={14} /> COPY LINK</>}
          </button>
        </section>

        {/* Players */}
        <section className="rounded-2xl p-3.5" style={{ background: S.card, border: `1px solid ${S.border}` }}>
          <div className="flex items-center mb-2.5">
            <h2 style={sectionTitle}>PLAYERS</h2>
            <span className="ml-auto rounded-full px-2 py-0.5" style={{ background: 'rgba(245,213,71,0.10)', color: S.lemon, fontFamily: S.mono, fontSize: '11px' }}>
              {players.length}/{MAX_PLAYERS}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {players.map(([uid, p]) => (
              <div
                key={uid}
                className="flex items-center gap-1.5 rounded-full pl-1 pr-2.5 py-1 anim-rise"
                style={{ background: S.surface, border: `1px solid ${uid === user.uid ? 'rgba(245,213,71,0.40)' : S.border}` }}
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold"
                  style={{ background: 'rgba(245,213,71,0.10)', color: S.lemon, fontFamily: S.mono }}
                >
                  {p.name[0]?.toUpperCase() ?? '?'}
                </span>
                <span style={{ color: S.ink, fontFamily: S.inter, fontSize: '14px', fontWeight: 600 }}>{p.name}</span>
                {uid === room.hostUid && <Crown size={13} style={{ color: S.lemon }} aria-label="Host" />}
                {isHost && uid !== user.uid && (
                  <button
                    onClick={() => kickPlayer(room.code, uid).catch((e) => setError((e as Error).message))}
                    className="-mr-1 p-0.5 rounded-full"
                    style={{ color: S.fade }}
                    aria-label={`Remove ${p.name}`}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {players.length < 3 && (
            <p className="mt-2.5" style={{ color: S.fade, fontFamily: S.mono, fontSize: '11px' }}>
              NEED AT LEAST 3 — SHARE THE CODE!
            </p>
          )}
        </section>

        {isHost ? (
          <section className="rounded-2xl px-3.5 py-2" style={{ background: S.card, border: `1px solid ${S.border}` }}>
            <RowButton
              icon={<LayoutGrid size={16} />}
              label="Categories"
              value={loading ? 'loading…' : s.categoryIds.length === 0 ? 'none picked' : `${s.categoryIds.length} selected`}
              onClick={() => setSheet('categories')}
            />
            <div style={{ borderTop: `1px solid ${S.border}` }} />
            <Stepper
              label="Impostors"
              value={imposters}
              canDec={imposters > 1}
              canInc={imposters < maxImposters}
              onDec={() => setSettings({ imposterCount: imposters - 1 })}
              onInc={() => setSettings({ imposterCount: imposters + 1 })}
            />
            <Stepper
              label="Time per clue"
              value={timerSecs}
              display={timerSecs === 0 ? 'OFF' : `${timerSecs}s`}
              canDec={timerIdx > 0}
              canInc={timerIdx < TIMER_OPTIONS.length - 1}
              onDec={() => setSettings({ clueSeconds: TIMER_OPTIONS[timerIdx - 1] })}
              onInc={() => setSettings({ clueSeconds: TIMER_OPTIONS[timerIdx + 1] })}
            />
            <div style={{ borderTop: `1px solid ${S.border}` }} />
            <RowButton
              icon={<SlidersHorizontal size={16} />}
              label="Impostor help"
              value={optionsSummary}
              onClick={() => setSheet('options')}
            />
          </section>
        ) : (
          <section className="rounded-2xl p-3.5" style={{ background: S.card, border: `1px solid ${S.border}` }}>
            <h2 style={sectionTitle} className="mb-1.5">HOW TO PLAY</h2>
            <ol className="space-y-1 list-decimal list-inside" style={{ color: S.dim, fontFamily: S.inter, fontSize: '13px', lineHeight: 1.4 }}>
              <li>Everyone gets the secret word — except the impostor.</li>
              <li>Take turns typing one clue{timerSecs > 0 ? ` (${timerSecs}s each)` : ''}. Not too obvious!</li>
              <li>Vote for who you think the impostor is.</li>
              <li>Catch them and players win. Miss (or tie) and the impostor wins.</li>
            </ol>
            <p className="mt-2 flex items-center gap-2" style={{ color: S.lemon, fontFamily: S.mono, fontSize: '11px' }}>
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: S.lemon }} />
              WAITING FOR HOST TO START…
            </p>
          </section>
        )}
      </div>

      {isHost && (
        <div className="px-4 pt-2 pb-4" style={{ borderTop: `1px solid ${S.border}`, background: S.bg }}>
          <div className="max-w-md mx-auto">
            {error && <p className="mb-2 text-center" style={{ color: S.red, fontFamily: S.mono, fontSize: '12px' }}>{error}</p>}
            <button
              onClick={handleStart}
              disabled={!canStart || starting}
              className="w-full py-3.5 px-6 rounded-2xl online-btn flex items-center justify-center gap-2 disabled:opacity-50"
              style={primaryBtn(canStart && !starting)}
            >
              {startLabel ?? <><Play size={18} fill="#14141A" /> START GAME — {players.length} PLAYERS</>}
            </button>
          </div>
        </div>
      )}
      {!isHost && error && (
        <p className="px-4 pb-3 text-center" style={{ color: S.red, fontFamily: S.mono, fontSize: '12px' }}>{error}</p>
      )}

      <Modal open={sheet === 'categories'} onClose={() => setSheet(null)} title="Categories">
        <div className="max-h-[60dvh] overflow-y-auto online-scroll">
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
        </div>
        <button onClick={() => setSheet(null)} className="w-full mt-4 py-3 rounded-2xl online-btn" style={primaryBtn(true)}>DONE</button>
      </Modal>

      <Modal open={sheet === 'options'} onClose={() => setSheet(null)} title="Impostor help">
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
        <button onClick={() => setSheet(null)} className="w-full mt-4 py-3 rounded-2xl online-btn" style={primaryBtn(true)}>DONE</button>
      </Modal>
    </>
  );
}
