import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { UserRound } from 'lucide-react';
import { Page, Logo } from './ui/kit';
import { Mascot } from './ui/Mascot';

interface Props {
  user: User | null | undefined;
  onGoogle: () => void;
  onAnon: () => void;
  children: ReactNode;
}

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export function AuthGate({ user, onGoogle, onAnon, children }: Props) {
  if (user === undefined) {
    return (
      <Page className="items-center justify-center">
        <Mascot bust className="w-24 h-24 animate-pulse" />
      </Page>
    );
  }

  if (user === null) {
    return (
      <Page className="overflow-hidden">
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 im-safe-top text-center">
          <div className="relative">
            <div className="absolute inset-0 rounded-full bg-brand-400/30 blur-3xl scale-125" />
            <Mascot className="relative w-44 h-48 animate-float" />
          </div>
          <h1 className="mt-2 font-display font-bold text-6xl tracking-tight text-brand-900">
            Impos<span className="text-brand-600">tor</span>
          </h1>
          <p className="mt-1 font-display font-semibold text-xl text-ink">The Party Word Game</p>
          <p className="font-bold text-ink-soft">Guess. Bluff. Find the Impostor!</p>

          <div className="mt-8 w-full max-w-sm space-y-3">
            <button onClick={onGoogle} className="im-btn im-btn-white w-full px-5 py-3.5 text-base text-ink">
              <GoogleIcon /> Continue with Google
            </button>
            <button onClick={onAnon} className="im-btn im-btn-sun w-full px-5 py-3.5 text-base">
              <UserRound size={19} /> Play as Guest
            </button>
            <p className="pt-1 text-xs font-bold text-ink-faint">Google sign-in saves your stats and custom categories</p>
          </div>
        </div>
        <footer className="pb-6 flex justify-center opacity-70"><Logo size="sm" /></footer>
      </Page>
    );
  }

  return <>{children}</>;
}
