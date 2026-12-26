import { createHmac } from 'node:crypto';

export const signWebhook = (
  secret: string,
  timestamp: string,
  rawBody: Buffer | string,
): string =>
  createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest('hex');
