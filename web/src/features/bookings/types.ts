export type BookingStatus =
  'HELD' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUND_DUE';

export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED';

export interface Payment {
  paymentRef: string;
  status: PaymentStatus;
}

export interface WebhookEvent {
  outcome: string;
  rawBody: string;
}

export interface BookingSeat {
  uid: string;
  price: number;
  earlyBird: number;
  net: number;
  cancelledAt: string | null;
  refund: number | null;
  seatInfo: {
    uid: string;
    row: string;
    number: number;
    sectionInfo: { name: string };
  };
  ticketInfo: { uid: string } | null;
}

export interface Booking {
  uid: string;
  status: BookingStatus;
  heldAt: string;
  expiresAt: string;
  paidAt: string | null;
  couponCode: string | null;
  appliedDiscount: 'NONE' | 'GROUP' | 'COUPON';
  gross: number;
  earlyBird: number;
  discount: number;
  serviceFee: number;
  vat: number;
  payable: number;
  refundBps: number;
  userInfo: { email: string };
  eventInfo: { uid: string; name: string; startsAt: string };
  seats: BookingSeat[];
  payments: Payment[];
  webhookEvents?: WebhookEvent[];
}

export interface BookingResult {
  booking: Booking | null;
  clockOffset: number;
}

export interface BookingList {
  total: number;
  bookings: Booking[];
  clockOffset: number;
}

export interface CancelParams {
  bookingUid: string;
  seatUids: string[];
}
