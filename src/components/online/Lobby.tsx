import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Copy, Check, Link2, X, Play, ChevronRight, ChevronDown, LayoutGrid, Drama, Clock, Lightbulb, Settings, Plus, Crown } from 'lucide-react';
import type { Room, OnlineSettings } from '../../online/types';
import type { Category } from '../../game/types';
import { MAX_PLAYERS, DEFAULT_CLUE_SECONDS } from '../../online/types';
import { startGame, kickPlayer, updateRoomSettings } from '../../online/roomRepo';
import { saveOnlineSettings } from '../../online/settings';
import { CategoryPicker } from '../CategoryPicker';
import { Toggle } from '../ui/Toggle';
import { Modal } from '../ui/Modal';
import { Card, Button, Avatar, Stepper } from '../ui/kit';
import { cx } from '../ui/cx';

interface Props {
  room: Room;
  user: User;
  /** Host's categories, loaded once per room by the parent (so restarts are instant). */
  categories: { official: Category[]; custom: Category[]; loading: boolean };
}

const TIMER_OPTIONS = [0, 30, 45, 60, 90, 120]; // 0 = off

function SettingRow({ icon, label, children, onClick }: { icon: React.ReactNode; label: string; children: React.ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      <span className="w-9 h-9 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center flex-shrink-0">{icon}</span>
      <span className="font-bold text-ink text-[15px]">{label}</span>
      <span className="ml-auto flex items-center gap-1.5 min-w-0">{children}</span>
    </>
  );
  return onClick ? (
    <button onClick={onClick} className="w-full flex items-center gap-3 py-2.5 text-left">{inner}</button>
  ) : (
    <div className="flex items-center gap-3 py-2.5">{inner}</div>
  );
}

function ValuePill({ children, chevron }: { children: React.ReactNode; chevron?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-xl bg-brand-50 border border-brand-100 px-3 py-1.5 font-display font-semibold text-sm text-ink max-w-[160px]">
      <span className="truncate">{children}</span>
      {chevron && <ChevronRight size={16} className="text-ink-faint flex-shrink-0" />}
    </span>
  );
}

