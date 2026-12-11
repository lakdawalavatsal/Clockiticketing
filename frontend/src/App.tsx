import { AppShell } from './components/AppShell';
import { AuthPage } from './components/AuthPage';
import { AuthProvider, useAuth } from './context/AuthContext';

function AppContent() {
  const { user, setAuthenticatedSession, logout } = useAuth();

  if (!user) {
    return <AuthPage onAuthenticated={setAuthenticatedSession} />;
  }

  return <AppShell user={user} onLogout={logout} />;
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
