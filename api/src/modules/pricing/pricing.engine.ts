export interface PricedSeat {
  label: string;
  row: string;
  number: number;
  sectionCode: string;
  pricePoisha: number;
}

export interface EarlyBirdRule {
  percentBps: number;
  sectionCodes: string[];
  before: Date;
}

export interface GroupRule {
  percentBps: number;
  minSeats: number;
}

export interface CouponRule {
  code: string;
  percentBps: number;
  capPoisha: number;
  minSubtotalPoisha: number;
  before: Date;
}

export interface Promotions {
  earlyBird?: EarlyBirdRule;
  group?: GroupRule;
  coupons: CouponRule[];
}

export interface FeeConfig {
  serviceFeeBps: number;
  serviceFeeMinPoisha: number;
  serviceFeeMaxPoisha: number;
  vatBps: number;
}

export type AppliedDiscount = 'NONE' | 'GROUP' | 'COUPON';

export interface PriceBreakdown {
  grossPoisha: number;
  earlyBirdPoisha: number;
  subtotalPoisha: number;
  discountPoisha: number;
  appliedDiscount: AppliedDiscount;
  serviceFeePoisha: number;
  vatPoisha: number;
  totalPoisha: number;
  payablePoisha: number;
  seats: SeatNetPrice[];
}

export interface SeatNetPrice {
  label: string;
  afterEarlyBirdPoisha: number;
  netPoisha: number;
}

const BPS = 10_000;
const POISHA_PER_BDT = 100;

// rounds half-up to the nearest poisha
export const percentHalfUp = (amountPoisha: number, bps: number): number =>
  Math.floor((amountPoisha * bps + BPS / 2) / BPS);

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
  at: Date,
  fees: FeeConfig,
): PriceBreakdown => {
  const ordered = [...seats].sort(compareSeats);

  const grossPoisha = ordered.reduce((sum, s) => sum + s.pricePoisha, 0);

  const early = promotions.earlyBird;
  const earlyActive = !!early && at.getTime() < early.before.getTime();
  const afterEarly = ordered.map((seat) => {
    const off =
      earlyActive && early.sectionCodes.includes(seat.sectionCode)
        ? percentHalfUp(seat.pricePoisha, early.percentBps)
        : 0;
    return seat.pricePoisha - off;
  });
  const subtotalPoisha = afterEarly.reduce((sum, p) => sum + p, 0);
  const earlyBirdPoisha = grossPoisha - subtotalPoisha;

  // only the larger discount; a tie goes to group
  const group = promotions.group;
  const groupDiscount =
    group && ordered.length >= group.minSeats ? percentHalfUp(subtotalPoisha, group.percentBps) : 0;

  const coupon = couponCode
    ? promotions.coupons.find((c) => c.code.toUpperCase() === couponCode.toUpperCase())
    : undefined;
  const couponEligible =
    !!coupon &&
    subtotalPoisha >= coupon.minSubtotalPoisha &&
    at.getTime() < coupon.before.getTime();
  const couponDiscount = couponEligible
    ? Math.min(percentHalfUp(subtotalPoisha, coupon.percentBps), coupon.capPoisha)
    : 0;

  let discountPoisha = 0;
  let appliedDiscount: AppliedDiscount = 'NONE';
  if (groupDiscount > 0 && groupDiscount >= couponDiscount) {
    discountPoisha = groupDiscount;
    appliedDiscount = 'GROUP';
  } else if (couponDiscount > 0) {
    discountPoisha = couponDiscount;
    appliedDiscount = 'COUPON';
  }

  const afterDiscount = subtotalPoisha - discountPoisha;
  const serviceFeePoisha = Math.min(
    Math.max(percentHalfUp(afterDiscount, fees.serviceFeeBps), fees.serviceFeeMinPoisha),
    fees.serviceFeeMaxPoisha,
  );

  const vatPoisha = percentHalfUp(afterDiscount + serviceFeePoisha, fees.vatBps);

  const totalPoisha = afterDiscount + serviceFeePoisha + vatPoisha;
  const payablePoisha = roundToWholeBdt(totalPoisha);

  const shares = allocateProportionally(discountPoisha, afterEarly);
  const seatPrices: SeatNetPrice[] = ordered.map((seat, index) => ({
    label: seat.label,
    afterEarlyBirdPoisha: afterEarly[index],
    netPoisha: afterEarly[index] - shares[index],
  }));

  return {
    grossPoisha,
    earlyBirdPoisha,
    subtotalPoisha,
    discountPoisha,
    appliedDiscount,
    serviceFeePoisha,
    vatPoisha,
    totalPoisha,
    payablePoisha,
    seats: seatPrices,
  };
};

export interface RefundTier {
  minHoursBefore: number;
  percentBps: number;
}

// below all tiers the refund is 0
export const refundPercentBps = (tiers: RefundTier[], eventStart: Date, at: Date): number => {
  const hoursLeft = (eventStart.getTime() - at.getTime()) / 3_600_000;
  const sorted = [...tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore);
  const tier = sorted.find((t) => hoursLeft >= t.minHoursBefore);
  return tier ? tier.percentBps : 0;
};

export const refundSeat = (netPoisha: number, bps: number): number => percentHalfUp(netPoisha, bps);
