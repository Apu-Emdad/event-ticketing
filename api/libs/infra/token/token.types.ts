export interface JwtPayload {
  sub: string; // user uid
  userName: string;
  role: string;
}

export interface RefreshPayload {
  sub: string; // user uid
  jti: string;
}
