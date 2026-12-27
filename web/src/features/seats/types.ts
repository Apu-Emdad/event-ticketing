export type SeatStatus = 'FREE' | 'HELD' | 'SOLD';

export interface Seat {
  uid: string;
  row: string;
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
  price: number;
  rows: SeatRow[];
}

export interface EventInfo {
  uid: string;
  name: string;
  startsAt: string;
  maxSeatsPerBooking: number;
  venueInfo: { name: string };
}

export interface SeatMap {
  version: number;
  eventInfo: EventInfo;
  sections: Section[];
}

export interface SeatMapResponse extends Omit<SeatMap, 'sections'> {
  sections: (Omit<Section, 'rows'> & { seats: Seat[] })[];
}

export interface SeatUpdate {
  version: number;
  changes: { seatUid: string; status: SeatStatus }[];
}

export interface HoldParams {
  eventUid: string;
  seatUids: string[];
  couponCode: string;
  idempotencyKey: string;
}

export interface Violation {
  rule: 'MAX_SEATS' | 'LONELY_SEAT' | 'SEAT_TAKEN';
  seats: { uid: string; label: string }[];
  message: string;
}
