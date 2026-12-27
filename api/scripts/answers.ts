import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import {
  percentHalfUp,
  priceBooking,
  refundPercentBps,
  type PricingEvent,
} from '../apps/api/src/modules/pricing/pricing.engine.js';
import { signWebhook } from '../libs/common/utils/webhook-signature.util.js';

// prints the ANSWERS.md numbers from the real price engine: yarn answers

dayjs.extend(utc);

const bdt = (n: number) => Math.round(n * 100);
const money = (poisha: number) =>
  (poisha / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });

// appendix A, the same values the seed puts in the database
const SECTIONS = {
  VIP: { rows: ['A', 'B'], perRow: 10, price: bdt(3500), earlyBird: false },
  GOLD: {
    rows: ['C', 'D', 'E', 'F'],
    perRow: 12,
    price: bdt(2250),
    earlyBird: true,
  },
  SILVER: {
    rows: ['G', 'H', 'J', 'K', 'L', 'M'],
    perRow: 15,
    price: bdt(1275),
    earlyBird: true,
  },
};
const sectionOf = (label: string) =>
  Object.entries(SECTIONS).find(([, s]) => s.rows.includes(label[0]))!;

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
const STARTS_AT = dayjs('2027-01-15T19:00:00+06:00').toDate();
const TIERS = [
  { minHoursBefore: 72, percentBps: 9000 },
  { minHoursBefore: 24, percentBps: 5000 },
];

// appendix B
const BOOKINGS = [
  {
    id: 'B1',
    at: '2026-12-30T17:45:00Z',
    seats: ['A-1', 'A-2'],
    coupon: undefined,
  },
  {
    id: 'B2',
    at: '2026-12-30T18:15:00Z',
    seats: ['C-1', 'C-2', 'C-3', 'C-4'],
    coupon: 'STAGE15',
  },
  {
    id: 'B3',
    at: '2026-12-31T17:59:59Z',
    seats: ['G-1', 'G-2', 'G-3'],
    coupon: 'STAGE15',
  },
  {
    id: 'B4',
    at: '2026-12-31T18:00:00Z',
    seats: ['G-4', 'G-5', 'G-6'],
    coupon: 'STAGE15',
  },
  {
    id: 'B5',
    at: '2027-01-09T18:00:00Z',
    seats: ['D-5', 'D-6', 'D-7', 'H-8'],
    coupon: 'STAGE15',
  },
  {
    id: 'B6',
    at: '2027-01-10T06:30:00Z',
    seats: ['A-3', 'A-4', 'A-5', 'A-6', 'A-7', 'A-8'],
    coupon: undefined,
  },
];

const price = (b: (typeof BOOKINGS)[number]) =>
  priceBooking(
    b.seats.map((label, i) => {
      const [, s] = sectionOf(label);
      return {
        id: BigInt(i + 1),
        sectionInfo: { price: s.price, earlyBird: s.earlyBird },
      };
    }),
    EVENT,
    b.coupon,
    dayjs(b.at),
  );

const priced = BOOKINGS.map((b) => ({ ...b, result: price(b) }));

console.log('Q1. Payable of each booking');
for (const b of priced)
  console.log(
    `  ${b.id}: ${money(b.result.payable)} BDT (${b.result.appliedDiscount})`,
  );
console.log(
  `  Total: ${money(priced.reduce((sum, b) => sum + b.result.payable, 0))} BDT`,
);

console.log('\nQ2. Revenue per business day (Asia/Dhaka)');
const days = new Map<string, number>();
for (const b of priced) {
  const day = dayjs(b.at).utcOffset(360).format('YYYY-MM-DD');
  days.set(day, (days.get(day) ?? 0) + b.result.payable);
}
for (const [day, total] of [...days].sort())
  console.log(`  ${day}: ${money(total)} BDT`);
for (const b of priced) {
  const dhaka = dayjs(b.at).utcOffset(360).format('YYYY-MM-DD');
  const utcDay = dayjs(b.at).utc().format('YYYY-MM-DD');
  if (dhaka !== utcDay)
    console.log(
      `  ${b.id} lands on ${utcDay} by UTC, but its Dhaka day is ${dhaka}`,
    );
}

