import { Button, Group, Table, Text } from '@mantine/core';
import type { CSSProperties, ReactNode } from 'react';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { PageLoader } from './PageLoader';

export interface TableHeader<T> {
  label: string;
  align?: 'right';
  visibleFrom?: 'sm';
  render: (row: T) => ReactNode;
}

interface TablePagination {
  page: number;
  pageSize: number;
  total: number;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

interface Props<T> {
  headers: TableHeader<T>[];
  rows: T[];
  isPending?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  maxTableHeight?: CSSProperties['maxHeight'];
  pagination?: TablePagination;
}

export const CustomTable = <T,>({
  headers,
  rows,
  isPending,
  errorMessage,
  onRetry,
  emptyTitle = 'No data found',
  emptyDescription,
  maxTableHeight = '65vh',
  pagination,
}: Props<T>) => {
  if (isPending) return <PageLoader />;

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={onRetry} />;
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const totalPages = pagination
    ? Math.ceil(pagination.total / pagination.pageSize)
    : 0;

  return (
    <>
      <Table.ScrollContainer
        minWidth={0}
        maxHeight={maxTableHeight}
        scrollAreaProps={{ offsetScrollbars: false, scrollbarSize: 6 }}
      >
        <Table
          highlightOnHover
          stickyHeader
          verticalSpacing="sm"
          horizontalSpacing="sm"
        >
          <Table.Thead>
            <Table.Tr>
              {headers.map((header, index) => (
                <Table.Th
                  key={index}
                  ta={header.align}
                  visibleFrom={header.visibleFrom}
                >
                  {header.label}
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((row, rowIndex) => (
              <Table.Tr key={rowIndex}>
                {headers.map((header, index) => (
                  <Table.Td
                    key={index}
                    ta={header.align}
                    visibleFrom={header.visibleFrom}
                  >
                    {header.render(row)}
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>

      {pagination && totalPages > 1 && (
        <Group
          justify="space-between"
          px="sm"
          py="sm"
          style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
        >
          <Text size="sm" c="dimmed">
            Page {pagination.page} of {totalPages}
          </Text>
          <Group gap="xs">
            <Button
              variant="default"
              size="xs"
              disabled={pagination.page === 1}
              onClick={pagination.onPrevious}
            >
              Previous
            </Button>
            <Button
              variant="default"
              size="xs"
              disabled={!pagination.hasNext}
              onClick={pagination.onNext}
            >
              Next
            </Button>
          </Group>
        </Group>
      )}
    </>
  );
};
