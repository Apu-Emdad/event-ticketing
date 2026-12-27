import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { io, type Socket } from 'socket.io-client';
import { configureApp } from '../apps/api/src/app.setup.js';
import { EventsService } from '../apps/api/src/modules/events/events.service.js';
import { HoldsService } from '../apps/api/src/modules/holds/holds.service.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { createHall, type Hall } from './fixtures/hall.js';
import { testModule } from './fixtures/test-module.js';

interface SeatUpdate {
  version: number;
  changes: { seatUid: string; status: string }[];
}

describe('Live seat map on real PostgreSQL', () => {
  let app: NestExpressApplication;
  let hall: Hall;

  beforeAll(async () => {
    const moduleFixture = await testModule().compile();
    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.listen(0);
    hall = await createHall(app.get(PrismaService), 2);
  });

  afterAll(async () => {
    await hall.clear();
    await hall.remove();
    await app.close();
  });

  const connected = (socket: Socket) =>
    new Promise<void>((resolve) => socket.once('connect', () => resolve()));

  const openSeatMap = async (customer: number) => {
    const { uid, userName, role } = hall.customers[customer];
    const token = app.get(JwtService).sign({ sub: uid, userName, role });
    const socket = io(await app.getUrl(), {
      auth: { token, eventUid: hall.eventUid },
      transports: ['websocket'],
    });
    const updates: SeatUpdate[] = [];
    socket.on('seats', (update: SeatUpdate) => updates.push(update));
    await connected(socket);
    return { socket, updates };
  };

  const hold = async (customer: number, labels: string[]) => {
    const result = await app.get(HoldsService).createHold(
      {
        eventUid: hall.eventUid,
        seatUids: labels.map((label) => hall.seatUids[label]),
      },
      randomUUID(),
      hall.customers[customer],
    );
    return result.data;
  };

  const seatMap = async () => {
    const result = await app
      .get(EventsService)
      .getSeatMap(hall.eventUid, hall.customers[1]);
    const seats = result.data.sections.flatMap(
      (section: { seats: { uid: string; status: string }[] }) => section.seats,
    );
    return {
      version: result.data.version as number,
      status: (label: string) =>
        seats.find((seat: { uid: string }) => seat.uid === hall.seatUids[label])
          ?.status,
    };
  };

  it('TC-21: one map updates within 1 second, the other is right after being offline', async () => {
    const online = await openSeatMap(0);
    const offline = await openSeatMap(1);

    // 1. both maps see a hold within 1 second
    const startedAt = performance.now();
    await hold(0, ['C-1', 'C-2']);
    await vi.waitFor(
      () => {
        expect(online.updates).toHaveLength(1);
        expect(offline.updates).toHaveLength(1);
      },
      { timeout: 1000 },
    );
    expect(performance.now() - startedAt).toBeLessThan(1000);

    // 2. the second map goes offline while seats change
    offline.socket.disconnect();
    await hold(1, ['D-5', 'D-6']);
    await hold(0, ['E-1', 'E-2']);
    await vi.waitFor(() => expect(online.updates).toHaveLength(3));
    expect(offline.updates).toHaveLength(1);

    // 3. back online, the map sees the gap in the numbers and loads the map again
    offline.socket.connect();
    await connected(offline.socket);
    const map = await seatMap();
    expect(map.version - offline.updates[0].version).toBe(2);
    expect(map.status('C-1')).toBe('HELD');
    expect(map.status('D-5')).toBe('HELD');
    expect(map.status('E-1')).toBe('HELD');
    expect(map.status('F-1')).toBe('FREE');

    // 4. the next update follows the loaded version
    await hold(0, ['F-1', 'F-2']);
    await vi.waitFor(() => expect(offline.updates).toHaveLength(2));
    expect(offline.updates[1].version).toBe(map.version + 1);

    online.socket.close();
    offline.socket.close();
  });
});
