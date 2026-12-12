import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApiUrl, normalizeApiBaseUrl } from '../lib/api';

describe('API base URL resolution for deployed builds', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('normalizes trailing slashes and whitespace from VITE_API_BASE_URL', () => {
    expect(normalizeApiBaseUrl(undefined)).toBe('');
    expect(normalizeApiBaseUrl('  ')).toBe('');
    expect(normalizeApiBaseUrl(' https://clockiticketing-api.onrender.com/ ')).toBe(
      'https://clockiticketing-api.onrender.com'
    );
    expect(buildApiUrl('/api/events', 'https://clockiticketing-api.onrender.com/')).toBe(
      'https://clockiticketing-api.onrender.com/api/events'
    );
    expect(buildApiUrl('/api/events', '')).toBe('/api/events');
  });

  it('uses import.meta.env.VITE_API_BASE_URL when sending API requests', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://clockiticketing-api.onrender.com/');
    vi.resetModules();

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const { fetchUpcomingEvents } = await import('../lib/api');
    await fetchUpcomingEvents('deployed-jwt');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://clockiticketing-api.onrender.com/api/events',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer deployed-jwt',
        }),
      })
    );
  });
});