export function Lobby({ room, user, categories }: Props) {
  const isHost = room.hostUid === user.uid;
  const { official, custom, loading } = categories;
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'categories' | 'options' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false); // phones only; always open on desktop

  const players = Object.entries(room.players).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
  const s = room.settings;
  const timerSecs = s.clueSeconds ?? DEFAULT_CLUE_SECONDS;
  const timerIdx = Math.max(0, TIMER_OPTIONS.indexOf(timerSecs));
  const maxImposters = Math.max(1, Math.floor((players.length - 1) / 2));
  const imposters = Math.min(s.imposterCount, maxImposters);
  const selectedPool = [...official, ...custom].filter((c) => s.categoryIds.includes(c.id));
  const canStart = players.length >= 3 && !loading && selectedPool.length > 0;
  const inviteUrl = `${window.location.origin}/room/${room.code}`;
  const canShare = typeof navigator.share === 'function';

  const categoryLabel = loading ? 'Loading…'
    : s.categoryIds.length === 0 ? 'None'
    : selectedPool.length === 1 ? selectedPool[0].name
    : selectedPool.length === official.length + custom.length && selectedPool.length > 0 ? 'All'
    : `${s.categoryIds.length} picked`;
  const helpLabel = [s.imposterSeesCategory && 'Category', s.imposterSeesHint && 'Hint'].filter(Boolean).join(' + ') || 'None';
  const summary = `${imposters} impostor${imposters > 1 ? 's' : ''} · ${timerSecs ? `${timerSecs}s` : 'no timer'} · ${isHost ? categoryLabel : `${s.categoryIds.length} categories`}`;

  const setSettings = (patch: Partial<OnlineSettings>) => {
    const next = { ...s, ...patch };
    saveOnlineSettings(next);
    updateRoomSettings(room.code, next).catch((e) => setError((e as Error).message));
  };

  const copy = async (what: 'code' | 'link') => {
    const text = what === 'code' ? room.code : `Join my Impostor game! Room code: ${room.code}\n${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setError('Could not copy — share the code instead.');
    }
  };

  const invite = async () => {
    if (canShare) {
      try {
        await navigator.share({ title: 'Impostor', text: `Join my Impostor game! Room code: ${room.code}`, url: inviteUrl });
        return;
      } catch {
        // cancelled — fall back to copying
      }
    }
    copy('link');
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

  const startLabel = starting ? 'Dealing…'
    : players.length < 3 ? `Need ${3 - players.length} more player${3 - players.length === 1 ? '' : 's'}`
    : loading ? 'Loading categories…'
    : selectedPool.length === 0 ? 'Pick a category'
    : null;

  const startButton = (
    <div>
      {error && <p className="mb-2 text-center font-bold text-danger text-sm" role="alert">{error}</p>}
      <Button variant="sun" size="lg" block onClick={handleStart} disabled={!canStart || starting}>
        {startLabel ?? <><Play size={20} fill="currentColor" /> Start Game</>}
      </Button>
    </div>
  );

  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto im-scroll px-4 sm:px-6 pb-4">
        <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-4 md:gap-6 md:pt-4">
          {/* ---- Left: code + players ---- */}
          <div className="space-y-4">
            <section
              className="rounded-3xl p-5 text-center text-white relative overflow-hidden shadow-float"
              style={{ background: 'linear-gradient(160deg, #8A62FF 0%, #5B2DD6 55%, #4A1FB8 100%)' }}
            >
              <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/10" />
              <button onClick={() => copy('code')} className="relative inline-flex items-center gap-1.5 font-display font-semibold text-white/85" aria-label="Copy room code">
                Room Code {copied === 'code' ? <Check size={16} /> : <Copy size={16} />}
              </button>
              <p className="relative font-display font-bold text-5xl md:text-6xl tracking-[0.12em] leading-tight">{room.code}</p>
              <button
                onClick={() => copy('link')}
                className="relative mt-2 w-full max-w-xs inline-flex items-center justify-center gap-2 rounded-2xl py-2.5 font-display font-semibold bg-white/20 hover:bg-white/25 border border-white/25"
              >
                {copied === 'link' ? <><Check size={17} /> Link copied!</> : <><Link2 size={17} /> Copy Link</>}
              </button>
            </section>

            <Card className="p-4">
              <div className="flex items-center mb-1">
                <h2 className="font-display font-bold text-lg text-ink">Players ({players.length}/{MAX_PLAYERS})</h2>
              </div>
              <ul>
                {players.map(([uid, p]) => (
                  <li key={uid} className="flex items-center gap-3 py-2 anim-rise">
                    <Avatar name={p.name} size={36} />
                    {uid === room.hostUid && <Crown size={16} className="text-sun-deep -mr-1.5" fill="currentColor" aria-hidden="true" />}
                    <span className="font-bold text-ink truncate">
                      {p.name}{uid === user.uid && <span className="font-semibold text-ink-faint"> (you)</span>}
                    </span>
                    {uid === room.hostUid && <span className="ml-auto im-chip !bg-brand-700 !text-white">Host</span>}
                    {isHost && uid !== user.uid && (
                      <button
                        onClick={() => kickPlayer(room.code, uid).catch((e) => setError((e as Error).message))}
                        className="ml-auto w-8 h-8 rounded-xl flex items-center justify-center text-ink-faint hover:bg-danger-soft hover:text-danger"
                        aria-label={`Remove ${p.name}`}
                      >
                        <X size={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <button onClick={invite} className="mt-1 flex items-center gap-3 py-2 font-bold text-brand-700">
                <span className="w-9 h-9 rounded-full border-2 border-dashed border-brand-300 flex items-center justify-center"><Plus size={16} /></span>
                Invite Friends
              </button>
              {players.length < 3 && (
                <p className="mt-1 text-sm font-semibold text-ink-soft">Need at least 3 players — share the code!</p>
              )}
            </Card>
          </div>

          {/* ---- Right: settings + start ---- */}
          <div className="space-y-4">
            <Card className="p-4">
              <button
                onClick={() => setSettingsOpen((v) => !v)}
                className="w-full flex items-center gap-2 md:pointer-events-none"
                aria-expanded={settingsOpen}
              >
                <Settings size={20} className="text-brand-700" />
                <h2 className="font-display font-bold text-lg text-ink">Game Settings</h2>
                <ChevronDown size={20} className={cx('ml-auto text-ink-faint md:hidden transition-transform', settingsOpen && 'rotate-180')} />
              </button>
              {!settingsOpen && <p className="md:hidden mt-1 text-sm font-semibold text-ink-soft">{summary}</p>}

              <div className={cx('mt-2 divide-y divide-brand-100', settingsOpen ? 'block' : 'hidden md:block')}>
                <SettingRow icon={<LayoutGrid size={18} />} label="Categories" onClick={isHost ? () => setSheet('categories') : undefined}>
                  <ValuePill chevron={isHost}>{isHost ? categoryLabel : `${s.categoryIds.length}`}</ValuePill>
                </SettingRow>
                <SettingRow icon={<Drama size={18} />} label="Impostors">
                  {isHost ? (
                    <Stepper label="impostors" value={imposters} canDec={imposters > 1} canInc={imposters < maxImposters}
                      onDec={() => setSettings({ imposterCount: imposters - 1 })} onInc={() => setSettings({ imposterCount: imposters + 1 })} />
                  ) : <ValuePill>{imposters}</ValuePill>}
                </SettingRow>
                <SettingRow icon={<Clock size={18} />} label="Time per Clue">
                  {isHost ? (
                    <Stepper label="time per clue" value={timerSecs} display={timerSecs === 0 ? 'Off' : `${timerSecs}s`}
                      canDec={timerIdx > 0} canInc={timerIdx < TIMER_OPTIONS.length - 1}
                      onDec={() => setSettings({ clueSeconds: TIMER_OPTIONS[timerIdx - 1] })} onInc={() => setSettings({ clueSeconds: TIMER_OPTIONS[timerIdx + 1] })} />
                  ) : <ValuePill>{timerSecs ? `${timerSecs}s` : 'Off'}</ValuePill>}
                </SettingRow>
                <SettingRow icon={<Lightbulb size={18} />} label="Impostor Help" onClick={isHost ? () => setSheet('options') : undefined}>
                  <ValuePill chevron={isHost}>{helpLabel}</ValuePill>
                </SettingRow>
              </div>
            </Card>

            {isHost ? (
              <div className="hidden md:block">{startButton}</div>
            ) : (
              <Card className="p-4">
                <p className="flex items-center gap-2 font-display font-semibold text-brand-700">
                  <span className="w-2 h-2 rounded-full bg-brand-500 animate-pulse" /> Waiting for the host to start…
                </p>
                <p className="mt-1.5 text-sm font-semibold text-ink-soft leading-snug">
                  Everyone gets the secret word except the impostor. Give one clue each{timerSecs > 0 ? ` (${timerSecs}s)` : ''}, then vote. Catch the impostor to win!
                </p>
                {error && <p className="mt-2 font-bold text-danger text-sm" role="alert">{error}</p>}
              </Card>
            )}
          </div>
        </div>
      </div>

      {isHost && <div className="md:hidden px-4 pt-2 im-safe-bottom">{startButton}</div>}

      <Modal open={sheet === 'categories'} onClose={() => setSheet(null)} title="Categories">
        <div className="min-h-0 overflow-y-auto im-scroll">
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
        <Button variant="violet" block className="mt-4" onClick={() => setSheet(null)}>Done</Button>
      </Modal>

      <Modal open={sheet === 'options'} onClose={() => setSheet(null)} title="Impostor help">
        <div className="divide-y divide-brand-100">
          <Toggle label="Impostor sees category" description="Gives the impostor a category clue" checked={s.imposterSeesCategory} onChange={(v) => setSettings({ imposterSeesCategory: v })} />
          <Toggle label="Impostor sees hint word" description="Shows a related hint word to the impostor" checked={s.imposterSeesHint} onChange={(v) => setSettings({ imposterSeesHint: v })} />
          <Toggle label="Impostors see each other" description="Only matters with 2+ impostors" checked={s.impostersSeeEachOther} onChange={(v) => setSettings({ impostersSeeEachOther: v })} />
        </div>
        <Button variant="violet" block className="mt-4" onClick={() => setSheet(null)}>Done</Button>
      </Modal>
    </>
  );
}