console.log('\nQ3. Working for B5');
const b5 = priced.find((b) => b.id === 'B5')!.result;
const subtotal = b5.gross - b5.earlyBird;
console.log(
  `  hold time in Dhaka: ${dayjs('2027-01-09T18:00:00Z').utcOffset(360).format('YYYY-MM-DD HH:mm')}`,
);
console.log(
  `  gross ${money(b5.gross)}, early bird ${money(b5.earlyBird)} (none after 1 Jan), subtotal ${money(subtotal)}`,
);
console.log(
  `  group 8% of ${money(subtotal)} = ${money(percentHalfUp(subtotal, 800))}`,
);
console.log(
  `  discount ${money(b5.discount)} (${b5.appliedDiscount}), after discount ${money(subtotal - b5.discount)}`,
);
console.log(
  `  service fee 2.5% = ${money(percentHalfUp(subtotal - b5.discount, 250))}, kept between 40 and 150: ${money(b5.serviceFee)}`,
);
console.log(
  `  VAT 5% of ${money(subtotal - b5.discount + b5.serviceFee)} = ${money(b5.vat)}`,
);
console.log(
  `  total ${money(subtotal - b5.discount + b5.serviceFee + b5.vat)}, payable ${money(b5.payable)}`,
);

console.log('\nQ4. B2 cancels C-3 and C-4 at 2027-01-12T13:00:01Z');
const b2 = priced.find((b) => b.id === 'B2')!.result;
const cancelAt = dayjs('2027-01-12T13:00:01Z');
const bps = refundPercentBps(
  { startsAt: STARTS_AT, refundTiers: TIERS },
  cancelAt,
);
const hoursLeft = dayjs(STARTS_AT).diff(cancelAt, 'hour', true);
const refunds = b2.seats.slice(2).map((s) => percentHalfUp(s.net, bps));
console.log(
  `  ${hoursLeft.toFixed(4)} hours before the event, tier ${bps / 100}%`,
);
console.log(
  `  C-3 net ${money(b2.seats[2].net)} -> ${money(refunds[0])}; C-4 net ${money(b2.seats[3].net)} -> ${money(refunds[1])}`,
);
console.log(`  refunded: ${money(refunds[0] + refunds[1])} BDT`);

console.log('\nQ5. Occupancy after Q4');
const sold = new Map<string, number>();
for (const b of priced) {
  for (const label of b.seats) {
    if (b.id === 'B2' && (label === 'C-3' || label === 'C-4')) continue;
    const [name] = sectionOf(label);
    sold.set(name, (sold.get(name) ?? 0) + 1);
  }
}
for (const [name, s] of Object.entries(SECTIONS)) {
  const total = s.rows.length * s.perRow;
  const n = sold.get(name) ?? 0;
  console.log(`  ${name}: ${n}/${total} = ${((n / total) * 100).toFixed(2)}%`);
}

console.log('\nQ6. Fewest single seats sold in an empty row of 12');
// a pick is allowed if it does not make a new lonely free seat
const lonely = (row: boolean[], i: number) =>
  !row[i] && (i === 0 || row[i - 1]) && (i === row.length - 1 || row[i + 1]);
const canPick = (row: boolean[], i: number) => {
  if (row[i]) return false;
  const next = [...row];
  next[i] = true;
  return next.every((_, j) => !lonely(next, j) || lonely(row, j) || j === i);
};
const N = 12;
let best: boolean[] | null = null;
// every arrangement of sold seats; keep the smallest one where no seat can be picked
for (let mask = 0; mask < 1 << N; mask++) {
  const row = Array.from({ length: N }, (_, i) => !!(mask & (1 << i)));
  if (row.some((_, i) => canPick(row, i))) continue;
  // it must also be reachable one seat at a time from an empty row
  const reachable = (r: boolean[]): boolean =>
    r.every((x) => !x) ||
    r.some((x, i) => {
      if (!x) return false;
      const before = [...r];
      before[i] = false;
      return canPick(before, i) && reachable(before);
    });
  const count = row.filter(Boolean).length;
  if ((!best || count < best.filter(Boolean).length) && reachable(row))
    best = row;
}
console.log(
  `  ${best!.filter(Boolean).length} seats: ${best!.map((x) => (x ? 'X' : '_')).join(' ')}`,
);

console.log('\nQ7. Signature of the second appendix C example');
const body =
  '{"event_id":"evt_1002","type":"payment.failed","payment_ref":"PAY-1002","amount":4060}';
const first =
  '{"event_id":"evt_1001","type":"payment.succeeded","payment_ref":"PAY-1001","amount":7220}';
console.log(
  `  check, first example: ${signWebhook('whsec_fullstack_test', '1798700000', first)}`,
);
console.log(
  `  answer: ${signWebhook('whsec_fullstack_test', '1798700300', body)}`,
);
