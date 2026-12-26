import { Paper } from '@mantine/core';
import { PageTop } from '@/shared/components/layout/PageTop';
import { EmptyState } from '@/shared/components/ui/EmptyState';

export const CheckoutPage = () => {
  return (
    <>
      <PageTop title="Checkout" />
      <Paper withBorder radius="lg">
        <EmptyState title="This screen is not built yet" />
      </Paper>
    </>
  );
};
