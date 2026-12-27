import {
  Anchor,
  Box,
  Button,
  Container,
  Divider,
  Group,
  Menu,
  Text,
  useMatches,
} from '@mantine/core';
import { IconChevronDown, IconLogout } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks';
import { authApi } from '@/features/auth/api/authApi';
import { clearSession } from '@/features/auth/store/authSlice';
import { NAV_ITEMS } from '@/shared/constants/navItems';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Logo } from '../ui/Logo';

export const Header = () => {
  const user = useAppSelector((state) => state.auth.user);
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const menuOrder = useMatches(
    { base: 1, xs: 0 },
    { getInitialValueInEffect: false },
  );

  const logout = useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      dispatch(clearSession());
      queryClient.clear();
    },
  });

  if (!user) return null;

  return (
    <Box component="header" bg="var(--mantine-color-body)">
      <Container size={1152}>
        <Group gap={28} style={{ rowGap: 0 }}>
          <Logo />
          <Group
            component="nav"
            gap="lg"
            w={{ base: '100%', xs: 'auto' }}
            style={{ order: menuOrder }}
            aria-label="Main"
          >
            {NAV_ITEMS[user.role].map((item) => {
              const isActive = item.url === pathname;
              return (
                <Anchor
                  key={item.url}
                  component={Link}
                  to={item.url}
                  aria-current={isActive ? 'page' : undefined}
                  display="flex"
                  h={{ base: 44, xs: 60 }}
                  c={isActive ? 'var(--mantine-color-text)' : 'dimmed'}
                  fz="sm"
                  fw={isActive ? 600 : 500}
                  style={{
                    alignItems: 'center',
                    borderTop: '2px solid transparent',
                    borderBottom: `2px solid ${isActive ? 'var(--app-accent)' : 'transparent'}`,
                  }}
                >
                  {item.label}
                </Anchor>
              );
            })}
          </Group>
          <Group h={{ base: 52, xs: 60 }} ml="auto">
            <Menu position="bottom-end" width={220}>
              <Menu.Target>
                <Button
                  variant="default"
                  size="sm"
                  rightSection={<IconChevronDown size={16} />}
                >
                  {user.userName}
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>
                  <Text size="xs">{user.email}</Text>
                </Menu.Label>
                <Menu.Item
                  leftSection={<IconLogout size={16} />}
                  onClick={() => setIsLogoutOpen(true)}
                >
                  Log out
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </Container>
      <Divider />
      <ConfirmModal
        opened={isLogoutOpen}
        title="Log out?"
        message="You will need to log in again."
        confirmLabel="Log out"
        onClose={() => setIsLogoutOpen(false)}
        onConfirm={() => logout.mutate()}
      />
    </Box>
  );
};
