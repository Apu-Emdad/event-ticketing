import {
  priceBooking,
  refundPercentBps,
  refundSeat,
  type FeeConfig,
  type PricedSeat,
  type Promotions,
  type RefundTier,
} from './pricing.engine.js';

const bdt = (n: number) => Math.round(n * 100);

const PROMOTIONS: Promotions = {
  earlyBird: {
    percentBps: 1200,
    sectionCodes: ['GOLD', 'SILVER'],
    before: new Date('2027-01-01T00:00:00+06:00'),
  },
  group: { percentBps: 800, minSeats: 4 },
  coupons: [
    {
      code: 'STAGE15',
      percentBps: 1500,
      capPoisha: bdt(600),
      minSubtotalPoisha: bdt(5000),
      before: new Date('2027-01-10T00:00:00+06:00'),
    },
  ],
};

const FEES: FeeConfig = {
  serviceFeeBps: 250,
  serviceFeeMinPoisha: bdt(40),
  serviceFeeMaxPoisha: bdt(150),
  vatBps: 500,
};

const REFUND_TIERS: RefundTier[] = [
  { minHoursBefore: 72, percentBps: 9000 },
  { minHoursBefore: 24, percentBps: 5000 },
];

const PRICE = { VIP: bdt(3500), GOLD: bdt(2250), SILVER: bdt(1275) };

const seat = (label: string, sectionCode: keyof typeof PRICE): PricedSeat => {
  const [row, number] = label.split('-');
  return { label, row, number: Number(number), sectionCode, pricePoisha: PRICE[sectionCode] };
};

const X = [
  seat('C-1', 'GOLD'),
  seat('C-2', 'GOLD'),
  seat('G-1', 'SILVER'),
  seat('G-2', 'SILVER'),
  seat('G-3', 'SILVER'),
];
const Y = ['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6'].map((l) => seat(l, 'VIP'));
const Z = ['H-1', 'H-2', 'H-3', 'H-4'].map((l) => seat(l, 'SILVER'));

const price = (seats: PricedSeat[], at: string, coupon: string | null = 'STAGE15') =>
  priceBooking(seats, PROMOTIONS, coupon, new Date(at), FEES);

describe('priceBooking', () => {
  it('TC-08: early bird, coupon beats group', () => {
    const p = price(X, '2026-12-31T23:59:59+06:00');
    expect(p.earlyBirdPoisha).toBe(bdt(999));
    expect(p.subtotalPoisha).toBe(bdt(7326));
    expect(p.discountPoisha).toBe(bdt(600));
    expect(p.appliedDiscount).toBe('COUPON');
    expect(p.serviceFeePoisha).toBe(bdt(150));
    expect(p.vatPoisha).toBe(bdt(343.8));
    expect(p.payablePoisha).toBe(bdt(7220));
  });

  it('TC-09: no early bird, group beats coupon', () => {
    const p = price(X, '2027-01-01T00:00:00+06:00');
    expect(p.earlyBirdPoisha).toBe(0);
    expect(p.subtotalPoisha).toBe(bdt(8325));
    expect(p.discountPoisha).toBe(bdt(666));
    expect(p.appliedDiscount).toBe('GROUP');
    expect(p.serviceFeePoisha).toBe(bdt(150));
    expect(p.vatPoisha).toBe(bdt(390.45));
    expect(p.payablePoisha).toBe(bdt(8199));
  });

  it('TC-10: six VIP seats', () => {
    const p = price(Y, '2027-01-01T00:00:00+06:00');
    expect(p.discountPoisha).toBe(bdt(1680));
    expect(p.vatPoisha).toBe(bdt(973.5));
    expect(p.payablePoisha).toBe(bdt(20444));
  });

  it('TC-11: subtotal too low for the coupon', () => {
    const p = price(Z, '2026-12-31T23:59:59+06:00');
    expect(p.subtotalPoisha).toBe(bdt(4488));
    expect(p.discountPoisha).toBe(bdt(359.04));
    expect(p.serviceFeePoisha).toBe(bdt(103.22));
    expect(p.vatPoisha).toBe(bdt(211.61));
    expect(p.payablePoisha).toBe(bdt(4444));
  });

  it('TC-12: net price per seat adds up exactly', () => {
    const p = price(X, '2026-12-31T23:59:59+06:00');
    const net = Object.fromEntries(p.seats.map((s) => [s.label, s.netPoisha]));
    expect(net['C-1']).toBe(bdt(1817.83));
    expect(net['C-2']).toBe(bdt(1817.84));
    expect(net['G-1']).toBe(bdt(1030.11));
    expect(net['G-2']).toBe(bdt(1030.11));
    expect(net['G-3']).toBe(bdt(1030.11));
    expect(p.seats.reduce((sum, s) => sum + s.netPoisha, 0)).toBe(bdt(6726));
  });

  it('coupon code is ignored when not entered', () => {
    const p = price(X, '2027-01-01T00:00:00+06:00', null);
    expect(p.appliedDiscount).toBe('GROUP');
  });
});

describe('refunds', () => {
  const start = new Date('2027-01-15T19:00:00+06:00');
  const net = (label: string) =>
    price(X, '2026-12-31T23:59:59+06:00').seats.find((s) => s.label === label)!.netPoisha;

  it('TC-13: 90% at exactly 72 hours', () => {
    const bps = refundPercentBps(REFUND_TIERS, start, new Date('2027-01-12T19:00:00+06:00'));
    expect(bps).toBe(9000);
    expect(refundSeat(net('C-1'), bps)).toBe(bdt(1636.05));
    expect(refundSeat(net('G-3'), bps)).toBe(bdt(927.1));
  });

  it('TC-13: 50% one second later', () => {
    const bps = refundPercentBps(REFUND_TIERS, start, new Date('2027-01-12T19:00:01+06:00'));
    expect(bps).toBe(5000);
    expect(refundSeat(net('C-1'), bps)).toBe(bdt(908.92));
    expect(refundSeat(net('G-3'), bps)).toBe(bdt(515.06));
  });

  it('0% inside 24 hours', () => {
    expect(refundPercentBps(REFUND_TIERS, start, new Date('2027-01-14T19:00:01+06:00'))).toBe(0);
  });
});
