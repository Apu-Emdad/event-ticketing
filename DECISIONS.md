# Decisions

## Checkpoints

### C1. Two holds in the same empty row

Row E is empty. One customer holds E-1 and E-2, another holds E-4 and E-5, at the same instant. If I lock only the seats each request asks for, the two requests lock different seats and never wait for each other. Each one checks the row, sees nothing wrong, and saves. Together they leave E-3 alone, which neither request was allowed to do.

So I lock the whole row instead: every seat of every row the selection touches, with `SELECT ... FOR UPDATE`, always sorted by seat id. The second request waits until the first commits, then sees E-1 and E-2 taken and gets a lonely-seat error. Sorting by id means two requests always take the locks in the same order, so they can't deadlock (TC-07).

### C2. Why money is never a float

A float can't store most decimal amounts exactly. `0.1 + 0.2` is `0.30000000000000004`, and after a few percentages and a sum, a price can be off by a poisha. That is enough to fail a webhook amount check or lose a poisha when splitting a discount over seats. So every amount is a whole number of poisha, and I round on purpose at each step, half up.

TC-11 by hand (Z = 4 SILVER seats, held 31 Dec 2026 23:59:59):

- Subtotal is 4,488.00. Group discount is 8%: 448,800 × 0.08 = 35,904 poisha, so 359.04.
- After the discount: 448,800 − 35,904 = 412,896 poisha (4,128.96).
- Service fee is 2.5%: 412,896 × 0.025 = 10,322.4 poisha. Half up to a whole poisha gives 10,322, so 103.22. It is between 40 and 150, so it stays.
- VAT is 5% of 412,896 + 10,322 = 423,218: that is 21,160.9 poisha. Half up gives 21,161, so 211.61.
- Total: 412,896 + 10,322 + 21,161 = 444,379 poisha (4,443.79). Rounded half up to whole BDT, the payable is 4,444.

### C3. The server crashes after committing the payment

1. The webhook transaction commits: the payment is `SUCCEEDED`, the booking is `PAID`, the seats are claimed, and the webhook event is saved. All of that is one transaction, so it is all there or none of it is.
2. The process dies before it answers the gateway and before it puts the "make tickets" job on the queue.
3. The gateway gets no 2xx answer, so it sends the same event again later, with a new timestamp and the same `event_id`.
4. The server comes back. The repeat arrives, takes the same seat locks, sees the payment is already `SUCCEEDED`, saves the event as `DUPLICATE` and answers 200. Nothing is applied twice.
5. Tickets: the worker doesn't only wait for queue jobs. A scheduled job runs every minute and looks for paid seats with no ticket. It finds this booking and makes the tickets. `tickets.booking_seat_id` is unique, so even if the queued job and the scheduled job both run, each seat gets one ticket.

So the customer is charged once, the booking is paid, and the tickets show up within about a minute.

### C4. Why page 5,000 can be slow even with an index

With `OFFSET 49990 LIMIT 10`, Postgres can use the index to read the rows in order, but it still has to walk through the first 49,990 of them and throw them away before it reaches the ten I asked for. The deeper the page, the more work. And if new bookings come in while someone is paging, rows move between pages, so they can see one twice or miss one.

I used cursor paging instead. Each page gives back the `uid` of the first booking of the next page, and the next request starts from there, sorted by `(held_at, id)` with the `(event_id, held_at)` index. Postgres jumps straight to that spot, so a far page costs the same as the first one. The price is that you can only go to the next or previous page, not jump to page 5,000. For a booking list I think that is fine, because people search or filter instead of jumping.

## Decision points

### D1. How the database stops a double sale

I use both a constraint and row locks. `seat_claims` has the primary key `(event_id, seat_id)`, so two bookings can never own the same seat for the same event, whatever the code does. On top of that, the hold locks the whole seat row first (see C1), because the lonely-seat rule is about neighbours, and a unique key can't see neighbours. I rejected `SERIALIZABLE` isolation. It would also be correct, but under a rush it aborts many transactions, and every client would need retry logic. Locks make the second request wait a few milliseconds instead of failing.

