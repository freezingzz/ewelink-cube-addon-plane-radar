import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

export const airports = JSON.parse(
  gunzipSync(readFileSync(new URL('./data/airports.json.gz', import.meta.url))),
);
export const defaults = {
  name: '',
  center: null,
  lang: 'zh',
  units: 'metric',
  range: 15,
  scan: true,
  sweep: 6,
  smooth: true,
  trails: 30,
  rings: true,
  cardinal: true,
  labels: true,
  highlight: true,
  outside: false,
  runways: false,
  ground: false,
  min: null,
  max: null,
  direction: 'degrees',
  refresh: 5,
  rotate: 6,
  count: 3,
};
const enums = {
  lang: ['zh', 'en'],
  units: ['metric', 'imperial', 'aviation'],
  range: [5, 10, 15, 25, 50, 100],
  refresh: [3, 5, 10, 15, 30],
  rotate: [0, 4, 6, 10, 15],
  count: [1, 2, 3],
  sweep: [4, 6, 10, 15],
  trails: [0, 15, 30, 60],
  direction: ['degrees', 'compass'],
};
export function validPoint(p) {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 90 &&
    Math.abs(p[1]) <= 180
  );
}
export function validate(input) {
  const c = { ...defaults };
  for (const key of Object.keys(c)) {
    const value = input[key] === undefined ? defaults[key] : input[key];
    if (key === 'center') {
      if (value !== null && !validPoint(value)) throw Error('LOCATION');
    } else if (key === 'name') {
      if (typeof value !== 'string' || value.length > 32) throw Error('NAME');
    } else if (key === 'min' || key === 'max') {
      if (value !== null && (!Number.isFinite(value) || value < -1000 || value > 60000))
        throw Error('HEIGHT');
    } else if (enums[key] ? !enums[key].includes(value) : typeof value !== 'boolean')
      throw Error('INVALID');
    c[key] = value;
  }
  if (c.min != null && c.max != null && c.min > c.max) throw Error('HEIGHT');
  return c;
}

const rad = Math.PI / 180;
// Great-circle distance and initial bearing, projected north-up in kilometres.
export function relative([lat, lon], [a, b]) {
  const d = (b - lon) * rad,
    p = lat * rad,
    q = a * rad;
  const h = Math.sin((q - p) / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin(d / 2) ** 2;
  const km = 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  const bearing = Math.atan2(
    Math.sin(d) * Math.cos(q),
    Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d),
  );
  return { km, x: km * Math.sin(bearing), y: -km * Math.cos(bearing) };
}
export function strips(c) {
  if (!c.runways || !c.center) return [];
  return airports
    .filter(
      (a) =>
        a.runways.length &&
        Math.abs(a.position[0] - c.center[0]) < 1.2 &&
        relative(c.center, a.position).km <= c.range + 4,
    )
    .flatMap((a) => a.runways.map((segment) => segment.map((p) => relative(c.center, p))));
}

export function airportSearch(term) {
  const normalize = (s) =>
    s
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  const q = normalize(term.trim());
  if (!q) return [];
  const exact = [],
    other = [];
  for (const a of airports) {
    if ([a.code, a.iata].some((t) => t.toLowerCase() === q)) exact.push(a);
    else if (other.length < 10 && normalize([a.name, a.terms, a.code, a.iata].join(' ')).includes(q))
      other.push(a);
  }
  return [...exact, ...other].slice(0, 10).map((a) => ({
    name: [a.iata || a.code, a.name, a.country].join(' · '),
    position: a.position,
  }));
}

