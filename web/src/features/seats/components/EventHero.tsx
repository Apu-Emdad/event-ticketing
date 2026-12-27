import { Box, Group, Paper, Title } from '@mantine/core';
import { IconCalendar, IconMapPin } from '@tabler/icons-react';
import { formatEventTime } from '@/shared/utils/format';
import type { EventInfo } from '../types';

export const EventHero = ({ event }: { event: EventInfo }) => {
  return (
    <Paper
      pos="relative"
      radius="lg"
      bg="#17143d"
      c="white"
      px={{ base: 20, sm: 32 }}
      py={{ base: 26, sm: 36 }}
      mb="md"
      style={{ overflow: 'hidden' }}
    >
      <Box
        component="svg"
        pos="absolute"
        inset={0}
        w="100%"
        h="100%"
        viewBox="0 0 1120 180"
        preserveAspectRatio="xMaxYMin slice"
        aria-hidden="true"
      >
        <path d="M820 0 560 180h200Z" fill="#4338ca" opacity=".45" />
        <path d="M940 0 860 180h240Z" fill="#6d5ce8" opacity=".4" />
        <path d="M1060 0 1010 180h230Z" fill="#c9a2ff" opacity=".28" />
      </Box>
      <Title order={1} pos="relative" fz={{ base: 26, sm: 40 }} lh={1.2}>
        {event.name}
      </Title>
      <Group pos="relative" gap="md" mt="sm" c="#dcdaf5">
        <Group gap="xs">
          <IconCalendar size={18} aria-hidden />
          {formatEventTime(event.startsAt)} (Dhaka)
        </Group>
        <Group gap="xs">
          <IconMapPin size={18} aria-hidden />
          {event.venueInfo.name}
        </Group>
      </Group>
    </Paper>
  );
};
