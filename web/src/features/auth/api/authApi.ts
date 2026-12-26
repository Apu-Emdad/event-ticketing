import { axios } from '@/shared/api/interceptor';
import type { AuthPayload, Result } from '@/shared/api/types';
import type { LoginValues } from '../schemas/login.schema';

// a 401 here must not start a token refresh
const noRefresh = { skipAuthRefresh: true };

export const authApi = {
  login: async (values: LoginValues) =>
    (await axios.post<Result<AuthPayload>>('/auth/login', values, noRefresh))
      .data.data,

  logout: async () =>
    (await axios.post<Result>('/auth/logout', null, noRefresh)).data,
};
