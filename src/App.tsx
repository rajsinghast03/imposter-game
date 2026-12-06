import { useReducer } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { gameReducer, makeInitialState } from './game/reducer';
import { AuthGate } from './components/AuthGate';
import { HomeScreen } from './screens/HomeScreen';
import { SetupScreen } from './screens/SetupScreen';
import { GameScreen } from './screens/GameScreen';
import { StatsScreen } from './screens/StatsScreen';
import { CategoriesScreen } from './screens/CategoriesScreen';
import { OnlineHomeScreen } from './screens/OnlineHomeScreen';
import { RoomScreen } from './screens/RoomScreen';
import { OFFLINE } from './lib/firebase';
import { MusicPlayer } from './components/MusicPlayer';

function App() {
  const { user, signInWithGoogle, signInAnonymously } = useAuth();
  const [gameState, dispatch] = useReducer(gameReducer, undefined, makeInitialState);

  return (
    <AuthGate user={user} onGoogle={signInWithGoogle} onAnon={signInAnonymously}>
      {user && (
        <Routes>
          <Route path="/" element={<HomeScreen user={user} />} />
          <Route
            path="/setup"
            element={<SetupScreen state={gameState} dispatch={dispatch} user={user} />}
          />
          <Route
            path="/game"
            element={<GameScreen state={gameState} dispatch={dispatch} user={user} />}
          />
          <Route path="/stats" element={<StatsScreen user={user} />} />
          <Route path="/categories" element={<CategoriesScreen user={user} />} />
          {!OFFLINE && <Route path="/online" element={<OnlineHomeScreen user={user} />} />}
          {!OFFLINE && <Route path="/room/:code" element={<RoomScreen user={user} />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
      {/* Outside <Routes> so music keeps playing across screens. Room-sync needs the uid. */}
      {user && <MusicPlayer uid={user.uid} />}
    </AuthGate>
  );
}

export default App;
