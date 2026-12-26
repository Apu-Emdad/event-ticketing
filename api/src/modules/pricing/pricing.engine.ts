import type { Dayjs } from 'dayjs';

export interface PricedSeat {
  label: string;
  row: string;
  number: number;
  sectionCode: string;
  price: number;
}

export interface EarlyBirdRule {
  percentBps: number;
  sectionCodes: string[];
  before: Dayjs;
}

export interface GroupRule {
  percentBps: number;
  minSeats: number;
}

export interface CouponRule {
  code: string;
  percentBps: number;
  cap: number;
  minSubtotal: number;
  before: Dayjs;
}

export interface Promotions {
  earlyBird?: EarlyBirdRule;
  group?: GroupRule;
  coupons: CouponRule[];
}

export interface FeeConfig {
  serviceFeeBps: number;
  serviceFeeMin: number;
  serviceFeeMax: number;
  vatBps: number;
}

export type AppliedDiscount = 'NONE' | 'GROUP' | 'COUPON';

export interface PriceBreakdown {
  gross: number;
  earlyBird: number;
  subtotal: number;
  discount: number;
  appliedDiscount: AppliedDiscount;
  serviceFee: number;
  vat: number;
  total: number;
  payable: number;
  seats: SeatNetPrice[];
}

export interface SeatNetPrice {
  label: string;
  afterEarlyBird: number;
  net: number;
}

const BPS = 10_000;
const POISHA_PER_BDT = 100;

// rounds half-up to the nearest poisha
export const percentHalfUp = (amount: number, bps: number): number =>
  Math.floor((amount * bps + BPS / 2) / BPS);

export const roundToWholeBdt = (poisha: number): number =>
  Math.floor((poisha + POISHA_PER_BDT / 2) / POISHA_PER_BDT) * POISHA_PER_BDT;

export const compareSeats = (a: PricedSeat, b: PricedSeat): number =>
  a.row === b.row ? a.number - b.number : a.row < b.row ? -1 : 1;

// shares add up to exactly `total`
export const allocateProportionally = (total: number, weights: number[]): number[] => {
  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  if (weightSum === 0) return weights.map(() => 0);

  const total_ = BigInt(total);
  const sum_ = BigInt(weightSum);
  const shares = weights.map((w) => Number((total_ * BigInt(w)) / sum_));
  const remainders = weights.map((w) => (total_ * BigInt(w)) % sum_);

  let leftover = total - shares.reduce((sum, s) => sum + s, 0);
  const order = weights
    .map((_, index) => index)
    .sort((a, b) => {
      if (remainders[a] === remainders[b]) return a - b;
      return remainders[a] > remainders[b] ? -1 : 1;
    });

  for (const index of order) {
    if (leftover <= 0) break;
    shares[index] += 1;
    leftover -= 1;
  }
  return shares;
};

export const priceBooking = (
  seats: PricedSeat[],
  promotions: Promotions,
  couponCode: string | null,
  at: Dayjs,
  fees: FeeConfig,
): PriceBreakdown => {
  const ordered = [...seats].sort(compareSeats);

  const gross = ordered.reduce((sum, s) => sum + s.price, 0);

  const early = promotions.earlyBird;
  const earlyActive = !!early && at.isBefore(early.before);
  const afterEarly = ordered.map((seat) => {
    const off =
      earlyActive && early.sectionCodes.includes(seat.sectionCode)
        ? percentHalfUp(seat.price, early.percentBps)
        : 0;
    return seat.price - off;
  });
  const subtotal = afterEarly.reduce((sum, p) => sum + p, 0);
  const earlyBird = gross - subtotal;

  // only the larger discount; a tie goes to group
  const group = promotions.group;
  const groupDiscount =
    group && ordered.length >= group.minSeats ? percentHalfUp(subtotal, group.percentBps) : 0;

  const coupon = couponCode
    ? promotions.coupons.find((c) => c.code.toUpperCase() === couponCode.toUpperCase())
    : undefined;
  const couponEligible =
    !!coupon &&
    subtotal >= coupon.minSubtotal &&
    at.isBefore(coupon.before);
  const couponDiscount = couponEligible
    ? Math.min(percentHalfUp(subtotal, coupon.percentBps), coupon.cap)
    : 0;

  let discount = 0;
  let appliedDiscount: AppliedDiscount = 'NONE';
  if (groupDiscount > 0 && groupDiscount >= couponDiscount) {
    discount = groupDiscount;
    appliedDiscount = 'GROUP';
  } else if (couponDiscount > 0) {
    discount = couponDiscount;
    appliedDiscount = 'COUPON';
  }

  const afterDiscount = subtotal - discount;
  const serviceFee = Math.min(
    Math.max(percentHalfUp(afterDiscount, fees.serviceFeeBps), fees.serviceFeeMin),
    fees.serviceFeeMax,
  );

  const vat = percentHalfUp(afterDiscount + serviceFee, fees.vatBps);

  const total = afterDiscount + serviceFee + vat;
  const payable = roundToWholeBdt(total);

  const shares = allocateProportionally(discount, afterEarly);
  const seatPrices: SeatNetPrice[] = ordered.map((seat, index) => ({
    label: seat.label,
    afterEarlyBird: afterEarly[index],
    net: afterEarly[index] - shares[index],
  }));

  return {
    gross,
    earlyBird,
    subtotal,
    discount,
    appliedDiscount,
    serviceFee,
    vat,
    total,
    payable,
    seats: seatPrices,
  };
};

export interface RefundTier {
  minHoursBefore: number;
  percentBps: number;
}

// below all tiers the refund is 0
export const refundPercentBps = (tiers: RefundTier[], eventStart: Dayjs, at: Dayjs): number => {
  const hoursLeft = eventStart.diff(at, 'hour', true);
  const sorted = [...tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore);
  const tier = sorted.find((t) => hoursLeft >= t.minHoursBefore);
  return tier ? tier.percentBps : 0;
};

export const refundSeat = (net: number, bps: number): number => percentHalfUp(net, bps);
