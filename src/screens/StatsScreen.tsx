import { useNavigate } from 'react-router-dom';
import type { User } from 'firebase/auth';
import { useCareerStats } from '../hooks/useCareerStats';
import { Trophy, Skull, Gamepad2, Star, Globe, Drama, UserRound } from 'lucide-react';
import { Page, TopBar, Card, Button } from '../components/ui/kit';
import { Mascot } from '../components/ui/Mascot';

interface Props {
  user: User;
}

export function StatsScreen({ user }: Props) {
  const navigate = useNavigate();
  const { stats, recentGames, loading } = useCareerStats(user);
  const winRate = stats && stats.gamesPlayed > 0 ? Math.round((stats.careerWins / stats.gamesPlayed) * 100) : 0;

  return (
    <Page className="h-dvh overflow-hidden">
      <TopBar onBack={() => navigate('/')} title={<span className="font-display font-bold text-xl text-brand-900">Your Stats</span>} />

      <div className="flex-1 min-h-0 overflow-y-auto im-scroll px-4 sm:px-6 pb-6">
        <div className="max-w-4xl mx-auto">
          {loading && <p className="py-12 text-center font-semibold text-ink-soft">Loading…</p>}

          {!loading && !stats && (
            <Card className="mt-4 p-8 flex flex-col items-center text-center gap-3">
              <Mascot bust className="w-24 h-24" />
              <h2 className="font-display font-bold text-2xl text-ink">No games yet</h2>
              <p className="font-semibold text-ink-soft">Play a game to start your record.</p>
              <Button variant="sun" onClick={() => navigate('/')}>Let's play</Button>
            </Card>
          )}

          {!loading && stats && (
            <div className="grid md:grid-cols-[1fr_1.1fr] gap-4 md:gap-6 md:pt-2">
              <Card className="p-5 self-start">
                <h2 className="font-display font-bold text-lg text-ink mb-3">Career overview</h2>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Games', value: stats.gamesPlayed, Icon: Gamepad2, cls: 'text-brand-700 bg-brand-100' },
                    { label: 'Points', value: stats.careerPoints, Icon: Star, cls: 'text-sun-edge bg-sun/25' },
                    { label: 'Wins', value: stats.careerWins, Icon: Trophy, cls: 'text-ok bg-ok-soft' },
                    { label: 'Losses', value: stats.careerLosses, Icon: Skull, cls: 'text-danger bg-danger-soft' },
                  ].map(({ label, value, Icon, cls }) => (
                    <div key={label} className="im-tile p-4 text-center">
                      <span className={`w-9 h-9 rounded-xl mx-auto mb-1 flex items-center justify-center ${cls}`}><Icon size={18} /></span>
                      <div className="font-display font-bold text-3xl text-ink">{value}</div>
                      <div className="im-label">{label}</div>
                    </div>
                  ))}
                </div>

                {stats.gamesPlayed > 0 && (
                  <div className="mt-4">
                    <div className="flex justify-between mb-1.5">
                      <span className="im-label">Win rate</span>
                      <span className="font-display font-bold text-brand-700">{winRate}%</span>
                    </div>
                    <div className="rounded-full h-3 bg-brand-100 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${winRate}%`, background: 'linear-gradient(90deg,#8A62FF,#5B2DD6)' }} />
                    </div>
                  </div>
                )}

                {(stats.onlineGames ?? 0) > 0 && (
                  <div className="mt-4 flex items-center gap-2 rounded-2xl px-3 py-2.5 bg-brand-50 border border-brand-100">
                    <Globe size={16} className="text-brand-700" />
                    <span className="font-bold text-ink">Online</span>
                    <span className="ml-auto text-sm font-bold text-ink-soft">
                      {stats.onlineGames} game{stats.onlineGames === 1 ? '' : 's'} · {stats.onlineWins ?? 0} win{stats.onlineWins === 1 ? '' : 's'} ·{' '}
                      <span className="text-brand-700">{Math.round(((stats.onlineWins ?? 0) / (stats.onlineGames ?? 1)) * 100)}%</span>
                    </span>
                  </div>
                )}
              </Card>

              {recentGames.length > 0 && (
                <Card className="p-5 self-start">
                  <h2 className="font-display font-bold text-lg text-ink mb-3">Recent games</h2>
                  <ul className="space-y-2">
                    {recentGames.map((g) => {
                      const won = (g.result === 'civilians') === (g.hostRole === 'civilian');
                      const imp = g.hostRole === 'imposter';
                      return (
                        <li key={g.id} className="flex items-center gap-3 im-tile px-3 py-2.5">
                          <span className={imp ? 'w-9 h-9 rounded-full flex items-center justify-center bg-danger-soft text-danger' : 'w-9 h-9 rounded-full flex items-center justify-center bg-brand-100 text-brand-700'}>
                            {imp ? <Drama size={17} /> : <UserRound size={17} />}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-ink truncate">{g.categoryName}</div>
                            <div className="text-xs font-bold text-ink-faint">{g.playerCount} players · {imp ? 'Impostor' : 'Civilian'}</div>
                          </div>
                          <span className={g.mode === 'online' ? 'im-chip' : 'im-chip !bg-white !text-ink-faint border border-brand-100'}>
                            {g.mode === 'online' && <Globe size={11} />}{g.mode === 'online' ? 'Online' : 'Local'}
                          </span>
                          <span className={won ? 'rounded-full px-2.5 py-1 font-display font-bold text-sm bg-ok-soft text-ok' : 'rounded-full px-2.5 py-1 font-display font-bold text-sm bg-danger-soft text-danger'}>
                            {won ? '+3' : '+1'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </Page>
  );
}
