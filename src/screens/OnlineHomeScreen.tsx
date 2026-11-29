import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from 'firebase/auth';
import { ArrowLeft, Plus, LogIn } from 'lucide-react';
import { createRoom, joinRoom, normalizeCode, DEFAULT_ONLINE_SETTINGS } from '../online/roomRepo';
import { loadOnlineName, saveOnlineName } from '../online/useRoom';
import { loadOnlineSettings } from '../online/settings';
import { MAX_NAME_LENGTH } from '../online/types';
import { useCategories } from '../hooks/useCategories';
import { S, sectionTitle, inputStyle, primaryBtn } from '../online/style';

interface Props {
  user: User;
}

export function OnlineHomeScreen({ user }: Props) {
  const navigate = useNavigate();
  const [name, setName] = useState(() => loadOnlineName(user));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // New rooms start with every category selected.
  const { official, custom, loading: categoriesLoading } = useCategories(user);

  const nameOk = name.trim().length > 0;

  const handleCreate = async () => {
    if (!nameOk || categoriesLoading) return;
    setBusy('create');
    setError(null);
    try {
      saveOnlineName(name);
      const roomCode = await createRoom(user.uid, name, {
        ...DEFAULT_ONLINE_SETTINGS,
        ...loadOnlineSettings(),
        categoryIds: [...official, ...custom].map((c) => c.id),
      });
      navigate(`/room/${roomCode}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const handleJoin = async () => {
    const c = normalizeCode(code);
    if (!nameOk || c.length !== 5) return;
    setBusy('join');
    setError(null);
    try {
      saveOnlineName(name);
      await joinRoom(c, user.uid, name);
      navigate(`/room/${c}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col" style={{ background: S.bg }}>
      <div className="flex items-center gap-3 px-4 pb-2.5" style={{ borderBottom: `1px solid ${S.border}`, paddingTop: 'max(env(safe-area-inset-top), 10px)' }}>
        <button
          onClick={() => navigate('/')}
          className="w-10 h-10 rounded-xl flex items-center justify-center online-btn"
          style={{ background: S.surface, border: `1px solid ${S.border}`, color: S.dim }}
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 style={{ fontFamily: S.anton, color: S.ink, letterSpacing: '0.05em', fontSize: '20px' }}>
          PLAY ONLINE
        </h1>
      </div>

      <div className="flex-1 px-4 py-4 space-y-4 max-w-md w-full mx-auto">
        <section className="rounded-2xl p-4" style={{ background: S.card, border: `1px solid ${S.border}` }}>
          <h2 style={sectionTitle} className="mb-3">YOUR NAME</h2>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME_LENGTH}
            placeholder="What should friends call you?"
            className="w-full rounded-xl px-4 py-3 focus:outline-none"
            style={inputStyle}
          />
        </section>

        <section className="rounded-2xl p-4 space-y-3" style={{ background: S.card, border: `1px solid ${S.border}` }}>
          <h2 style={sectionTitle}>HOST A GAME</h2>
          <p style={{ color: S.dim, fontFamily: S.mono, fontSize: '11px' }}>
            CREATE A ROOM AND SHARE THE CODE WITH FRIENDS
          </p>
          <button
            onClick={handleCreate}
            disabled={!nameOk || busy !== null || categoriesLoading}
            className="w-full py-4 rounded-2xl online-btn flex items-center justify-center gap-2 disabled:opacity-40"
            style={primaryBtn(nameOk)}
          >
            <Plus size={18} /> {busy === 'create' ? 'CREATING…' : categoriesLoading ? 'LOADING…' : 'CREATE ROOM'}
          </button>
        </section>

        <section className="rounded-2xl p-4 space-y-3" style={{ background: S.card, border: `1px solid ${S.border}` }}>
          <h2 style={sectionTitle}>JOIN A GAME</h2>
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(normalizeCode(e.target.value))}
              onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
              placeholder="ROOM CODE"
              className="flex-1 min-w-0 rounded-xl px-4 py-3 focus:outline-none text-center"
              style={{ ...inputStyle, fontFamily: S.mono, letterSpacing: '0.3em', fontSize: '18px' }}
              autoCapitalize="characters"
              autoComplete="off"
            />
            <button
              onClick={handleJoin}
              disabled={!nameOk || code.length !== 5 || busy !== null}
              className="px-5 rounded-xl online-btn flex items-center gap-2 disabled:opacity-50"
              style={{ background: S.lemon, color: '#14141A', boxShadow: '0 3px 0 #C9AB22', fontFamily: S.anton, letterSpacing: '0.06em', fontSize: '16px' }}
            >
              <LogIn size={16} strokeWidth={2.5} /> {busy === 'join' ? '…' : 'JOIN'}
            </button>
          </div>
        </section>

        {error && (
          <p className="text-center" style={{ color: S.red, fontFamily: S.mono, fontSize: '12px' }}>{error}</p>
        )}
      </div>
    </div>
  );
}