### D2. One seat when only two are left

Yes, I relaxed the rule here. If exactly two free seats are left in the whole event, a customer may take one of them, even though that leaves the other alone. At that point the rule protects nothing: there is nobody left to sell a pair to, and blocking just means the event can never sell out. I check it only after a lonely-seat violation is found, by counting the free seats of the event inside the same locked transaction. TC-02 and TC-03 still pass, because they happen in a mostly empty hall.

### D3. A payment that arrives after the hold ended

If the seats are still free, the late payment wins. The booking becomes `PAID`, the seat claims are made again, and the customer's checkout page switches to "Paid" when the webhook lands. If someone else has bought or is holding any of the seats, the new owner keeps them. The late booking becomes `REFUND_DUE`, its claims are removed, and the webhook event is saved as `REFUND_DUE` too. The customer sees "Your payment came too late", with the amount marked for refund, and the organizer sees the booking in the list with that status.

### D4. Booking states

| From | To | When |
| --- | --- | --- |
| (new) | `HELD` | Hold pressed |
| `HELD` | `PAID` | Success webhook, amount matches |
| `HELD` | `EXPIRED` | Hold time passed (worker job) |
| `EXPIRED` | `PAID` | Late success webhook, seats still free |
| `HELD` or `EXPIRED` | `REFUND_DUE` | Late success webhook, seats taken |
| `PAID` | `CANCELLED` | Customer cancels all seats |

A failed payment leaves the booking `HELD`, so it can be paid again. Cancelling only some seats keeps it `PAID`. Every change checks the current state inside a transaction that has the seat rows locked. The webhook only confirms `HELD` or `EXPIRED` bookings. The expiry job only touches rows that are `HELD` with `expires_at` in the past. Cancel answers 400 unless the booking is `PAID`. So an illegal move, like "failed" after "succeeded", finds the wrong state and changes nothing.

### D5. Seat map design

The map follows the hall: stage at the top, then the sections in their database order, so the best seats come first. Every seat is a real button with a label like "Seat C-5, GOLD, 2,250 BDT, free". Keyboard and screen reader users get the same information, and the state is also shown with an icon, never by colour alone. On a phone the rows scroll inside their section, and the selection panel with the total and the Hold button stays at the bottom of the screen, so you never lose your place.

One idea I tried and dropped: holding the seats as soon as Hold is pressed. In testing it was too easy to hold by mistake and lock seats for 8 minutes, so Hold now opens a short confirmation first.

Screenshots: `web/docs/seat-map-phone.png` and `web/docs/seat-map-desktop.png`.

### D6. A browser misses 20 WebSocket messages

Every change to an event's seats raises a version number in Redis, and every message carries it. The browser remembers the version of the map it has. If the next message is exactly one higher, it applies the change. If there is a gap, it knows it missed something and reloads the whole seat map once with a normal API request, which also returns the current version. When the socket reconnects after the network comes back, it reloads the map anyway, because it can't know what happened while it was away. Twenty missed messages or two thousand, it is one request, and no page reload.

### D7. 20,000 people open the seat map in the same minute

What breaks first is the seat map request itself. Each one loads every seat of the event with its claims, so 20,000 of them in a minute is a lot of identical, heavy work on Postgres. Next would be the broadcasts: every hold goes to every open map, so one busy minute means millions of small socket messages from one API process.

What I would change, in this order:

1. Cache the seat map in Redis for a second or two, keyed by event and version, so the database builds it once and everyone else gets the copy.
2. Run more API processes behind a load balancer, with the Socket.IO Redis adapter, so sockets are spread out and broadcasts still reach everyone.
3. Batch seat updates: send one message per event every 200 to 300 ms with all the changes, instead of one per hold.
4. If that is still not enough, put a waiting room in front of the sale and let people in at a rate the hold endpoint can handle.
