import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from 'firebase/auth';
import { Play, ArrowRight, PlusCircle, Users, BarChart2, LayoutGrid, LogOut, Zap, Star, Trophy } from 'lucide-react';
import { signOut } from '../lib/auth';
import { OFFLINE } from '../lib/firebase';
import { Page, Logo, Avatar, Button } from '../components/ui/kit';
import { Mascot } from '../components/ui/Mascot';

interface Props {
  user: User;
}

export function HomeScreen({ user }: Props) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const displayName = user.isAnonymous ? 'Guest' : user.displayName ?? 'Player';

  return (
    <Page className="overflow-hidden">
      {/* Top bar */}
      <header className="im-safe-top px-4 sm:px-6 relative z-20">
        <div className="max-w-6xl mx-auto flex items-center gap-2 min-h-[48px]">
          <Logo />
          <nav className="ml-auto flex items-center gap-1 sm:gap-2">
            <button
              onClick={() => navigate('/stats')}
              disabled={user.isAnonymous}
              title={user.isAnonymous ? 'Sign in with Google to track stats' : 'Your stats'}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-display font-semibold text-ink-soft hover:bg-white/60 disabled:opacity-40"
            >
              <BarChart2 size={16} /> Stats
            </button>
            <button
              onClick={() => navigate('/categories')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-display font-semibold text-ink-soft hover:bg-white/60"
            >
              <LayoutGrid size={16} /> Categories
            </button>
            <div className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full pl-1 pr-1 sm:pr-3 py-1 bg-white/70 border border-white shadow-card"
                aria-label="Account menu"
                aria-expanded={menuOpen}
              >
                <Avatar name={displayName} size={32} />
                <span className="hidden sm:inline font-display font-semibold text-ink text-sm max-w-[120px] truncate">{displayName}</span>
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-52 im-card p-2 z-20 animate-fade-in" style={{ background: 'rgba(255,255,255,0.97)' }}>
                    <p className="px-3 py-2 im-label">{user.isAnonymous ? 'Playing as guest' : displayName}</p>
                    <button
                      onClick={() => navigate('/stats')}
                      disabled={user.isAnonymous}
                      className="sm:hidden w-full flex items-center gap-2 px-3 py-2.5 rounded-xl font-bold text-ink hover:bg-brand-50 disabled:opacity-40"
                    >
                      <BarChart2 size={16} /> Stats
                    </button>
                    <button
                      onClick={() => navigate('/categories')}
                      className="sm:hidden w-full flex items-center gap-2 px-3 py-2.5 rounded-xl font-bold text-ink hover:bg-brand-50"
                    >
                      <LayoutGrid size={16} /> Categories
                    </button>
                    <button
                      onClick={() => signOut()}
                      className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl font-bold text-danger hover:bg-danger-soft"
                    >
                      <LogOut size={16} /> Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1 flex items-center px-5 sm:px-6 relative z-10">
        <div className="max-w-6xl w-full mx-auto grid md:grid-cols-[1.1fr_1fr] items-center gap-2 md:gap-10 py-4">
          {/* Mascot: above the title on phones, on the right on desktop */}
          <div className="md:order-2 flex justify-center relative">
            <div className="absolute w-56 h-56 md:w-96 md:h-96 rounded-full bg-brand-400/25 blur-3xl" />
            <span className="absolute left-[18%] top-[8%] font-display font-bold text-brand-500/70 text-4xl md:text-6xl rotate-[-12deg] select-none" aria-hidden="true">?</span>
            <span className="absolute right-[16%] top-[2%] font-display font-bold text-brand-500/80 text-5xl md:text-7xl rotate-[10deg] select-none" aria-hidden="true">?</span>
            <Mascot className="relative w-40 h-44 md:w-[360px] md:h-[400px] animate-float drop-shadow-[0_24px_30px_rgba(76,40,180,0.35)]" />
          </div>

          <div className="md:order-1 text-center md:text-left">
            <h1 className="font-display font-bold text-[64px] leading-[0.95] sm:text-7xl md:text-8xl tracking-tight text-brand-900">
              Impos<span className="text-brand-600">tor</span>
            </h1>
            <p className="mt-2 font-display font-semibold text-2xl md:text-3xl text-ink">The Party Word Game</p>
            <p className="mt-1 font-bold text-ink-soft md:text-lg">Guess. Bluff. Find the Impostor!</p>

            <div className="mt-6 flex flex-col items-stretch md:items-start gap-3 max-w-sm mx-auto md:mx-0">
              <Button variant="sun" size="lg" className="md:px-10" onClick={() => navigate('/setup')}>
                <Play size={20} fill="currentColor" /> Play Now <ArrowRight size={20} />
              </Button>
              <p className="text-xs font-bold text-ink-faint md:pl-1">One phone, passed around the room</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="white" onClick={() => navigate('/online?mode=create')} disabled={OFFLINE}>
                  <PlusCircle size={18} /> Create Room
                </Button>
                <Button variant="white" onClick={() => navigate('/online?mode=join')} disabled={OFFLINE}>
                  <Users size={18} /> Join Room
                </Button>
              </div>
              {OFFLINE && <p className="text-xs font-bold text-ink-faint">Online rooms need Firebase configured</p>}
            </div>

            <ul className="mt-7 flex justify-center md:justify-start gap-6 text-sm font-bold text-ink-soft">
              <li className="flex items-center gap-1.5"><Zap size={18} className="text-sun-deep" fill="currentColor" /> 3+ Players</li>
              <li className="flex items-center gap-1.5"><Star size={18} className="text-sun-deep" fill="currentColor" /> Fun for All</li>
              <li className="flex items-center gap-1.5"><Trophy size={18} className="text-sun-deep" fill="currentColor" /> Quick Games</li>
            </ul>
            {user.isAnonymous && (
              <p className="mt-4 text-xs font-bold text-ink-faint">Sign in with Google to track your stats</p>
            )}
          </div>
        </div>
      </main>
      <div className="im-safe-bottom" />
    </Page>
  );
}
