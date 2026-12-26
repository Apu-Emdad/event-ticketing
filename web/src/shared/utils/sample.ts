// temporary helpers for sample data, delete this file when the API is ready
export const sample = () =>
  new URLSearchParams(window.location.search).get('sample');

export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
