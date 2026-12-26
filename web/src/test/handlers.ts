import { http, HttpResponse } from 'msw';
import type { AuthUser } from '@/shared/api/types';

export const API = 'http://localhost:5000/api';

export const testUser: AuthUser = {
  uid: 'user000001',
  userName: 'maya_r',
  email: 'maya@mail.com',
  role: 'CUSTOMER',
  createdAt: '2026-10-01T00:00:00.000Z',
};

// a test can replace one with server.use()
export const handlers = [
  http.post(`${API}/auth/login`, () =>
    HttpResponse.json({
      status: 200,
      message: 'Login successful',
      data: {
        accessToken: 'token',
        tokenType: 'Bearer',
        expiresIn: 900,
        user: testUser,
      },
    }),
  ),
  http.post(`${API}/auth/refresh`, () =>
    HttpResponse.json(
      { status: 401, message: 'Invalid refresh token' },
      { status: 401 },
    ),
  ),
  http.post(`${API}/auth/logout`, () =>
    HttpResponse.json({ status: 200, message: 'Logged out' }),
  ),
];
