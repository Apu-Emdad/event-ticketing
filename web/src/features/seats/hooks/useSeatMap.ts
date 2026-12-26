import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { seatsApi } from '../api/seatsApi';
import type { SeatChange, SeatMap } from '../types';

const SEAT_MAP_KEY = ['seat-map'];

export const useSeatMap = () => {
  const queryClient = useQueryClient();
  const [online, setOnline] = useState(true);
  const query = useQuery({
    queryKey: SEAT_MAP_KEY,
    queryFn: seatsApi.getSeatMap,
  });

  useEffect(() => {
    return seatsApi.listen({
      onChange: (changes) =>
        queryClient.setQueryData<SeatMap>(
          SEAT_MAP_KEY,
          (map) => map && applyChanges(map, changes),
        ),
      onConnection: (isOnline) => {
        setOnline(isOnline);
        // changes may have been missed while offline
        if (isOnline) {
          void queryClient.invalidateQueries({ queryKey: SEAT_MAP_KEY });
        }
      },
    });
  }, [queryClient]);

  return { ...query, online };
};

const applyChanges = (map: SeatMap, changes: SeatChange[]): SeatMap => {
  const statuses = new Map(changes.map((c) => [c.seatUid, c.status]));
  return {
    ...map,
    sections: map.sections.map((section) => ({
      ...section,
      rows: section.rows.map((row) => ({
        ...row,
        seats: row.seats.map((seat) => ({
          ...seat,
          status: statuses.get(seat.uid) ?? seat.status,
        })),
      })),
    })),
  };
};
