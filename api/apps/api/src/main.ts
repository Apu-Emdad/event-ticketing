import { networkInterfaces } from 'node:os';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { API_PREFIX } from '@app/common/constants/api.js';
import type { Env } from '@app/common/config/env.js';
import { REFRESH_COOKIE } from '@app/common/utils/refresh-cookie.util.js';
import { SWAGGER_CUSTOM_CSS, SWAGGER_CUSTOM_JS } from './swagger/swagger-ui.js';

const DOCS_PATH = `${API_PREFIX}/docs`;

async function bootstrap() {
  // the webhook signature is checked over the raw body
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  configureApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Event Ticketing API')
    .setDescription('API for a live event ticketing platform.')
    .setVersion('0.0.1')
    .addBearerAuth()
    .addCookieAuth(REFRESH_COOKIE, { type: 'apiKey' }, REFRESH_COOKIE)
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(DOCS_PATH, app, document, {
    jsonDocumentUrl: `${DOCS_PATH}-json`,
    swaggerOptions: { persistAuthorization: true },
    customCss: SWAGGER_CUSTOM_CSS,
    customJsStr: SWAGGER_CUSTOM_JS,
  });

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  printStartupInfo(port);
}

// first LAN IPv4 address
function getNetworkAddress(): string | undefined {
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal)
        return address.address;
    }
  }
  return undefined;
}

function printStartupInfo(port: number): void {
  const networkAddress = getNetworkAddress();
  const docsHost = networkAddress ?? 'localhost';

  const divider = '='.repeat(45);

  const lines = [
    '',
    divider,
    '  API is running',
    '',
    `  Local:    http://localhost:${port}`,
  ];
  if (networkAddress)
    lines.push(`  Network:  http://${networkAddress}:${port}`);
  lines.push(
    `  Docs:     http://${docsHost}:${port}/${DOCS_PATH}`,
    divider,
    '',
  );

  console.log(lines.join('\n'));
}

await bootstrap();
