import type { Result } from '@app/common/interfaces/result.interface.js';

export interface AuthResult {
  result: Result;
  refreshToken: string;
  refreshExpiresIn: number;
}
