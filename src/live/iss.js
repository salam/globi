/**
 * The International Space Station, live: a map with `live: "iss"` shows where the
 * station is now. Its positions come from wheretheiss.at.
 */
import { greatCircle } from '../math/geo.js';

const ISS_POSITIONS_URL = 'https://api.wheretheiss.at/v1/satellites/25544/positions';
const EARTH_RADIUS_KM = 6371;
const MINUTE_MS = 60_000;
const REFRESH_MS = 5 * MINUTE_MS;
const RETRY_MS = MINUTE_MS;
const TIME_LIMIT_MS = MINUTE_MS / 2;
// How often the moving station is written into the map, for the legend, the search and copies
const RECORD_MS = 1000;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const ISS_MARKER_ID = 'iss-current';
export const ISS_PATH_ID = 'iss-recent-orbit';

export const DS_WHERETHEISS = Object.freeze({
  id: 'wheretheiss',
  name: 'Where the ISS at?',
  shortName: 'ISS',
  url: 'https://wheretheiss.at/',
  description: 'Real-time ISS position, altitude, and velocity via REST API — operated by Linzig, LLC',
});

function toPlace({ latitude, longitude, altitude }) {
  const altKm = Number(altitude);
  return {
    lat: Number(latitude),
    lon: Number(longitude),
    alt: Number.isFinite(altKm) ? Math.max(0, altKm / EARTH_RADIUS_KM) : 0.06,
  };
}

/** Known positions as the service sends them, as points in time for `positionAt`. */
export function toWaypoints(positions) {
  return positions.map((entry) => ({ ...toPlace(entry), timestampMs: Number(entry.timestamp) * 1000 }));
}

