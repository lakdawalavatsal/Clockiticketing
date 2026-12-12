import type {
  AuthSession,
  BookingMutationResponse,
  BookingsListResponse,
  DeleteEventResponse,
  EventInput,
  EventMutationResponse,
  EventSearchFilters,
  EventsResponse,
  LoginInput,
  RegisterInput,
  RegisterResponse,
} from '../types/api';

export function normalizeApiBaseUrl(rawBaseUrl: string | undefined): string {
  return (rawBaseUrl ?? '').trim().replace(/\/+$/, '');
}

export function buildApiUrl(
  path: string,
  rawBaseUrl: string | undefined = import.meta.env.VITE_API_BASE_URL
): string {
  const baseUrl = normalizeApiBaseUrl(rawBaseUrl);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string;
}

async function requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(buildApiUrl(path), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const rawText = await response.text();
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorMessage =
      typeof parsed === 'object' &&
      parsed !== null &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `Request failed with status ${response.status}`;

    throw new ApiError(errorMessage, response.status);
  }

  return parsed as T;
}

export function registerUser(input: RegisterInput): Promise<RegisterResponse> {
  return requestJson<RegisterResponse>('/api/auth/register', {
    method: 'POST',
    body: input,
  });
}

export function loginUser(input: LoginInput): Promise<AuthSession> {
  return requestJson<AuthSession>('/api/auth/login', {
    method: 'POST',
    body: input,
  });
}

export function fetchUpcomingEvents(token: string): Promise<EventsResponse> {
  return requestJson<EventsResponse>('/api/events', { token });
}

export function searchEvents(
  token: string,
  filters: EventSearchFilters
): Promise<EventsResponse> {
  const params = new URLSearchParams();
  const entries: Array<[keyof EventSearchFilters, string | undefined]> = [
    ['name', filters.name],
    ['venue', filters.venue],
    ['category', filters.category],
    ['startDate', filters.startDate],
    ['endDate', filters.endDate],
    ['minPrice', filters.minPrice],
    ['maxPrice', filters.maxPrice],
  ];

  for (const [key, rawValue] of entries) {
    const trimmed = rawValue?.trim();
    if (trimmed) {
      params.set(key, trimmed);
    }
  }

  const queryString = params.toString();
  const path = queryString ? `/api/events/search?${queryString}` : '/api/events';
  return requestJson<EventsResponse>(path, { token });
}

export function bookEventTickets(
  token: string,
  eventId: number,
  tickets: number
): Promise<BookingMutationResponse> {
  return requestJson<BookingMutationResponse>(`/api/events/${eventId}/book`, {
    method: 'POST',
    body: { tickets },
    token,
  });
}

export function fetchMyBookings(token: string): Promise<BookingsListResponse> {
  return requestJson<BookingsListResponse>('/api/bookings/me', { token });
}

export function cancelBooking(
  token: string,
  bookingId: number
): Promise<BookingMutationResponse> {
  return requestJson<BookingMutationResponse>(`/api/bookings/${bookingId}/cancel`, {
    method: 'POST',
    token,
  });
}

export function createEvent(
  token: string,
  input: EventInput
): Promise<EventMutationResponse> {
  return requestJson<EventMutationResponse>('/api/events', {
    method: 'POST',
    body: input,
    token,
  });
}

export function updateEvent(
  token: string,
  eventId: number,
  input: EventInput
): Promise<EventMutationResponse> {
  return requestJson<EventMutationResponse>(`/api/events/${eventId}`, {
    method: 'PUT',
    body: input,
    token,
  });
}

export function deleteEvent(
  token: string,
  eventId: number
): Promise<DeleteEventResponse> {
  return requestJson<DeleteEventResponse>(`/api/events/${eventId}`, {
    method: 'DELETE',
    token,
  });
}

export function addEventSeats(
  token: string,
  eventId: number,
  seats: number
): Promise<EventMutationResponse> {
  return requestJson<EventMutationResponse>(`/api/events/${eventId}/add-seats`, {
    method: 'POST',
    body: { seats },
    token,
  });
}
