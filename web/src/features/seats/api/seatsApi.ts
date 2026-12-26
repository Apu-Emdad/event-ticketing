import {
  getSampleSeatMap,
  holdSampleSeats,
  listenToSampleSeats,
} from './sampleSeats';

export const seatsApi = {
  getSeatMap: getSampleSeatMap,
  hold: holdSampleSeats,
  listen: listenToSampleSeats,
};
