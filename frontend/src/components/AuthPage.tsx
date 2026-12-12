import { useState, type FormEvent } from 'react';
import { loginUser, registerUser } from '../lib/api';
import type { AuthSession } from '../types/api';
import { BrandLogo } from './BrandLogo';

type AuthMode = 'login' | 'register';

interface AuthPageProps {
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function switchMode(nextMode: AuthMode): void {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
  }

  function validateForm(): string | null {
    if (mode === 'register' && name.trim().length === 0) {
      return 'Name, email, and password are required';
    }
    if (email.trim().length === 0 || password.trim().length === 0) {
      return mode === 'register'
        ? 'Name, email, and password are required'
        : 'Email and password are required';
    }
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    const trimmedEmail = email.trim();
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        const session = await loginUser({ email: trimmedEmail, password });
        onAuthenticated(session);
        return;
      }

      await registerUser({
        name: name.trim(),
        email: trimmedEmail,
        password,
      });

      try {
        const session = await loginUser({ email: trimmedEmail, password });
        onAuthenticated(session);
      } catch {
        setMode('login');
        setPassword('');
        setInfoMessage(
          'Your account was created, but automatic sign-in failed. Please sign in to continue.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#FFF4F1] via-white to-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-200/90 bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          <h1 className="mb-3 flex justify-center">
            <BrandLogo size="lg" />
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Discover and book live concerts, conferences, sports, and theatre events.
          </p>
        </div>

        <div
          className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="Authentication mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`rounded-lg py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => switchMode('register')}
            className={`rounded-lg py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Register
          </button>
        </div>

        {infoMessage && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {infoMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-name"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Full Name
              </label>
              <input
                id="auth-name"
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alice Johnson"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Email
            </label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alice@example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Password
            </label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-[#D4351C] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#B82B15] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
