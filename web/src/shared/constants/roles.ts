// same values as the API
export const ROLE = {
  CUSTOMER: 'CUSTOMER',
  ORGANIZER: 'ORGANIZER',
} as const;

export type RoleName = (typeof ROLE)[keyof typeof ROLE];
