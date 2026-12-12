import { useState } from 'react';
import type { User } from '../types/api';
import { AdminSection } from './AdminSection';
import { BookingsSection } from './BookingsSection';
import { BrandLogo } from './BrandLogo';
import { EventsSection } from './EventsSection';

type ActiveTab = 'events' | 'bookings' | 'admin';

interface AppShellProps {
  user: User;
  token: string;
  onLogout: () => void;
}

export function AppShell({ user, token, onLogout }: AppShellProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('events');

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'events', label: 'Events' },
    { id: 'bookings', label: 'My Bookings' },
    ...(user.role === 'admin' ? [{ id: 'admin' as const, label: 'Admin' }] : []),
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-6">
            <BrandLogo size="sm" />

            <nav aria-label="Primary navigation" className="flex items-center gap-1.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] ${
                    activeTab === item.id
                      ? 'bg-[#FEF1EE] text-[#B82B15] ring-1 ring-[#FAD4CC]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm">
              <span className="font-medium text-slate-800">{user.name}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                  user.role === 'admin'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-[#FEF1EE] text-[#B82B15]'
                }`}
              >
                {user.role}
              </span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C]"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {activeTab === 'events' ? (
          <EventsSection
            token={token}
            onOpenMyBookings={() => setActiveTab('bookings')}
          />
        ) : activeTab === 'bookings' ? (
          <BookingsSection token={token} />
        ) : user.role === 'admin' ? (
          <AdminSection token={token} />
        ) : null}
      </main>
    </div>
  );
}
