import type { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { Server, ServerOptions } from 'socket.io';

// the web app runs on another origin, like for REST
export class SocketAdapter extends IoAdapter {
  constructor(
    app: INestApplication,
    private readonly origin: string,
  ) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const cors = { origin: this.origin, credentials: true };
    return super.createIOServer(port, { ...options, cors } as ServerOptions);
  }
}
