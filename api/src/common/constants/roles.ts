export const ROLE = {
  CUSTOMER: 'CUSTOMER',
  ORGANIZER: 'ORGANIZER',
  SUPER_ADMIN: 'SUPER_ADMIN',
} as const;

export type RoleName = (typeof ROLE)[keyof typeof ROLE];
