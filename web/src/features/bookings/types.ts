export type BookingStatus =
  'HELD' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUND_DUE';

export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED';

export interface Payment {
  paymentRef: string;
  status: PaymentStatus;
}

export interface BookingSeat {
  uid: string;
  price: number;
  seatInfo: {
    uid: string;
    row: string;
    number: number;
    sectionInfo: { name: string };
  };
}

// every amount is in poisha
export interface Booking {
  uid: string;
  status: BookingStatus;
  heldAt: string;
  expiresAt: string;
  couponCode: string | null;
  appliedDiscount: 'NONE' | 'GROUP' | 'COUPON';
  gross: number;
  earlyBird: number;
  discount: number;
  serviceFee: number;
  vat: number;
  payable: number;
  eventInfo: { uid: string; name: string; startsAt: string };
  seats: BookingSeat[];
  // newest first
  payments: Payment[];
}

export interface BookingResult {
  // null when there is no such booking
  booking: Booking | null;
  // server time minus browser time, in ms
  clockOffset: number;
}
