import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { store } from '@/app/store/store';
import { API_URL } from '@/shared/api/interceptor';
import { seatsApi } from '../api/seatsApi';
import type { SeatMap, SeatUpdate } from '../types';

const RETRY_MS = 2000;

export const useEvents = () =>
  useQuery({ queryKey: ['events'], queryFn: seatsApi.getEvents });

export const useSeatMap = (eventUid: string) => {
  const queryClient = useQueryClient();
  const [online, setOnline] = useState(true);
  const query = useQuery({
    queryKey: ['seat-map', eventUid],
    queryFn: () => seatsApi.getSeatMap(eventUid),
    // an update can arrive during a refetch and be newer than its answer
    structuralSharing: (old, next) =>
      old && (old as SeatMap).version > (next as SeatMap).version ? old : next,
  });
  const isLoaded = !!query.data;

  useEffect(() => {
    if (!isLoaded) return;
    const queryKey = ['seat-map', eventUid];
    const refetch = () => queryClient.invalidateQueries({ queryKey });
    let retryTimer = 0;

    const socket = io(new URL(API_URL).origin, {
      auth: (send) =>
        send({ token: store.getState().auth.accessToken, eventUid }),
    });

    const handleLost = () => {
      setOnline(false);
      if (socket.active) return;
      // refused by the server: the refetch renews the token, then try again
      refetch();
      clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => socket.connect(), RETRY_MS);
    };

    socket.on('connect', () => {
      setOnline(true);
      // changes may have been missed before this moment
      refetch();
    });
    socket.on('disconnect', handleLost);
    socket.on('connect_error', handleLost);
    socket.on('seats', (update: SeatUpdate) => {
      const map = queryClient.getQueryData<SeatMap>(queryKey);
      if (!map || update.version <= map.version) return;
      if (update.version === map.version + 1) {
        queryClient.setQueryData(queryKey, applyUpdate(map, update));
      } else {
        refetch();
      }
    });

    return () => {
      clearTimeout(retryTimer);
      socket.off();
      socket.disconnect();
    };
  }, [queryClient, eventUid, isLoaded]);

  return { ...query, online };
};

const applyUpdate = (map: SeatMap, update: SeatUpdate): SeatMap => {
  const statuses = new Map(update.changes.map((c) => [c.seatUid, c.status]));
  return {
    ...map,
    version: update.version,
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
