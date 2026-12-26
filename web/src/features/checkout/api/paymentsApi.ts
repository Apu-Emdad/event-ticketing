import { chooseSampleResult, startSamplePayment } from './samplePayments';

// sample data for now, only this file changes when the API is ready
export const paymentsApi = {
  start: startSamplePayment,
  // the fake payment company, it then sends the webhook to our server
  choose: chooseSampleResult,
};
