export interface AuthUser {
  id: bigint;
  uid: string;
  userName: string;
  role: string;
}

declare module 'express' {
  interface Request {
    user?: AuthUser;
  }
}
