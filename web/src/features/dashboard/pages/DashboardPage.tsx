import { Paper } from '@mantine/core';
import { PageTop } from '@/shared/components/layout/PageTop';
import { EmptyState } from '@/shared/components/ui/EmptyState';

export const DashboardPage = () => {
  return (
    <>
      <PageTop title="Organizer dashboard" />
      <Paper withBorder radius="lg">
        <EmptyState title="This screen is not built yet" />
      </Paper>
    </>
  );
};
