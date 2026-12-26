import { Alert, Button, Stack } from '@mantine/core';
import { IconLock, IconUser } from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { FormProvider, useForm } from 'react-hook-form';
import { useAppDispatch } from '@/app/store/hooks';
import { getErrorMessage } from '@/shared/api/interceptor';
import {
  FormPasswordInput,
  FormTextInput,
} from '@/shared/components/ui/FormFields';
import { authApi } from '../api/authApi';
import { loginSchema, type LoginValues } from '../schemas/login.schema';
import { setSession } from '../store/authSlice';

export const LoginForm = () => {
  const dispatch = useAppDispatch();

  const login = useMutation({
    mutationFn: authApi.login,
    // GuestOnly then opens the right page
    onSuccess: (payload) => dispatch(setSession(payload)),
  });
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { userNameOrEmail: '', password: '' },
    disabled: login.isPending,
  });

  return (
    <FormProvider {...form}>
      <form
        onSubmit={form.handleSubmit((values) => login.mutate(values))}
        noValidate
      >
        <Stack gap="sm">
          {login.isError && (
            <Alert color="red" variant="light">
              {getErrorMessage(login.error)}
            </Alert>
          )}
          <FormTextInput
            name="userNameOrEmail"
            label="User name or email"
            placeholder="name@example.com"
            leftSection={<IconUser size={16} />}
            autoComplete="username"
          />
          <FormPasswordInput
            name="password"
            label="Password"
            placeholder="Your password"
            leftSection={<IconLock size={16} />}
            autoComplete="current-password"
          />
          <Button type="submit" mt="xs" size="md" loading={login.isPending}>
            Log in
          </Button>
        </Stack>
      </form>
    </FormProvider>
  );
};
