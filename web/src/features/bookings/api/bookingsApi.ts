import {
  cancelSampleSeats,
  getSampleBooking,
  getSampleBookings,
} from './sampleBookings';

export const bookingsApi = {
  getBooking: getSampleBooking,
  getBookings: getSampleBookings,
  cancelSeats: cancelSampleSeats,
};
