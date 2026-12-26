import { Outlet } from 'react-router';
import classes from './AppLayout.module.css';
import { Header } from './Header';

export const AppLayout = () => {
  return (
    <>
      <Header />
      <main className={classes.main}>
        <Outlet />
      </main>
    </>
  );
};
