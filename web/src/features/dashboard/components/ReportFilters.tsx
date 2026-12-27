import { Group, Select } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { IconCalendar } from '@tabler/icons-react';
import { useState } from 'react';
import type { FilterProps, ReportEvent } from '../types';

interface Props extends FilterProps {
  events: ReportEvent[];
}

export const ReportFilters = ({ events, filters, setFilters }: Props) => {
  // the first day is kept here until the last day is picked
  const [firstDay, setFirstDay] = useState<string | null>(null);

  const handleDates = ([from, to]: [string | null, string | null]) => {
    setFirstDay(to ? null : from);
    if (from && to)
      setFilters((prev) => ({ ...prev, from, to, cursors: [''] }));
  };

  return (
    <Group align="flex-end" w={{ base: '100%', sm: 'auto' }}>
      <Select
        label="Event"
        data={events.map(({ uid, name }) => ({ value: uid, label: name }))}
        value={filters.eventUid}
        onChange={(eventUid) =>
          eventUid &&
          setFilters((prev) => ({ ...prev, eventUid, cursors: [''] }))
        }
        allowDeselect={false}
        w={{ base: '100%', sm: 220 }}
      />
      <DatePickerInput
        type="range"
        label="Dates"
        valueFormat="D MMM YYYY"
        allowSingleDateInRange
        leftSection={<IconCalendar size={18} aria-hidden />}
        value={firstDay ? [firstDay, null] : [filters.from, filters.to]}
        onChange={handleDates}
        w={{ base: '100%', sm: 270 }}
      />
    </Group>
  );
};
