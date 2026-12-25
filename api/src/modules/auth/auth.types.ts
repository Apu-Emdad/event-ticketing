import type { Result } from '../../common/interfaces/result.interface.js';

export interface AuthUser {
  uid: string;
  userName: string;
  role: string;
}

export interface AuthResult {
  result: Result;
  refreshToken: string;
  refreshExpiresIn: number;
}

declare module 'express' {
  interface Request {
    user?: AuthUser;
  }
}
