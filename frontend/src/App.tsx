import { AppShell } from './components/AppShell';
import { AuthPage } from './components/AuthPage';
import { AuthProvider, useAuth } from './context/AuthContext';

function AppContent() {
  const { user, token, setAuthenticatedSession, logout } = useAuth();

  if (!user || !token) {
    return <AuthPage onAuthenticated={setAuthenticatedSession} />;
  }

  return <AppShell user={user} token={token} onLogout={logout} />;
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
