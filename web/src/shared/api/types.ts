import type { RoleName } from '@/shared/constants/roles';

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

export interface AuthPayload {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: AuthUser;
}
