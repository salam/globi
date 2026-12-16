// A stand-in for wheretheiss.at. Its station flies along the equator, 4° a minute,
// and is over 170° E at T0, so it crosses the 180th meridian soon after.
export const T0 = Date.UTC(2026, 11, 16, 10, 42, 0);
export const MINUTE = 60_000;

export const lonAt = (timeMs) => ((((170 + ((timeMs - T0) / MINUTE) * 4 + 180) % 360) + 360) % 360) - 180;

export function issService() {
  const service = {
    requests: [],
    down: false,
    answer: undefined, // instead of positions
    slow: false, // answers only when a test calls `respond()` of the request
    fetch: async (url, { signal } = {}) => {
      if (!String(url).includes('api.wheretheiss.at')) return new Promise(() => {});
      const timestamps = new URL(url).searchParams.get('timestamps').split(',').map(Number);
      const request = { url, timestamps, signal };
      service.requests.push(request);
      if (service.slow) {
        await new Promise((resolve, reject) => {
          request.respond = resolve;
          signal.addEventListener('abort', () => reject(signal.reason));
        });
      }
      if (service.down) throw new TypeError('Failed to fetch');
      return {
        ok: true,
        json: async () => (service.answer !== undefined ? service.answer : timestamps.map((timestamp) => ({
          timestamp, latitude: 0, longitude: lonAt(timestamp * 1000), altitude: 420, velocity: 27606.8,
        }))),
      };
    },
  };
  return service;
}

/** Lets promises that are ready run to their end. */
export const settle = () => new Promise((resolve) => { setImmediate(resolve); });
