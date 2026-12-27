import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import dayjs from 'dayjs';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { configureApp } from '../apps/api/src/app.setup.js';
import { ROLE, type RoleName } from '@app/common/constants/roles.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';
import { testModule } from './fixtures/test-module.js';

type Row = Record<string, any>;

// supports equality only, also inside relations
const matches = (row: Row, where: Row): boolean =>
  Object.entries(where).every(([key, value]) =>
    value !== null && typeof value === 'object'
      ? matches(row[key], value)
      : row[key] === value,
  );

// returns only the selected fields, like Prisma
const pick = (row: Row, select: Row): Row =>
  Object.fromEntries(
    Object.keys(select)
      .filter((key) => key in row)
      .map((key) => [
        key,
        select[key].select && !Array.isArray(row[key])
          ? pick(row[key], select[key].select)
          : row[key],
      ]),
  );

const fakeTable = (rows: Row[]) => {
  const findMany = async ({ where, select }: { where: Row; select?: Row }) =>
    rows
      .filter((row) => matches(row, where))
      .map((row) => (select ? pick(row, select) : row));
  const findOne = async (args: { where: Row; select?: Row }) =>
    (await findMany(args))[0] ?? null;

  return {
    findMany,
    findUnique: findOne,
    findFirst: findOne,
    count: async ({ where }: { where: Row }) =>
      rows.filter((row) => matches(row, where)).length,
  };
};

const user = (id: bigint, uid: string, role: RoleName) => ({
  id,
  uid,
  userName: uid,
  role,
});

const customerA = user(1n, 'customer-a', ROLE.CUSTOMER);
const customerB = user(2n, 'customer-b', ROLE.CUSTOMER);
const organizerA = user(3n, 'organizer-a', ROLE.ORGANIZER);
const organizerB = user(4n, 'organizer-b', ROLE.ORGANIZER);

const refund = {
  startsAt: dayjs().add(80, 'hour').toDate(),
  refundTiers: [{ minHoursBefore: 72, percentBps: 9000 }],
};
const eventA = {
  ...refund,
  uid: 'event-a',
  organizerId: organizerA.id,
};
const eventB = {
  ...refund,
  uid: 'event-b',
  organizerId: organizerB.id,
};

const bookingA = {
  uid: 'booking-a',
  userId: customerA.id,
  eventInfo: eventA,
  payments: [{ paymentRef: 'PAY-A' }],
};
const bookingB = {
  uid: 'booking-b',
  userId: customerB.id,
  eventInfo: eventB,
  payments: [],
};

