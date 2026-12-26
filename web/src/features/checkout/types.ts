export type GatewayAction =
  'SUCCEED' | 'FAIL' | 'SUCCEED_TWICE' | 'SUCCEED_LATE';

export interface GatewayParams {
  paymentRef: string;
  action: GatewayAction;
}
