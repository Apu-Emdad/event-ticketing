import { chooseSampleResult, startSamplePayment } from './samplePayments';

export const paymentsApi = {
  start: startSamplePayment,
  choose: chooseSampleResult,
};
