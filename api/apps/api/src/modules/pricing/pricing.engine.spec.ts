import dayjs from 'dayjs';
import {
  percentHalfUp,
  priceBooking,
  refundPercentBps,
  type PricingEvent,
  type PricingSeat,
  type RefundTier,
} from './pricing.engine.js';

const bdt = (n: number) => Math.round(n * 100);

const EVENT: PricingEvent = {
  earlyBirdBps: 1200,
  earlyBirdEndsAt: dayjs('2027-01-01T00:00:00+06:00').toDate(),
  groupBps: 800,
  groupMinSeats: 4,
  serviceFeeBps: 250,
  serviceFeeMin: bdt(40),
  serviceFeeMax: bdt(150),
  vatBps: 500,
  coupons: [
    {
      code: 'STAGE15',
      percentBps: 1500,
      cap: bdt(600),
      minSubtotal: bdt(5000),
      endsAt: dayjs('2027-01-10T00:00:00+06:00').toDate(),
    },
  ],
};

const REFUND_TIERS: RefundTier[] = [
  { minHoursBefore: 72, percentBps: 9000 },
  { minHoursBefore: 24, percentBps: 5000 },
];

const SECTIONS = {
  VIP: { price: bdt(3500), earlyBird: false },
  GOLD: { price: bdt(2250), earlyBird: true },
  SILVER: { price: bdt(1275), earlyBird: true },
};

const seats = (...sections: (keyof typeof SECTIONS)[]): PricingSeat[] =>
  sections.map((section, i) => ({
    id: BigInt(i + 1),
    sectionInfo: SECTIONS[section],
  }));

const X = seats('GOLD', 'GOLD', 'SILVER', 'SILVER', 'SILVER');
const Y = seats('VIP', 'VIP', 'VIP', 'VIP', 'VIP', 'VIP');
const Z = seats('SILVER', 'SILVER', 'SILVER', 'SILVER');

const price = (seats: PricingSeat[], at: string) =>
  priceBooking(seats, EVENT, 'STAGE15', dayjs(at));

describe('priceBooking', () => {
  it('TC-08: early bird, coupon beats group', () => {
    const p = price(X, '2026-12-31T23:59:59+06:00');
    expect(p.earlyBird).toBe(bdt(999));
    expect(p.gross - p.earlyBird).toBe(bdt(7326));
    expect(p.discount).toBe(bdt(600));
    expect(p.appliedDiscount).toBe('COUPON');
    expect(p.serviceFee).toBe(bdt(150));
    expect(p.vat).toBe(bdt(343.8));
    expect(p.payable).toBe(bdt(7220));
  });

  it('TC-09: no early bird, group beats coupon', () => {
    const p = price(X, '2027-01-01T00:00:00+06:00');
    expect(p.earlyBird).toBe(0);
    expect(p.gross - p.earlyBird).toBe(bdt(8325));
    expect(p.discount).toBe(bdt(666));
    expect(p.appliedDiscount).toBe('GROUP');
    expect(p.serviceFee).toBe(bdt(150));
    expect(p.vat).toBe(bdt(390.45));
    expect(p.payable).toBe(bdt(8199));
  });

  it('TC-10: six VIP seats', () => {
    const p = price(Y, '2027-01-01T00:00:00+06:00');
    expect(p.discount).toBe(bdt(1680));
    expect(p.vat).toBe(bdt(973.5));
    expect(p.payable).toBe(bdt(20444));
  });

  it('TC-11: subtotal too low for the coupon', () => {
    const p = price(Z, '2026-12-31T23:59:59+06:00');
    expect(p.gross - p.earlyBird).toBe(bdt(4488));
    expect(p.discount).toBe(bdt(359.04));
    expect(p.serviceFee).toBe(bdt(103.22));
    expect(p.vat).toBe(bdt(211.61));
    expect(p.payable).toBe(bdt(4444));
  });

  it('TC-12: net price per seat adds up exactly', () => {
    const p = price(X, '2026-12-31T23:59:59+06:00');
    expect(p.seats.map((s) => s.net)).toEqual([
      bdt(1817.83),
      bdt(1817.84),
      bdt(1030.11),
      bdt(1030.11),
      bdt(1030.11),
    ]);
    expect(p.seats.reduce((sum, s) => sum + s.net, 0)).toBe(bdt(6726));
  });

  it('coupon code is ignored when not entered', () => {
    const p = priceBooking(X, EVENT, undefined, dayjs('2027-01-01T00:00:00+06:00'));
    expect(p.appliedDiscount).toBe('GROUP');
  });
});

describe('refunds', () => {
  const start = dayjs('2027-01-15T19:00:00+06:00');
  const { seats: priced } = price(X, '2026-12-31T23:59:59+06:00');
  const c1 = priced[0].net;
  const g3 = priced[4].net;

  it('TC-13: 90% at exactly 72 hours', () => {
    const bps = refundPercentBps({ startsAt: start.toDate(), refundTiers: REFUND_TIERS }, dayjs('2027-01-12T19:00:00+06:00'));
    expect(bps).toBe(9000);
    expect(percentHalfUp(c1, bps)).toBe(bdt(1636.05));
    expect(percentHalfUp(g3, bps)).toBe(bdt(927.1));
  });

  it('TC-13: 50% one second later', () => {
    const bps = refundPercentBps({ startsAt: start.toDate(), refundTiers: REFUND_TIERS }, dayjs('2027-01-12T19:00:01+06:00'));
    expect(bps).toBe(5000);
    expect(percentHalfUp(c1, bps)).toBe(bdt(908.92));
    expect(percentHalfUp(g3, bps)).toBe(bdt(515.06));
  });

  it('0% inside 24 hours', () => {
    expect(refundPercentBps({ startsAt: start.toDate(), refundTiers: REFUND_TIERS }, dayjs('2027-01-14T19:00:01+06:00'))).toBe(0);
  });
});
