# Answers

Every answer is printed by this command:

```bash
cd api && yarn answers
```

## Q1. Payable of each booking

| Booking | Dhaka time | Discount used | Payable (BDT) |
| --- | --- | --- | --- |
| B1 | 30 Dec 2026, 23:45 | none | 7,508 |
| B2 | 31 Dec 2026, 00:15 | group | 7,808 |
| B3 | 31 Dec 2026, 23:59:59 | none | 3,623 |
| B4 | 1 Jan 2027, 00:00 | none | 4,117 |
| B5 | 10 Jan 2027, 00:00 | group | 7,910 |
| B6 | 10 Jan 2027, 12:30 | group | 20,444 |
| **Total** | | | **51,410** |

## Q2. Revenue per business day in Asia/Dhaka

| Dhaka day | Bookings | Revenue (BDT) |
| --- | --- | --- |
| 30 Dec 2026 | B1 | 7,508 |
| 31 Dec 2026 | B2, B3 | 11,431 |
| 1 Jan 2027 | B4 | 4,117 |
| 10 Jan 2027 | B5, B6 | 28,354 |

Grouping by the UTC date would put three bookings on the wrong day. All three were paid between midnight and 6 am in Dhaka, which is still the day before in UTC:

- **B2** is paid at 18:15 UTC on 30 Dec, which is 00:15 on 31 Dec in Dhaka.
- **B4** is paid at 18:00 UTC on 31 Dec, which is midnight on 1 Jan in Dhaka.
- **B5** is paid at 18:00 UTC on 9 Jan, which is midnight on 10 Jan in Dhaka.

## Q3. B5 step by step

B5 is D-5, D-6, D-7 (GOLD) and H-8 (SILVER), with `STAGE15`, held at 2027-01-09T18:00:00Z. That is exactly 00:00 on 10 January in Dhaka.

1. **Gross:** 3 × 2,250 + 1,275 = 8,025.00.
2. **Early bird:** none. It ends at 1 January 2027, 00:00 Dhaka time.
3. **Subtotal:** 8,025.00.
4. **Booking discount:**
   - Group (4 seats): 8% of 8,025.00 = 642.00. No rounding needed.
   - Coupon: it works only *before* 10 January 2027, 00:00 Dhaka time. B5 is held at exactly that moment, which is not before it, so the coupon doesn't apply. (Its 15% would have been 1,203.75, capped to 600, and the group discount is bigger anyway.)
   - Discount: group, 642.00. After the discount: 7,383.00.
5. **Service fee:** 2.5% of 7,383.00 = 184.575, which rounds half up to 184.58. That is above the 150 limit, so the fee is 150.00.
6. **VAT:** 5% of 7,383.00 + 150.00 = 7,533.00 is 376.65. No rounding needed.
7. **Payable:** 7,383.00 + 150.00 + 376.65 = 7,909.65, rounded half up to **7,910**.

## Q4. B2 cancels C-3 and C-4 at 2027-01-12T13:00:01Z

The event starts at 2027-01-15T13:00:00Z (19:00 Dhaka). The cancel comes 71 hours, 59 minutes and 59 seconds before it, one second short of 72 hours. So the **50% tier** applies, not 90%.

B2's group discount is split over its four seats by price, so each seat's net price is 1,821.60.

| Seat | Net price | Refund (50%) |
| --- | --- | --- |
| C-3 | 1,821.60 | 910.80 |
| C-4 | 1,821.60 | 910.80 |
| **Total** | | **1,821.60** |

The service fee and VAT are not refunded.

## Q5. Occupancy after Q4

| Section | Sold | Seats | Occupancy |
| --- | --- | --- | --- |
| VIP | 8 (B1, B6) | 20 | 40.00% |
| GOLD | 5 (C-1, C-2 from B2, plus B5's three) | 48 | 10.42% |
| SILVER | 7 (B3, B4, H-8 from B5) | 90 | 7.78% |

## Q6. Fewest seats sold before row C is stuck

**4 seats.** One arrangement, X = sold:

```
seat:  1 2 3 4 5 6 7 8 9 10 11 12
       X _ _ X _ _ X _ _ X  _  _
```

Sell them in the order C-1, C-4, C-7, C-10. Each sale is allowed, because no seat is left alone. After that, every free seat sits in a pair, and taking either seat of a pair leaves the other one alone. So no single seat can be sold any more.

Why fewer is impossible: in a stuck row, every gap of free seats must be exactly two long.

- A gap of one seat is a seat that is already alone, and the rule allows selling it.
- In a gap of three or more, you can take the seat at one end. That leaves a gap of two or more behind, so nobody is alone.

With k seats sold there are at most k + 1 gaps, so 2(k + 1) + k ≥ 12, which means k ≥ 10/3. So k is at least 4.

## Q7. Signature of the second Appendix C example

```
122db64ebf4ce33508c07469890222bfa31bc97269f8592d17cc77e9f5589b88
```

It is hex HMAC-SHA256 of `1798700300.` followed by the body, with the secret `whsec_fullstack_test`. As a check, the same code gives `80b3d49b457bfe360e0575fcdb493bc3e406db312494266eddb9018c71d6d7d4` for the first example, which is the value in the brief.