/** e.g. "Position on 16 Dec 2026, 10:42 UTC. Speed 27,600 km/h." */
export function describeIss(timeMs, velocityKmh) {
  const date = new Date(timeMs);
  const pad = (value) => String(value).padStart(2, '0');
  const day = `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  const position = `Position on ${day}, ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC.`;
  if (!Number.isFinite(velocityKmh)) return position;
  // It changes a little all the time, so the last digits would claim too much
  const speed = String(Math.round(velocityKmh / 100) * 100).replace(/\B(?=(\d{3})+$)/g, ',');
  return `${position} Speed ${speed} km/h.`;
}

export function createIssMarker({ lat, lon, alt, timeMs, velocityKmh }) {
  return {
    id: ISS_MARKER_ID,
    name: { en: 'International Space Station' },
    description: { en: describeIss(timeMs, velocityKmh) },
    lat,
    lon,
    alt,
    visualType: 'dot',
    category: 'iss',
    color: '#f5d547',
    pulse: true,
    velocityKmh: Number.isFinite(velocityKmh) ? velocityKmh : null,
    sourceId: DS_WHERETHEISS.id,
  };
}

export function createIssPath(points) {
  return {
    id: ISS_PATH_ID,
    name: { en: 'ISS Recent Orbit' },
    points,
    color: '#f0e442',
    strokeWidth: 1.6,
    sourceId: DS_WHERETHEISS.id,
  };
}

/** The marker for the answer of the service about the current position, null if it has none. */
export function normalizeIssMarker(current, timeMs) {
  const place = toPlace(current ?? {});
  if (!Number.isFinite(place.lat) || !Number.isFinite(place.lon)) return null;
  return createIssMarker({ ...place, timeMs, velocityKmh: Number(current.velocity) });
}

function uniqueSortedPositions(positions) {
  const seen = new Set();
  return positions
    .filter((entry) => {
      const timestamp = Number(entry?.timestamp);
      const { lat, lon } = toPlace(entry ?? {});
      if (!Number.isFinite(timestamp) || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || seen.has(timestamp)) {
        return false;
      }
      seen.add(timestamp);
      return true;
    })
    .sort((a, b) => Number(a.timestamp) - Number(b.timestamp));
}

/**
 * Asks for the positions every ten minutes around a time. The service answers at most
 * ten per request, and about one request per second.
 *
 * @param {Function} fetchImpl
 * @param {number} unixSeconds
 * @param {{ from?: number, to?: number, signal?: AbortSignal }} [options] - `from` and `to` in minutes
 */
export async function fetchIssPositions(fetchImpl, unixSeconds, { from = -45, to = 45, signal } = {}) {
  const timestamps = [];
  for (let minutes = from; minutes <= to; minutes += 10) timestamps.push(unixSeconds + minutes * 60);
  const query = new URLSearchParams({ timestamps: timestamps.join(','), units: 'kilometers' });
  const response = await fetchImpl(`${ISS_POSITIONS_URL}?${query}`, { signal });
  if (!response.ok) throw new Error(`Request failed for ISS positions: ${response.status}`);
  const positions = await response.json();
  return uniqueSortedPositions(Array.isArray(positions) ? positions : []);
}

/**
 * Where the station is at a time, on the great circle between the known positions
 * before and after it. Null outside the known time.
 *
 * @param {Array<{ lat: number, lon: number, alt: number, timestampMs: number }>} waypoints - in order of time
 * @param {number} timeMs
 * @returns {{ lat: number, lon: number, alt: number } | null}
 */
export function positionAt(waypoints, timeMs) {
  const next = waypoints.findIndex((waypoint) => waypoint.timestampMs > timeMs);
  if (next < 1) return null;
  const [a, b] = [waypoints[next - 1], waypoints[next]];
  return greatCircle(a, b)((timeMs - a.timestampMs) / (b.timestampMs - a.timestampMs));
}

async function fetchTrack(fetchImpl, nowMs, signal) {
  const positions = await fetchIssPositions(fetchImpl, Math.floor(nowMs / 1000), { signal });
  const waypoints = toWaypoints(positions);
  if (!positionAt(waypoints, nowMs)) throw new Error('No ISS positions around the current time');
  const distance = (entry) => Math.abs(Number(entry.timestamp) * 1000 - nowMs);
  const nearest = positions.reduce((a, b) => (distance(b) < distance(a) ? b : a));
  return { waypoints, velocityKmh: Number(nearest.velocity) };
}

const isIssSource = ({ id, url }) => id === DS_WHERETHEISS.id || /^https?:\/\/([^/]+\.)?wheretheiss\.at(\/|$)/i.test(url);

/**
 * The station, its recent orbit and their data source as a map should show them. What the
 * author chose for them, such as colours and names, stays.
 *
 * @returns {{ markers: object[], paths: object[], dataSources: object[] }} for `updateItems` of the controller
 */
export function issItems(scene, { waypoints, velocityKmh }, timeMs) {
  const place = positionAt(waypoints, timeMs);
  const points = waypoints
    .filter((waypoint) => waypoint.timestampMs < timeMs)
    .map(({ lat, lon, alt }) => ({ lat, lon, alt }));
  const source = scene.dataSources.find(isIssSource) ?? DS_WHERETHEISS;
  const marker = createIssMarker({ ...place, timeMs, velocityKmh });
  const { name, ...recorded } = scene.markers.find(({ id }) => id === ISS_MARKER_ID) ?? {};
  const path = createIssPath([...points, place]);
  const { lat, lon, alt, description, category } = marker;
  const timestamp = new Date(timeMs).toISOString();
  return {
    markers: [{
      ...marker,
      ...recorded,
      ...(Object.values(name ?? {}).some(Boolean) ? { name } : {}),
      ...{ lat, lon, alt, description, category, timestamp },
      // These often hold a time as well. Without a calloutLabel, the label is the name.
      callout: '',
      calloutLabel: {},
      velocityKmh: marker.velocityKmh,
      // The viewer moves the station, so that copies of the map show one moment
      orbitWaypoints: null,
      fetchedAtMs: null,
      sourceId: source.id,
    }],
    paths: [{
      ...path,
      ...scene.paths.find(({ id }) => id === ISS_PATH_ID),
      points: path.points,
      sourceId: source.id,
    }],
    dataSources: [source],
  };
}

/**
 * Keeps the station of one viewer up to date between `start` and `stop`: asks for its
 * positions every 5 minutes, again after 1 minute if that fails, and moves it in between.
 * Does nothing while the browser tab is hidden. Without an answer, the map stays as it is.
 */
export class LiveIss {
  #record;
  #move;
  #fetchImpl;
  #now;
  #setTimer;
  #clearTimer;
  #requestFrame;
  #cancelFrame;
  #page;

  #track = null; // { waypoints, velocityKmh }, kept for the next start
  #nextFetchAt = 0;
  #recordedAt = 0;
  #timer = null;
  #frame = null;
  #request = null; // the AbortController of the request under way

  /**
   * @param {object} options
   * @param {(track: object, timeMs: number) => void} options.record - writes the station
   *   into the map, see `issItems`
   * @param {(places: Map<string, object>) => void} options.move - only moves what is drawn
   */
  constructor({
    record,
    move,
    fetchImpl = (...args) => fetch(...args),
    now = () => Date.now(),
    setTimer = (...args) => setTimeout(...args),
    clearTimer = (timer) => clearTimeout(timer),
    requestFrame = (tick) => requestAnimationFrame(tick),
    cancelFrame = (frame) => cancelAnimationFrame(frame),
    page = document,
  }) {
    this.#record = record;
    this.#move = move;
    this.#fetchImpl = fetchImpl;
    this.#now = now;
    this.#setTimer = setTimer;
    this.#clearTimer = clearTimer;
    this.#requestFrame = requestFrame;
    this.#cancelFrame = cancelFrame;
    this.#page = page;
  }

  start() {
    this.stop();
    this.#page.addEventListener('visibilitychange', this.#onVisibilityChange);
    this.#resume();
  }

  stop() {
    this.#page.removeEventListener('visibilitychange', this.#onVisibilityChange);
    this.#pause();
  }

  #onVisibilityChange = () => {
    if (this.#page.hidden) this.#pause();
    else this.#resume();
  };

  #resume() {
    if (this.#page.hidden) return;
    this.#planFetch();
    this.#showNow();
  }

  #pause() {
    this.#clearTimer(this.#timer);
    this.#cancelFrame(this.#frame);
    this.#request?.abort();
    this.#request = null;
  }

  #planFetch() {
    if (this.#request) return; // plans the next one itself when it ends
    this.#clearTimer(this.#timer);
    const wait = Math.min(REFRESH_MS, Math.max(0, this.#nextFetchAt - this.#now()));
    this.#timer = this.#setTimer(this.#fetch, wait);
  }

  #fetch = async () => {
    const askedAt = this.#now();
    const request = new AbortController();
    this.#request = request;
    const limit = this.#setTimer(() => request.abort(), TIME_LIMIT_MS);
    let track = null;
    try {
      track = await fetchTrack(this.#fetchImpl, askedAt, request.signal);
    } catch {
      // No connection, the service is down or too slow: what is on show stays
    }
    this.#clearTimer(limit);
    if (this.#request !== request) return; // stopped in the meantime
    this.#request = null;
    const now = this.#now();
    const isCurrent = track !== null && positionAt(track.waypoints, now) !== null;
    this.#nextFetchAt = now + (isCurrent ? REFRESH_MS : RETRY_MS);
    // Out of date on arrival, e.g. after the computer slept: ask again, but once a minute at most
    if (track && !isCurrent) this.#nextFetchAt = askedAt + RETRY_MS;
    this.#planFetch();
    if (!isCurrent) return;
    this.#track = track;
    this.#showNow();
  };

  #showNow() {
    this.#cancelFrame(this.#frame);
    this.#recordedAt = -Infinity;
    if (this.#track) this.#draw();
  }

  #draw = () => {
    const now = this.#now();
    const place = positionAt(this.#track.waypoints, now);
    if (!place) {
      // After a long break, e.g. a laptop that slept. The station stays until the next answer.
      this.#planFetch();
      return;
    }
    if (Math.abs(now - this.#recordedAt) >= RECORD_MS) {
      this.#recordedAt = now;
      this.#record(this.#track, now);
    }
    this.#move(new Map([[ISS_MARKER_ID, place]]));
    this.#frame = this.#requestFrame(this.#draw);
  };
}
