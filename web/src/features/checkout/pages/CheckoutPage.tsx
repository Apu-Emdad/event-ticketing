import {
  Alert,
  Box,
  Button,
  Grid,
  Paper,
  Skeleton,
  Stack,
  Title,
} from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconCheck,
  IconClock,
  IconPlugConnectedX,
  IconReceiptRefund,
} from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { Booking } from '@/features/bookings/types';
import { getErrorMessage } from '@/shared/api/interceptor';
import { PageTop } from '@/shared/components/layout/PageTop';
import { ConfirmModal } from '@/shared/components/ui/ConfirmModal';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { ROUTES } from '@/shared/constants/routes';
import { formatBdt, formatEventTime } from '@/shared/utils/format';
import { FakeGateway } from '../components/FakeGateway';
import { HeldSeats } from '../components/HeldSeats';
import { HoldTimer } from '../components/HoldTimer';
import { PriceBreakdown } from '../components/PriceBreakdown';
import { ResultCard } from '../components/ResultCard';
import { useCheckout } from '../hooks/useCheckout';
import { useSecondsLeft } from '../hooks/useSecondsLeft';

export const CheckoutPage = () => {
  const { bookingUid = '' } = useParams();
  const checkout = useCheckout(bookingUid);
  const { online } = useNetwork();
  const { data, isPending, isError, refetch } = checkout.query;

  if (isPending) {
    return (
      <Box role="status" aria-label="Loading your hold">
        <Skeleton h={60} radius="lg" mb="md" />
        <Skeleton h={420} radius="lg" />
      </Box>
    );
  }
  if (!data) {
    return (
      <>
        <PageTop title="Checkout" />
        <Paper withBorder radius="lg">
          <ErrorState
            message="We could not load your hold."
            onRetry={() => refetch()}
          />
        </Paper>
      </>
    );
  }
  if (!data.booking) {
    return (
      <>
        <PageTop title="Checkout" />
        <Paper withBorder radius="lg">
          <EmptyState
            title="You have no seats on hold here"
            action={<SeatsLink label="Pick seats" />}
          />
        </Paper>
      </>
    );
  }

  const { eventInfo } = data.booking;

  return (
    <>
      <PageTop
        title="Checkout"
        description={`${eventInfo.name}, ${formatEventTime(eventInfo.startsAt)} (Dhaka)`}
      />
      {(!online || isError) && (
        <Alert
          role="status"
          color="var(--app-held)"
          bg="var(--app-held-bg)"
          mb="md"
          icon={<IconPlugConnectedX />}
        >
          Connection lost. Reconnecting… Your hold is safe on the server.
        </Alert>
      )}
      <CheckoutContent
        booking={data.booking}
        clockOffset={data.clockOffset}
        start={checkout.start}
        choose={checkout.choose}
      />
    </>
  );
};

interface ContentProps extends Pick<
  ReturnType<typeof useCheckout>,
  'start' | 'choose'
> {
  booking: Booking;
  clockOffset: number;
}

const CheckoutContent = ({
  booking,
  clockOffset,
  start,
  choose,
}: ContentProps) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const secondsLeft = useSecondsLeft(booking.expiresAt, clockOffset);
  const totalSeconds = dayjs(booking.expiresAt).diff(booking.heldAt, 'second');
  const payable = formatBdt(booking.payable);
  const payment = booking.payments[0];
  // a succeeded payment can show here a moment before the booking turns paid
  const isPaying = !!payment && payment.status !== 'FAILED';
  const isChosen =
    isPaying &&
    choose.variables?.paymentRef === payment.paymentRef &&
    choose.isSuccess;
  const error = start.error ?? choose.error;

  if (booking.status === 'PAID') {
    return (
      <ResultCard
        icon={<IconCheck size={28} />}
        color="var(--mantine-color-green-9)"
        title={`Paid, ${payable}`}
        description={`Booking ${booking.uid} is confirmed. You can see your tickets in My booking.`}
        action={
          <Button component={Link} to={ROUTES.bookings}>
            View my booking
          </Button>
        }
      />
    );
  }
  if (booking.status === 'REFUND_DUE') {
    return (
      <ResultCard
        icon={<IconReceiptRefund size={28} />}
        color="var(--app-held)"
        title="Your payment came too late"
        description={`It arrived after your hold ended, and someone else bought the seats. Your ${payable} is marked for refund.`}
        action={<SeatsLink label="Pick other seats" />}
      />
    );
  }
  if (booking.status === 'CANCELLED') {
    return (
      <ResultCard
        icon={<IconAlertCircle size={28} />}
        color="var(--app-held)"
        title="This booking was cancelled"
        description="You can see the details in My booking."
        action={
          <Button component={Link} to={ROUTES.bookings}>
            View my booking
          </Button>
        }
      />
    );
  }
  if (booking.status === 'EXPIRED' || secondsLeft === 0) {
    return (
      <ResultCard
        icon={<IconClock size={28} />}
        color="var(--app-held)"
        title="Your time to pay ended"
        description={
          isPaying
            ? 'Your seats were released. If you already paid, wait here. This page shows the result when the payment arrives.'
            : `You had ${Math.round(totalSeconds / 60)} minutes to pay, so your seats were released. You were not charged.`
        }
        action={<SeatsLink label="Pick seats again" />}
      />
    );
  }

  return (
    <Grid gap="lg">
      <Grid.Col span={{ base: 12, md: 7 }}>
        <Stack gap="lg">
          <HoldTimer secondsLeft={secondsLeft} totalSeconds={totalSeconds} />
          <HeldSeats seats={booking.seats} />
        </Stack>
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 5 }}>
        <Paper withBorder radius="lg" p="lg">
          <Title order={2} size="md" mb="md">
            Price
          </Title>
          <PriceBreakdown booking={booking} />
          <Box role="alert" mt="md">
            {payment?.status === 'FAILED' && (
              <Alert color="red" icon={<IconAlertCircle />} mb="md" role="none">
                Payment failed. You were not charged. Your seats are still held,
                so you can try again.
              </Alert>
            )}
            {error && (
              <Alert color="red" icon={<IconAlertCircle />} mb="md" role="none">
                {getErrorMessage(error)}
              </Alert>
            )}
          </Box>
          <Box role="status">
            {isChosen && (
              <Alert icon={<IconClock />}>
                Waiting for the payment to be confirmed…
              </Alert>
            )}
          </Box>
          {isPaying && !isChosen && (
            <FakeGateway
              isSending={choose.isPending}
              onChoose={(action) =>
                choose.mutate({ paymentRef: payment.paymentRef, action })
              }
            />
          )}
          {!isPaying && (
            <Button
              size="md"
              fullWidth
              loading={start.isPending}
              onClick={() => setIsConfirming(true)}
            >
              Pay {payable}
            </Button>
          )}
          <ConfirmModal
            opened={isConfirming}
            title={`Pay ${payable}?`}
            message="The payment page opens next. Your seats stay held while you pay."
            confirmLabel={`Pay ${payable}`}
            onClose={() => setIsConfirming(false)}
            onConfirm={() => start.mutate()}
          />
        </Paper>
      </Grid.Col>
    </Grid>
  );
};

const SeatsLink = ({ label }: { label: string }) => {
  return (
    <Button component={Link} to={ROUTES.seats}>
      {label}
    </Button>
  );
};
