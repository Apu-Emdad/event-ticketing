import { Title } from '@mantine/core';
import { IconCalendar, IconMapPin } from '@tabler/icons-react';
import { formatEventTime } from '@/shared/utils/format';
import type { EventInfo } from '../types';
import classes from './EventHero.module.css';

export const EventHero = ({ event }: { event: EventInfo }) => {
  return (
    <div className={classes.hero}>
      <svg
        className={classes.lights}
        viewBox="0 0 1120 180"
        preserveAspectRatio="xMaxYMin slice"
        aria-hidden="true"
      >
        <path d="M820 0 560 180h200Z" fill="#4338ca" opacity=".45" />
        <path d="M940 0 860 180h240Z" fill="#6d5ce8" opacity=".4" />
        <path d="M1060 0 1010 180h230Z" fill="#c9a2ff" opacity=".28" />
      </svg>
      <Title order={1} className={classes.title}>
        {event.name}
      </Title>
      <div className={classes.facts}>
        <span>
          <IconCalendar size={18} aria-hidden />
          {formatEventTime(event.startsAt)} (Dhaka)
        </span>
        <span>
          <IconMapPin size={18} aria-hidden />
          {event.venueName}
        </span>
      </div>
    </div>
  );
};
