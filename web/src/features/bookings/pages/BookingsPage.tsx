import { Paper } from '@mantine/core';
import { PageTop } from '@/shared/components/layout/PageTop';
import { EmptyState } from '@/shared/components/ui/EmptyState';

export const BookingsPage = () => {
  return (
    <>
      <PageTop title="My booking" />
      <Paper withBorder radius="lg">
        <EmptyState title="This screen is not built yet" />
      </Paper>
    </>
  );
};
