# Performance

All numbers come from my laptop, with the data from `yarn db:seed:big`: one big event, 220,000 seats, 20,000 customers and 200,000 one-seat bookings over 120 days. Every 20th booking is cancelled.

## The slowest query: revenue per day

The sales report has to show every Dhaka day in the range, also the days with no sales. My first version started from a list of days and joined the bookings of each day to it:

```sql
SELECT to_char(d, 'YYYY-MM-DD') AS date,
  count(b.id)::int AS bookings,
  coalesce(sum(b.payable), 0)::int8 AS revenue
FROM generate_series('2027-01-01'::timestamp, '2027-06-01'::timestamp, interval '1 day') d
LEFT JOIN bookings b ON b.event_id = 2
  AND b.paid_at >= d - interval '6 hours'
  AND b.paid_at < d + interval '18 hours'
GROUP BY d
ORDER BY d;
```

It looks fine, and it uses the `(event_id, paid_at)` index. But the plan shows the problem:

```
Sort  (actual time=282.999..283.011 rows=152 loops=1)
  Buffers: shared hit=200535
  ->  HashAggregate  (actual time=282.798..282.895 rows=152 loops=1)
        ->  Nested Loop Left Join  (actual time=13.594..244.958 rows=200031 loops=1)
              ->  Function Scan on generate_series d  (rows=152 loops=1)
              ->  Index Scan using bookings_event_id_paid_at_idx on bookings b
                    (actual time=0.012..1.214 rows=1315.79 loops=152)
                    Index Cond: ((event_id = 2) AND (paid_at >= (d.d - '06:00:00')) AND (paid_at < (d.d + '18:00:00')))
                    Buffers: shared hit=200532
Execution Time: 311.705 ms
```

The index scan runs once per day, 152 times. Each run finds about 1,300 bookings and then reads every one of them from the table, one page at a time, to get `payable`. That is 200,532 page reads for 200,000 rows. The index only saves us from reading other events, and here there are none to skip.

### What I changed

Group the bookings by Dhaka day first, in one pass, and only then join the short list of totals to the days:

```sql
SELECT to_char(d, 'YYYY-MM-DD') AS date,
  coalesce(s.bookings, 0)::int AS bookings,
  coalesce(s.revenue, 0)::int8 AS revenue
FROM generate_series('2027-01-01'::timestamp, '2027-06-01'::timestamp, interval '1 day') d
LEFT JOIN (
  SELECT date_trunc('day', paid_at + interval '6 hours') AS day,
    count(*) AS bookings,
    sum(payable) AS revenue
  FROM bookings
  WHERE event_id = 2
    AND paid_at >= '2027-01-01'::timestamp - interval '6 hours'
    AND paid_at < '2027-06-01'::timestamp + interval '18 hours'
  GROUP BY 1
) s ON s.day = d
ORDER BY d;
```

```
Hash Right Join
  ->  Finalize HashAggregate
        ->  Gather  (Workers Launched: 2)
              Buffers: shared hit=4088
              ->  Partial HashAggregate  (rows=121 loops=3)
                    Group Key: date_trunc('day', (bookings.paid_at + '06:00:00'))
                    ->  Parallel Seq Scan on bookings  (rows=66666.67 loops=3)
                          Filter: ((paid_at >= '2026-12-31 18:00:00') AND (paid_at < '2027-06-01 18:00:00') AND (event_id = 2))
  ->  Hash
        ->  Function Scan on generate_series d  (rows=152)
Execution Time: 63.164 ms
```

311 ms became 63 ms. Postgres now reads the table once, in order, 4,088 pages instead of 200,532. It splits the work over two helper processes and only has 121 small groups to join to the days at the end.

Why `+ interval '6 hours'`: `paid_at` is stored in UTC, and Dhaka is always UTC+6 (no daylight saving). Adding six hours before cutting to a day gives the Dhaka date. A booking paid at 2026-12-31 18:30 UTC belongs to 1 January in Dhaka, not to 31 December. Grouping by the UTC date would put it on the wrong day.

No migration was needed. It is a query change in `apps/api/src/modules/reports/reports.service.ts`.
