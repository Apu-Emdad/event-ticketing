import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { API_PREFIX } from '@app/common/constants/api.js';
import type { Env } from '@app/common/config/env.js';
import { SocketAdapter } from './socket.adapter.js';

export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  // trust X-Forwarded-For only from private proxies
  app.set('trust proxy', ['loopback', 'uniquelocal']);
  app.use(cookieParser());
  const webOrigin = config.get('WEB_ORIGIN', { infer: true });
  // the web app reads the server time from Date for the hold countdown
  app.enableCors({
    origin: webOrigin,
    credentials: true,
    exposedHeaders: ['Date'],
  });
  app.useWebSocketAdapter(new SocketAdapter(app, webOrigin));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
