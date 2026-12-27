import { signWebhook } from './webhook-signature.util.js';

describe('signWebhook', () => {
  it('matches the example of the task brief', () => {
    const body =
      '{"event_id":"evt_1001","type":"payment.succeeded","payment_ref":"PAY-1001","amount":7220}';

    expect(signWebhook('whsec_fullstack_test', '1798700000', body)).toBe(
      '80b3d49b457bfe360e0575fcdb493bc3e406db312494266eddb9018c71d6d7d4',
    );
  });
});
