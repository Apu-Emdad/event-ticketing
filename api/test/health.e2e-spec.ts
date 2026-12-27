import type { TestingModule } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { configureApp } from '../apps/api/src/app.setup.js';
import { testModule } from './fixtures/test-module.js';

describe('Health (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await testModule().compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  it('/api/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 200, message: 'API is up', data: { status: 'ok' } });
  });

  it('lets the web app read the server time from the Date header', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'http://localhost:5001')
      .expect(200);

    expect(res.headers['access-control-expose-headers']).toBe('Date');
    expect(res.headers.date).toBeDefined();
  });

  afterEach(async () => {
    await app.close();
  });
});
