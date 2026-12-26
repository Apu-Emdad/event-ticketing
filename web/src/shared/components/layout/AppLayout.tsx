import { Container } from '@mantine/core';
import { Outlet } from 'react-router';
import { Header } from './Header';

export const AppLayout = () => {
  return (
    <>
      <Header />
      <Container component="main" size={1152} pt="xl" pb={72}>
        <Outlet />
      </Container>
    </>
  );
};
