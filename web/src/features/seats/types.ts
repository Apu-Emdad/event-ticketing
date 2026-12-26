export type SeatStatus = 'FREE' | 'HELD' | 'SOLD';

export interface Seat {
  uid: string;
  number: number;
  status: SeatStatus;
}

export interface SeatRow {
  name: string;
  seats: Seat[];
}

export interface Section {
  uid: string;
  name: string;
  // in poisha
  price: number;
  rows: SeatRow[];
}

export interface EventInfo {
  uid: string;
  name: string;
  venueName: string;
  startsAt: string;
  maxSeatsPerBooking: number;
}

export interface SeatMap {
  event: EventInfo;
  sections: Section[];
}

export interface SeatChange {
  seatUid: string;
  status: SeatStatus;
}

export interface HoldParams {
  eventUid: string;
  seatUids: string[];
  idempotencyKey: string;
}

export interface Hold {
  bookingUid: string;
  expiresAt: string;
}

export interface Violation {
  rule: 'MAX_SEATS' | 'LONELY_SEAT' | 'SEAT_TAKEN';
  seatUids: string[];
  message: string;
}

export class HoldError extends Error {
  constructor(readonly violations: Violation[]) {
    super('These seats can not be held');
  }
}

export interface SeatListener {
  onChange: (changes: SeatChange[]) => void;
  onConnection: (online: boolean) => void;
}
