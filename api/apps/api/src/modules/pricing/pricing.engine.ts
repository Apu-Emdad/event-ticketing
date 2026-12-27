import dayjs, { type Dayjs } from 'dayjs';

export interface PricingSeat {
  id: bigint;
  sectionInfo: { price: number; earlyBird: boolean };
}

export interface PricingEvent {
  earlyBirdBps: number;
  earlyBirdEndsAt: Date;
  groupBps: number;
  groupMinSeats: number;
  serviceFeeBps: number;
  serviceFeeMin: number;
  serviceFeeMax: number;
  vatBps: number;
  coupons: {
    code: string;
    percentBps: number;
    cap: number;
    minSubtotal: number;
    endsAt: Date;
  }[];
}

// rounds half-up to the nearest poisha, 10000 bps is 100%
export const percentHalfUp = (amount: number, bps: number) =>
  Math.round((amount * bps) / 10_000);

// splits the discount by seat price; leftover poisha go to the largest remainders
const splitDiscount = (
  discount: number,
  prices: number[],
  subtotal: number,
) => {
  if (discount === 0) return prices.map(() => 0);

  const shares = prices.map((p) => Math.floor((discount * p) / subtotal));
  const leftover = discount - shares.reduce((sum, s) => sum + s, 0);

  prices
    .map((p, index) => ({ index, remainder: (discount * p) % subtotal }))
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, leftover)
    .forEach(({ index }) => (shares[index] += 1));

  return shares;
};

export const priceBooking = (
  seats: PricingSeat[],
  event: PricingEvent,
  couponCode: string | undefined,
  at: Dayjs = dayjs(),
) => {
  const earlyActive = at.isBefore(event.earlyBirdEndsAt);
  const earlyBirds = seats.map(({ sectionInfo }) =>
    earlyActive && sectionInfo.earlyBird
      ? percentHalfUp(sectionInfo.price, event.earlyBirdBps)
      : 0,
  );

  const gross = seats.reduce((sum, s) => sum + s.sectionInfo.price, 0);
  const earlyBird = earlyBirds.reduce((sum, e) => sum + e, 0);
  const subtotal = gross - earlyBird;

  const groupDiscount =
    seats.length >= event.groupMinSeats
      ? percentHalfUp(subtotal, event.groupBps)
      : 0;

  const coupon = event.coupons.find(
    (c) =>
      c.code.toUpperCase() === couponCode?.toUpperCase() &&
      subtotal >= c.minSubtotal &&
      at.isBefore(c.endsAt),
  );
  const couponDiscount = coupon
    ? Math.min(percentHalfUp(subtotal, coupon.percentBps), coupon.cap)
    : 0;

  // only the larger discount; a tie goes to group
  const discount = Math.max(groupDiscount, couponDiscount);
  let appliedDiscount: 'NONE' | 'GROUP' | 'COUPON' = 'NONE';
  if (couponDiscount > groupDiscount) appliedDiscount = 'COUPON';
  else if (groupDiscount > 0) appliedDiscount = 'GROUP';

  const afterDiscount = subtotal - discount;
  const serviceFee = Math.min(
    Math.max(
      percentHalfUp(afterDiscount, event.serviceFeeBps),
      event.serviceFeeMin,
    ),
    event.serviceFeeMax,
  );
  const vat = percentHalfUp(afterDiscount + serviceFee, event.vatBps);

  // whole BDT
  const payable = Math.round((afterDiscount + serviceFee + vat) / 100) * 100;

  const seatPrices = seats.map((s, i) => s.sectionInfo.price - earlyBirds[i]);
  const shares = splitDiscount(discount, seatPrices, subtotal);

  return {
    gross,
    earlyBird,
    discount,
    appliedDiscount,
    serviceFee,
    vat,
    payable,
    seats: seats.map((seat, i) => ({
      seatId: seat.id,
      price: seat.sectionInfo.price,
      earlyBird: earlyBirds[i],
      net: seatPrices[i] - shares[i],
    })),
  };
};

export interface RefundTier {
  minHoursBefore: number;
  percentBps: number;
}

// tiers must be ordered from most hours to least; below all tiers the refund is 0
export const refundPercentBps = (
  event: { startsAt: Date; refundTiers: RefundTier[] },
  at: Dayjs = dayjs(),
) => {
  const hoursLeft = dayjs(event.startsAt).diff(at, 'hour', true);
  return (
    event.refundTiers.find((t) => hoursLeft >= t.minHoursBefore)?.percentBps ??
    0
  );
};