const clean = (v) => (typeof v === 'string' ? v.trim().slice(0, 12) : '');
export function project(rows, c, previous = [], now = Date.now()) {
  const older = new Map(previous.map((p) => [p.id, p]));
  const visible = new Map(),
    dots = [];
  for (const raw of rows) {
    if (!raw || !validPoint([raw.lat, raw.lon]) || (raw.seen_pos ?? raw.seen ?? 0) > 60) continue;
    const id = clean(raw.hex);
    if (!id || visible.has(id)) continue;
    const ground = raw.alt_baro === 'ground';
    if (ground && !c.ground) continue;
    const feet = ground ? 0 : Number.isFinite(raw.alt_baro) ? raw.alt_baro : raw.alt_geom;
    const altitude = Number.isFinite(feet) ? feet * 0.3048 : null;
    if (
      (c.min != null && (altitude == null || altitude < c.min)) ||
      (c.max != null && (altitude == null || altitude > c.max))
    )
      continue;
    const { x, y, km } = relative(c.center, [raw.lat, raw.lon]);
    if (km > c.range) {
      if (c.outside && km <= c.range * 1.3) dots.push([x / km, y / km]);
      continue;
    }
    const old = older.get(id);
    const time = now - 1000 * Math.max(0, Number(raw.seen_pos) || 0);
    const history = c.trails ? (old?.history || []).filter((p) => p[2] >= now - c.trails * 1000) : [];
    if (c.trails && time >= now - c.trails * 1000 && (!history.length || history.at(-1)[2] < time))
      history.push([x, y, time]);
    const track = [raw.track, raw.true_heading, raw.mag_heading].find(Number.isFinite);
    visible.set(id, {
      id,
      x,
      y,
      km,
      history,
      ground,
      altitude,
      track: track ?? null,
      callsign: clean(raw.flight) || '—',
      type: clean(raw.t) || '—',
      speed: Number.isFinite(raw.gs) ? raw.gs * 1.852 : null,
    });
  }
  return { planes: [...visible.values()].sort((a, b) => a.km - b.km || a.id.localeCompare(b.id)), dots };
}

export async function fetchPlanes(c) {
  const distance = Math.ceil((c.range * (c.outside ? 1.3 : 1)) / 1.852);
  const [lat, lon] = c.center;
  const url =
    'https://opendata.adsb.fi/api/v3/lat/' +
    lat.toFixed(5) +
    '/lon/' +
    lon.toFixed(5) +
    '/dist/' +
    distance;
  const res = await fetch(url, { signal: AbortSignal.timeout(9000), redirect: 'error' });
  if (!res.ok) throw Error('HTTP_' + res.status);
  const json = await res.json();
  if (!Array.isArray(json.ac)) throw Error('FORMAT');
  if (Number.isFinite(json.now)) {
    const time = json.now < 1e11 ? json.now * 1000 : json.now;
    if (time < Date.now() - 90000) throw Error('STALE');
  }
  return json.ac;
}

// One demand-driven poll shared by all open cards. Late replies must not cross a location change.
export class Feed {
  constructor(config, loader = fetchPlanes, clock = Date.now) {
    this.load = loader;
    this.clock = clock;
    this.next = 0;
    this.configure(config);
  }
  configure(c) {
    this.config = c;
    this.last = null;
    this.result = { planes: [], dots: [] };
    this.runways = strips(c);
    this.failure = null;
    this.next = Math.min(this.next, (this.started ?? -Infinity) + 1200);
  }
  async poll() {
    const c = this.config;
    if (!c.center || this.busy || this.clock() < this.next) return;
    this.busy = true;
    this.started = this.clock();
    try {
      const rows = await this.load(c);
      if (this.config !== c) return;
      this.result = project(rows, c, this.result.planes, this.clock());
      this.last = this.clock();
      this.failure = null;
    } catch (e) {
      if (this.config === c) this.failure = e.message === 'STALE' ? 'stale' : 'offline';
    } finally {
      this.busy = false;
      if (this.config === c)
        this.next = this.clock() + 1000 * (this.failure ? Math.max(15, c.refresh) : c.refresh);
    }
  }
  view() {
    const { center, ...prefs } = this.config;
    const age = this.last === null ? null : Math.floor((this.clock() - this.last) / 1000);
    // Polling pauses with no viewers. Do not report an expired idle cache as a feed error on return.
    const expired = age > Math.max(45, prefs.refresh * 2);
    const waking = this.busy && !this.failure && expired;
    const status = !center
      ? 'setup'
      : this.failure ||
        (age == null || waking
          ? 'loading'
          : expired
            ? 'stale'
            : this.result.planes.length
              ? 'live'
              : 'empty');
    const usable = !waking && age !== null && age < Math.max(60, prefs.refresh * 3);
    return {
      prefs,
      status,
      age: waking ? null : age,
      updated: waking ? null : this.last,
      runways: this.runways,
      ...(usable ? this.result : { planes: [], dots: [] }),
    };
  }
}
