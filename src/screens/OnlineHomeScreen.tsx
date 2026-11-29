import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { User } from 'firebase/auth';
import { PlusCircle, LogIn, Users } from 'lucide-react';
import { createRoom, joinRoom, normalizeCode, DEFAULT_ONLINE_SETTINGS } from '../online/roomRepo';
import { loadOnlineName, saveOnlineName } from '../online/useRoom';
import { loadOnlineSettings } from '../online/settings';
import { MAX_NAME_LENGTH } from '../online/types';
import { useCategories } from '../hooks/useCategories';
import { Page, TopBar, Card, Button, Avatar } from '../components/ui/kit';
import { Mascot } from '../components/ui/Mascot';

interface Props {
  user: User;
}

export function OnlineHomeScreen({ user }: Props) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const joinFirst = params.get('mode') === 'join';
  const [name, setName] = useState(() => loadOnlineName(user));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // New rooms start with every category selected.
  const { official, custom, loading: categoriesLoading } = useCategories(user);

  const nameOk = name.trim().length > 0;
  const codeOk = code.length === 5;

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

  const hostCard = (
    <Card className="p-5 flex flex-col" key="host">
      <div className="flex items-center gap-2">
        <span className="w-10 h-10 rounded-2xl bg-sun/30 text-sun-edge flex items-center justify-center"><PlusCircle size={20} /></span>
        <div>
          <h2 className="font-display font-bold text-lg text-ink leading-tight">Host a game</h2>
          <p className="text-sm font-semibold text-ink-soft">Create a room, share the code</p>
        </div>
      </div>
      <Button
        variant="sun"
        size="lg"
        block
        className="mt-4"
        onClick={handleCreate}
        disabled={!nameOk || busy !== null || categoriesLoading}
      >
        <PlusCircle size={20} /> {busy === 'create' ? 'Creating…' : categoriesLoading ? 'Loading…' : 'Create Room'}
      </Button>
    </Card>
  );

  const joinCard = (
    <Card className="p-5 flex flex-col" key="join">
      <div className="flex items-center gap-2">
        <span className="w-10 h-10 rounded-2xl bg-brand-100 text-brand-700 flex items-center justify-center"><Users size={20} /></span>
        <div>
          <h2 className="font-display font-bold text-lg text-ink leading-tight">Join a game</h2>
          <p className="text-sm font-semibold text-ink-soft">Enter the code from your host</p>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(normalizeCode(e.target.value))}
          onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
          placeholder="ROOM CODE"
          aria-label="Room code"
          autoFocus={joinFirst}
          autoCapitalize="characters"
          autoComplete="off"
          className="im-input flex-1 min-w-0 text-center font-display !font-bold tracking-[0.3em] !text-xl uppercase"
        />
        <Button variant="violet" onClick={handleJoin} disabled={!nameOk || !codeOk || busy !== null} className="px-5">
          <LogIn size={18} /> {busy === 'join' ? '…' : 'Join'}
        </Button>
      </div>
    </Card>
  );

  return (
    <Page>
      <TopBar onBack={() => navigate('/')} />
      <main className="flex-1 px-4 sm:px-6 py-3">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <Mascot bust className="w-16 h-16 flex-shrink-0" />
            <div>
              <h1 className="font-display font-bold text-3xl text-brand-900 leading-tight">Play Online</h1>
              <p className="font-semibold text-ink-soft">Everyone joins from their own phone</p>
            </div>
          </div>

          <Card className="p-5 mb-4">
            <label htmlFor="online-name" className="im-label">Your name</label>
            <div className="mt-2 flex items-center gap-3">
              <Avatar name={name || '?'} size={44} />
              <input
                id="online-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={MAX_NAME_LENGTH}
                placeholder="What should friends call you?"
                className="im-input"
              />
            </div>
          </Card>

          <div className="grid md:grid-cols-2 gap-4">
            {joinFirst ? [joinCard, hostCard] : [hostCard, joinCard]}
          </div>

          {error && (
            <p className="mt-4 text-center font-bold text-danger bg-danger-soft rounded-2xl px-4 py-2.5" role="alert">{error}</p>
          )}
        </div>
      </main>
    </Page>
  );
}
