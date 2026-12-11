import { useState } from 'react';
import type { User } from '../types/api';
import { EventsSection } from './EventsSection';

type ActiveTab = 'events' | 'bookings' | 'admin';

interface AppShellProps {
  user: User;
  token: string;
  onLogout: () => void;
}

const SECTION_DESCRIPTIONS: Record<Exclude<ActiveTab, 'events'>, { title: string; subtitle: string }> = {
  bookings: {
    title: 'My Bookings',
    subtitle: 'Your booked tickets and cancellation options will appear here in Milestone 3.',
  },
  admin: {
    title: 'Admin Dashboard',
    subtitle: 'Event creation, updates, deletion, and seat management will appear here in Milestone 4.',
  },
};

export function AppShell({ user, token, onLogout }: AppShellProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('events');

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'events', label: 'Events' },
    { id: 'bookings', label: 'My Bookings' },
    ...(user.role === 'admin' ? [{ id: 'admin' as const, label: 'Admin' }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
                EP
              </span>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                EventPass
              </span>
            </div>

            <nav aria-label="Primary navigation" className="flex items-center gap-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                    activeTab === item.id
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-sm">
              <span className="font-medium text-slate-800">{user.name}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                  user.role === 'admin'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-indigo-100 text-indigo-700'
                }`}
              >
                {user.role}
              </span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {activeTab === 'events' ? (
          <EventsSection token={token} />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-slate-900">
              {SECTION_DESCRIPTIONS[activeTab].title}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {SECTION_DESCRIPTIONS[activeTab].subtitle}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