describe('Access rules (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleFixture = await testModule()
      .overrideProvider(PrismaService)
      .useValue({
        $queryRaw: async () => [],
        $transaction(run: (tx: unknown) => unknown) {
          return run(this);
        },
        user: fakeTable([customerA, customerB, organizerA, organizerB]),
        booking: fakeTable([bookingA, bookingB]),
        event: fakeTable([eventA, eventB]),
        section: { findMany: async () => [] },
        webhookEvent: {
          findMany: async () => [{ outcome: 'AMOUNT_MISMATCH' }],
        },
      })
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.listen(0);
  });

  afterAll(async () => {
    await app.close();
  });

  const token = (as: typeof customerA) =>
    app
      .get(JwtService)
      .sign({ sub: as.uid, userName: as.userName, role: as.role });

  const bearer = (as: typeof customerA) => `Bearer ${token(as)}`;

  // resolves when the handshake is accepted, rejects with the server's message
  const openSeatMap = async (auth: { token?: string; eventUid: string }) => {
    const socket = io(await app.getUrl(), {
      auth,
      transports: ['websocket'],
      reconnection: false,
    });
    return new Promise<Socket>((resolve, reject) => {
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', (error) => {
        socket.close();
        reject(error);
      });
    });
  };

  const get = (path: string, as: typeof customerA) =>
    request(app.getHttpServer())
      .get(`/api${path}`)
      .set('Authorization', bearer(as));

  const cancel = (as: typeof customerA, seatUids = ['seat-a']) =>
    request(app.getHttpServer())
      .post('/api/bookings/booking-a/cancel')
      .set('Authorization', bearer(as))
      .send({ seatUids });

  it.each([
    '/bookings',
    '/bookings/booking-a',
    '/events/event-a/seat-map',
    '/reports/events',
  ])('GET %s needs a login', async (path) => {
    await request(app.getHttpServer()).get(`/api${path}`).expect(401);
  });

  it('a customer opens their own booking', async () => {
    const res = await get('/bookings/booking-a', customerA).expect(200);
    expect(res.body.data).toMatchObject({ uid: 'booking-a', refundBps: 9000 });
  });

  it("TC-20: another customer's booking looks like a missing one", async () => {
    const other = await get('/bookings/booking-a', customerB).expect(404);
    const missing = await get('/bookings/no-such', customerB).expect(404);
    expect(other.body.message).toBe(missing.body.message);
  });

  it('only the owner can cancel seats', async () => {
    await cancel(customerB).expect(404);
    await cancel(organizerA).expect(403);
    await cancel(customerA, []).expect(400);
  });

  it('a customer opens the seat map of any event', async () => {
    const res = await get('/events/event-b/seat-map', customerA).expect(200);
    expect(res.body.data).toMatchObject({ version: 0, sections: [] });
  });

  it("an organizer can't open the seat map of another organizer's event", async () => {
    await get('/events/event-b/seat-map', organizerA).expect(404);
    await expect(
      openSeatMap({ token: token(organizerA), eventUid: 'event-b' }),
    ).rejects.toThrow('Event not found');
  });

  it('the WebSocket needs a valid token', async () => {
    await expect(openSeatMap({ eventUid: 'event-a' })).rejects.toThrow(
      'Missing access token',
    );
    await expect(
      openSeatMap({ token: 'not-a-token', eventUid: 'event-a' }),
    ).rejects.toThrow('Invalid or expired access token');
  });

  it('a seat map gets the updates of its own event only', async () => {
    const socket = await openSeatMap({
      token: token(customerA),
      eventUid: 'event-a',
    });
    const updates: unknown[] = [];
    socket.on('seats', (update) => updates.push(update));

    const seatUpdates = app.get(SeatUpdatesService);
    seatUpdates.publish('event-b', ['B-1'], 'HELD');
    seatUpdates.publish('event-a', ['A-1'], 'HELD');
    await vi.waitFor(() => expect(updates).toHaveLength(1));
    socket.close();

    expect(updates).toEqual([
      {
        eventUid: 'event-a',
        version: 1,
        changes: [{ seatUid: 'A-1', status: 'HELD' }],
      },
    ]);
  });

  const range = '?from=2027-01-01&to=2027-01-15';

  it.each([
    '/reports/events',
    `/reports/events/event-a/sales${range}`,
    `/reports/events/event-a/bookings${range}`,
  ])('TC-20: a customer gets 403 on %s', async (path) => {
    await get(path, customerA).expect(403);
  });

  it.each(['sales', 'bookings'])(
    "an organizer gets 404 on the %s report of another organizer's event",
    async (report) => {
      await get(`/reports/events/event-a/${report}${range}`, organizerB).expect(
        404,
      );
    },
  );

  it.each([
    '?from=2027-01-01',
    '?from=2027-1-1&to=2027-01-15',
    '?from=2027-W01-1&to=2027-01-15',
    '?from=2027-01-15&to=2027-01-01',
    '?from=2026-01-01&to=2027-01-15',
  ])('rejects the date range %s', async (query) => {
    await get(`/reports/events/event-a/sales${query}`, organizerA).expect(400);
  });

  // 404, not 400: the empty filters pass the check and reach the event lookup
  it('accepts an empty status and email, like the dashboard sends for all', async () => {
    await get(
      `/reports/events/event-a/bookings${range}&status=&email=`,
      organizerB,
    ).expect(404);
  });

  it('a customer lists only their own bookings', async () => {
    const res = await get('/bookings', customerA).expect(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.bookings).toMatchObject([{ uid: 'booking-a' }]);
  });

  it('an organizer opens bookings of their own events only', async () => {
    await get('/bookings/booking-a', organizerA).expect(200);
    await get('/bookings/booking-a', organizerB).expect(404);
  });

  it('only the organizer sees the webhook events of a booking', async () => {
    const organizer = await get('/bookings/booking-a', organizerA).expect(200);
    expect(organizer.body.data.webhookEvents).toEqual([
      { outcome: 'AMOUNT_MISMATCH' },
    ]);

    const customer = await get('/bookings/booking-a', customerA).expect(200);
    expect(customer.body.data).not.toHaveProperty('webhookEvents');
  });

  it('an organizer lists only their own events', async () => {
    const res = await get('/reports/events', organizerA).expect(200);
    expect(res.body.data).toMatchObject([{ uid: 'event-a' }]);
    expect(res.body.data).toHaveLength(1);
  });

  it('the customer booking list is closed to organizers', async () => {
    await get('/bookings', organizerA).expect(403);
  });

  it('rejects a page size over 100', async () => {
    await get('/bookings?pageSize=101', customerA).expect(400);
  });
});
