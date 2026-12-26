export const sample = () =>
  new URLSearchParams(window.location.search).get('sample');

export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
