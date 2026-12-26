import type { RoleName } from '@/shared/constants/roles';

// shape of every API response
export interface Result<T = unknown> {
  status: number;
  message: string;
  data: T;
  error?: string;
  context?: string;
}

export interface AuthUser {
  uid: string;
  userName: string;
  email: string;
  role: RoleName;
  createdAt: string;
}

// data of login and refresh
export interface AuthPayload {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: AuthUser;
}
