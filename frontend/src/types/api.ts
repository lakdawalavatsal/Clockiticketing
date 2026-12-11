export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface AuthSession {
  token: string;
  user: User;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterResponse {
  user: User;
}

export interface EventItem {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface EventsResponse {
  events: EventItem[];
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
}

export interface BookingItem {
  id: number;
  userId: number;
  eventId: number;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  status: 'confirmed' | 'cancelled' | string;
  bookedAt: string;
}

export interface BookingWithEvent extends BookingItem {
  event: EventItem;
}

export interface BookingsListResponse {
  bookings: BookingWithEvent[];
}

export interface BookingMutationResponse {
  booking: BookingItem;
  event: EventItem;
}

export interface EventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface EventMutationResponse {
  event: EventItem;
}

export interface DeleteEventResponse {
  message: string;
}
