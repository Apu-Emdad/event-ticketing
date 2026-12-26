import { Button, Menu, Text } from '@mantine/core';
import { IconChevronDown, IconLogout } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks';
import { authApi } from '@/features/auth/api/authApi';
import { clearSession } from '@/features/auth/store/authSlice';
import { NAV_ITEMS } from '@/shared/constants/navItems';
import { ColorSchemeToggle } from '../ui/ColorSchemeToggle';
import { Logo } from '../ui/Logo';
import classes from './AppLayout.module.css';

export const Header = () => {
  const user = useAppSelector((state) => state.auth.user);
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();

  // the session ends here even if the API call fails
  const logout = useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      dispatch(clearSession());
      queryClient.clear();
    },
  });

  if (!user) return null;

  return (
    <header className={classes.header}>
      <div className={classes.logo}>
        <Logo />
      </div>
      <nav className={classes.nav} aria-label="Main">
        {NAV_ITEMS[user.role].map((item) => (
          <NavLink
            key={item.url}
            to={item.url}
            end={item.url === '/'}
            className={classes.link}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className={classes.tools}>
        <ColorSchemeToggle />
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
              onClick={() => logout.mutate()}
            >
              Log out
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </div>
    </header>
  );
};
