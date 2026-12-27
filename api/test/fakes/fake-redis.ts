import { EventEmitter } from 'node:events';

// one object plays the client and the subscriber, so a publish reaches it
export class FakeRedis extends EventEmitter {
  readonly store = new Map<string, string>();
  status = 'wait';

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async publish(channel: string, message: string): Promise<number> {
    this.emit('message', channel, message);
    return 1;
  }

  async subscribe(_channel: string): Promise<number> {
    return 1;
  }

  duplicate(): this {
    return this;
  }

  async set(key: string, value: string, ..._ttl: unknown[]): Promise<'OK'> {
    this.store.set(key, value);
    return 'OK';
  }

  async incr(key: string): Promise<number> {
    const value = Number(this.store.get(key) ?? 0) + 1;
    this.store.set(key, String(value));
    return value;
  }

  async expire(_key: string, _seconds: number): Promise<number> {
    return 1;
  }

  async unlink(...keys: string[]): Promise<number> {
    return keys.filter((key) => this.store.delete(key)).length;
  }

  async scan(
    _cursor: string,
    _match: 'MATCH',
    pattern: string,
  ): Promise<[string, string[]]> {
    const prefix = pattern.replace(/\*$/, '');
    return ['0', [...this.store.keys()].filter((k) => k.startsWith(prefix))];
  }

  disconnect(): void {}

  async quit(): Promise<'OK'> {
    return 'OK';
  }
}
