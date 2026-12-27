# Code review of Appendix D

## 1. SQL injection in the sales report

**Line:** `cur.execute(f"SELECT id FROM booking WHERE event_id = {event_id} AND created_at::date = '{day}'")`

**What goes wrong:** `day` comes straight from the query string and is pasted into the SQL. `?date=2027-01-01' OR '1'='1` returns every booking of every event. Worse values can read other tables or change data.

**Fix:** pass values as parameters and let the driver quote them:

```python
cur.execute(
    "SELECT id FROM booking WHERE event_id = %s AND created_at::date = %s",
    [event_id, day],
)
```

## 2. The hold trusts a user id from the request body

**Line:** `user = User.objects.get(id=request.data["user_id"])`

**What goes wrong:** anyone can hold seats as anyone else by sending another `user_id`. There is also no login check, so an anonymous caller can hold the whole hall.

**Fix:** require authentication and use `request.user`. Never take the acting user from the body.

## 3. Two customers can hold the same seat

**Line:** the `Hold.objects.filter(...).exists()` check, then `Hold.objects.create(...)`

**What goes wrong:** two requests for C-1 arrive together. Both run the `exists()` check before either has saved, both see nothing, and both create a hold. The seat is sold twice.

**Fix:** let the database decide. Add a unique constraint on the claimed seat (for example `(event, seat)` on a claims table), and do the check and insert in one `transaction.atomic()` with `select_for_update()` on the seats or rows. Catch the `IntegrityError` and answer 409.

## 4. Partial holds: not all or nothing

**Line:** the `return Response({"error": "Seat taken"})` inside the loop

**What goes wrong:** for seats [C-1, C-2, C-3], where C-3 is taken, C-1 and C-2 are already held and broadcast when the loop reaches C-3. The customer gets an error but keeps two seats they didn't want, and the seat map shows them as held for 8 minutes.

**Fix:** check every seat first, collect every problem, then create all holds in one transaction, or none.

## 5. The webhook signature is checked over the wrong bytes

**Line:** `expected = hmac.new(SECRET, json.dumps(body).encode(), hashlib.sha256).hexdigest()`

**What goes wrong:** the gateway signs the raw body it sent. `json.dumps(json.loads(...))` produces different bytes (spacing, key order, escaping), so real webhooks fail the check. And the timestamp isn't part of the signature, so the format the gateway uses (`{timestamp}.{body}`) never matches.

**Fix:** sign exactly `f"{timestamp}.".encode() + request.body`, using the raw `request.body` before parsing it.

## 6. Signature compared with `==`, no timestamp check, old messages replayable

**Line:** `if expected == request.headers["X-Signature"]:`

**What goes wrong:** `==` stops at the first different character, so the time it takes leaks how much of a guess is right (a timing attack). There is no check of `X-Timestamp`, so a captured "succeeded" message can be sent again days later.

**Fix:** use `hmac.compare_digest(expected, signature)`, and reject messages whose timestamp is more than 5 minutes from the server time.

## 7. Repeated or out-of-order webhooks break the booking

**Line:** `booking.status = "PAID" if body["type"] == "payment.succeeded" else "FAILED"`

**What goes wrong:** "failed" arriving after "succeeded" turns a paid booking into `FAILED`, though the customer paid. "Succeeded" arriving three times sends three ticket emails. Nothing checks the current status, and no event is stored, so a repeat can't even be detected.

**Fix:** save every event, with its `event_id`. In one transaction, lock the booking row and only allow legal moves (for example only `HELD` can become `PAID`). Treat a known `event_id` as a duplicate and answer 200 without doing anything.

## 8. The amount is never checked

**Line:** the whole `payment_webhook` body

**What goes wrong:** a webhook for 1 BDT marks a 7,220 BDT booking as paid. The `amount` field is ignored.

**Fix:** compare `body["amount"]` with the booking's payable. On a mismatch, don't confirm, and save the event with a reason the organizer can see.

## 9. Money in floats

**Line:** `total = sum(float(s.section.price) for s in seats)` and `round(total * 1.05, 2)`

**What goes wrong:** floats can't store most decimal amounts exactly. `round(2.675, 2)` gives 2.67, not 2.68, so prices drift by a poisha. The early bird, discount and service fee steps are missing too, so the total is simply wrong for most bookings.

**Fix:** keep money as whole poisha (`int`) or `Decimal`. Round half up at each step, and run it through one pricing function that applies all the rules in order.

## 10. Server time without a time zone

**Line:** `datetime.now()` (twice in `create_hold`)

**What goes wrong:** `datetime.now()` is naive local time. If the database stores aware UTC times (Django with `USE_TZ = True`), comparing them is wrong by hours, or raises an error. Holds then expire too early, or six hours late.

**Fix:** use `django.utils.timezone.now()` behind one clock function that tests can set.

## 11. Sales grouped by the wrong day

**Line:** `created_at::date = '{day}'`

**What goes wrong:** `created_at` is UTC, so a booking made at 00:30 in Dhaka on 1 January counts on 31 December. It also uses the creation time, not the payment time, and it doesn't filter by status, so unpaid and expired holds count as sales.

**Fix:** filter on `paid_at` and paid statuses, and turn the Dhaka day into a UTC range: `paid_at >= day - 6h AND paid_at < day + 18h`.

## 12. N+1 queries in the report

**Line:** the `for booking in Booking.objects.filter(id__in=ids)` loop, with `booking.user.email` and `booking.seats.all()`

**What goes wrong:** 1,000 bookings run about 2,000 extra queries (one for the user, one for the seats, per booking). The report gets slower as sales grow, and the first query is wasted because the ORM could do it all.

**Fix:** one ORM query with `select_related("user")` and `prefetch_related("seats__seat")`, filtered directly. Add pagination too, so one request can't load every booking of the event.

## 13. Side effects inside the request

**Line:** `send_ticket_email(booking)` in the webhook, and `broadcast_seat(...)` inside the hold loop

**What goes wrong:** if the email server is slow, the webhook times out and the gateway retries, sending more emails. If the request fails after `broadcast_seat`, seat maps show seats as held that were never saved.

**Fix:** commit first, then queue a background job for tickets and email, and broadcast with `transaction.on_commit`.

## 14. No limits on the input

**Line:** `seats = Seat.objects.filter(id__in=request.data["seats"])`

**What goes wrong:** nothing limits the number of seats (the brief says 6), checks that they belong to `event_id`, or applies the lonely-seat rule. A missing seat id is silently dropped. And the view isn't limited per account, so a script can keep a whole section held forever.

**Fix:** validate with a serializer (1 to 6 seats, all in this event, all found), apply the seat rules, and add a rate limit per account.
