import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Feed, project, strips, relative, validate, airportSearch } from '../radar.js';
import { details, distance } from '../web/units.js';
import { address, authorize, sync } from '../cube.js';
import { app } from '../server.js';
import { sample } from './demo.js';

const c = validate({ center: [31.1434, 121.805] });
const one = sample(1)(c)[0];
test('single location, strict settings and handling of antimeridian', () => {
  assert.throws(() => validate({ center: [c.center, c.center] }));
  assert.throws(() => validate({ center: [91, 0] }));
  assert.throws(() => validate({ min: 1200, max: 50 }));
  assert.throws(() => validate({ refresh: 1 }));
  assert.ok(relative([0, 179.99], [0, -179.99]).km < 2.3);
  assert.equal(airportSearch('PVG')[0].position[1], 121.805);
  assert.ok(airportSearch('上海浦东').length);
  assert.ok(strips({ ...c, runways: true }).length);
});
test('3/8/16 targets remain plotted, sorted and converted', () => {
  for (const n of [3, 8, 16]) {
    const { planes } = project(sample(n)(c), c);
    assert.equal(planes.length, n);
    assert.deepEqual(
      planes.slice(0, 3).map((p) => p.callsign),
      ['CES218', 'CCA983', 'CSN627'],
    );
    assert.deepEqual(details(planes[0], c), ['CES218', 'A321', '4.2 km', '1,850 m', '428 km/h', '053°']);
    assert.equal(details(planes[0], { ...c, units: 'imperial' })[4], '266 mph');
    assert.equal(distance(15, 'aviation'), '8.1 NM');
  }
});
test('out of range, stale, missing and ground positions', () => {
  const outside = { ...one, hex: 'outside', lat: c.center[0] + 0.15 };
  const ground = { ...one, alt_baro: 'ground' };
  assert.equal(project([one, one], c).planes.length, 1);
  assert.equal(
    project([ground, { ...one, lat: null }, { ...one, seen_pos: 70 }, outside], c).planes.length,
    0,
  );
  assert.equal(project([ground, outside], { ...c, outside: true, ground: true }).dots.length, 1);
  assert.equal(project([ground], { ...c, ground: true }).planes.length, 1);
  assert.equal(project([one], { ...c, min: 2500 }).planes.length, 0);
  const unknown = project(
    [{ ...one, flight: '', t: null, gs: undefined, alt_baro: null, track: null }],
    c,
  ).planes[0];
  assert.deepEqual(details(unknown, c), ['—', '—', '4.2 km', '—', '—', '—']);
});
test('shared polling, trail expiry, outage and recovery', async () => {
  let calls = 0,
    now = 100000;
  const feed = new Feed(
    c,
    async () => {
      calls++;
      if (calls === 3) throw Error();
      return calls > 3 ? [] : [one];
    },
    () => now,
  );
  assert.equal(feed.view().status, 'loading');
  await Promise.all([feed.poll(), feed.poll(), feed.poll()]);
  assert.equal(calls, 1);
  now += 5500;
  await feed.poll();
  assert.equal(feed.view().planes[0].history.length, 2);
  now += 5500;
  await feed.poll();
  assert.equal(feed.view().status, 'offline');
  now += 90000;
  assert.equal(feed.view().planes.length, 0);
  await feed.poll();
  assert.equal(feed.view().status, 'empty');
  assert.equal('center' in feed.view().prefs, false);
});
test('idle cards wait for fresh data, but a stale provider still reports stale', async () => {
  let now = 100000, resolve, reject;
  const feed = new Feed(c, () => new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  }), () => now);
  let pending = feed.poll();
  resolve([one]);
  await pending;
  assert.equal(feed.view().status, 'live');
  now += 49000;
  pending = feed.poll();
  const waiting = feed.view();
  assert.equal(waiting.status, 'loading');
  assert.equal(waiting.age, null);
  assert.equal(waiting.updated, null);
  assert.equal(waiting.planes.length, 0);
  reject(Error('STALE'));
  await pending;
  assert.equal(feed.view().status, 'stale');
  now += 16000;
  pending = feed.poll();
  assert.equal(feed.view().status, 'stale');
  resolve([one]);
  await pending;
  assert.equal(feed.view().status, 'live');
  assert.equal(feed.view().planes.length, 1);
});
test('late response cannot pollute a new centre', async () => {
  let finish;
  const feed = new Feed(
    c,
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  const old = feed.poll();
  feed.configure(validate({ center: [0, 0] }));
  finish([one]);
  await old;
  assert.equal(feed.view().planes.length, 0);
  assert.equal(feed.view().status, 'loading');
});

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}
async function close(server) {
  server.close();
  server.closeAllConnections();
  await once(server, 'close');
}
test('CUBE approval, single card, readback with normalized grid and collision', async (t) => {
  const cards = [];
  let approved = false,
    token = 'local-mock-authorization',
    discard = false;
  const gateway = createServer(async (req, res) => {
    const reply = (data, error = 0) => res.end(JSON.stringify({ data, error }));
    if (req.url.includes('access_token')) return reply({ token }, approved ? 0 : 401);
    if (req.headers.authorization !== 'Bearer ' + token) return reply(null, 401);
    if (req.method === 'GET') return reply(cards);
    let body = '';
    for await (const chunk of req) body += chunk;
    const def = JSON.parse(body);
    if (discard) def.cast_settings.dimensions.pop();
    cards.push({ id: 'card1', ...def });
    reply({ id: 'card1' });
  });
  const origin = await listen(gateway);
  t.after(() => close(gateway));
  await assert.rejects(authorize(origin), /APPROVAL/);
  approved = true;
  const opts = { origin, base: 'http://localhost:3096', token: await authorize(origin) };
  assert.equal((await sync(opts)).action, 'created');
  assert.deepEqual(
    cards[0].cast_settings.dimensions.map((d) => d.size),
    ['6×4', '4×4'],
  );
  assert.deepEqual(
    cards[0].web_settings.dimensions.map((d) => d.size),
    ['2×1'],
  );
  cards[0].cast_settings.dimensions[0].size = '6x4';
  assert.equal((await sync(opts)).action, 'unchanged');
  await assert.rejects(sync({ ...opts, base: 'http://localhost:3097' }), /CONFLICT/);
  assert.equal(cards.length, 1);
  cards.length = 0;
  discard = true;
  await assert.rejects(sync(opts), /READBACK/);
  assert.throws(() => address('https://example.com'));
  assert.equal(address('192.168.1.10:3096'), 'http://192.168.1.10:3096');
});
function post(base, path, body = {}, origin = base) {
  return fetch(base + '/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
}
test('direct settings on first use and restart, with a separate read-only feed', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'plane-radar-'));
  let server = app({ dir, loader: sample(8) }),
    base = await listen(server);
  t.after(async () => {
    await close(server);
    rmSync(dir, { recursive: true, force: true });
  });
  const view = async () => (await fetch(base + '/api/view')).json();
  const admin = async () => (await post(base, 'admin')).json();
  assert.equal((await view()).status, 'setup');
  assert.equal((await admin()).prefs.center, null);
  assert.equal((await admin()).authorized, false);
  const airports = await (await post(base, 'airports', { term: 'PVG' })).json();
  assert.deepEqual(airports[0].position, c.center);
  for (const origin of ['https://example.org', 'null']) {
    assert.equal((await post(base, 'save', { prefs: c }, origin)).status, 403);
  }
  assert.equal((await admin()).prefs.center, null);
  assert.equal((await post(base, 'save', { prefs: c })).status, 200);
  const snapshot = await view();
  assert.equal(snapshot.planes.length, 8);
  assert.ok(!('first' in snapshot) && !('center' in snapshot.prefs));
  await close(server);
  server = app({ dir, loader: sample(8) });
  base = await listen(server);
  assert.deepEqual((await admin()).prefs, c);
  assert.equal((await view()).status, 'loading');
  assert.equal((await view()).planes.length, 8);
});
test('upgrading removes only the old verifier and retains CUBE access and registration', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'plane-radar-'));
  const file = join(dir, 'settings.json');
  const keep = {
    prefs: c,
    origin: 'http://localhost',
    base: 'http://localhost:3096',
    id: 'test-card',
    token: 'mock-gateway-token',
  };
  writeFileSync(file, JSON.stringify({ ...keep, auth: { salt: 'old', hash: 'obsolete' } }));
  const server = app({ dir, loader: sample(8) });
  const base = await listen(server);
  t.after(async () => {
    await close(server);
    rmSync(dir, { recursive: true, force: true });
  });
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), keep);
  const settings = await (await post(base, 'admin')).json();
  assert.deepEqual(settings.prefs, c);
  assert.ok(settings.authorized && settings.registered);
  assert.ok(!('auth' in settings) && !('token' in settings));
  const prefs = { ...c, units: 'imperial' };
  assert.equal((await post(base, 'save', { prefs })).status, 200);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { ...keep, prefs });
});
