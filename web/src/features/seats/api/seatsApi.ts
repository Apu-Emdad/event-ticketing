import {
  getSampleSeatMap,
  holdSampleSeats,
  listenToSampleSeats,
} from './sampleSeats';

// sample data for now, only this file changes when the API is ready
export const seatsApi = {
  getSeatMap: getSampleSeatMap,
  hold: holdSampleSeats,
  listen: listenToSampleSeats,
};
