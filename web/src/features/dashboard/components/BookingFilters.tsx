import { Group, Select, TextInput } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { STATUS_LABELS } from '@/features/bookings/utils';
import type { FilterProps } from '../types';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })),
];

export const BookingFilters = ({ filters, setFilters }: FilterProps) => {
  return (
    <Group w={{ base: '100%', sm: 'auto' }}>
      <TextInput
        type="search"
        aria-label="Search by email"
        placeholder="Search by email"
        maxLength={100}
        leftSection={<IconSearch size={18} aria-hidden />}
        value={filters.email}
        onChange={(event) => {
          const email = event.currentTarget.value;
          setFilters((prev) => ({ ...prev, email, cursors: [''] }));
        }}
        w={{ base: '100%', sm: 240 }}
      />
      <Select
        aria-label="Status"
        data={STATUS_OPTIONS}
        value={filters.status}
        onChange={(status) =>
          setFilters((prev) => ({
            ...prev,
            status: status ?? '',
            cursors: [''],
          }))
        }
        allowDeselect={false}
        w={{ base: '100%', sm: 210 }}
      />
    </Group>
  );
};
