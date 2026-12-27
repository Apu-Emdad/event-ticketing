import { axios } from '@/shared/api/interceptor';
import type { GatewayParams } from '../types';

export const paymentsApi = {
  start: (bookingUid: string) => axios.post('/payments', { bookingUid }),
  choose: (params: GatewayParams) => axios.post('/gateway/pay', params),
};
