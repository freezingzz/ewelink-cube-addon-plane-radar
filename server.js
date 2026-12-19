import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Feed, validate, airportSearch, defaults } from './radar.js';
import { address, authorize, sync } from './cube.js';

const web = new Map(
  ['style.css', 'card.js', 'admin.js', 'units.js', 'card.html', 'admin.html'].map((p) => [
    '/' + p,
    'web/' + p,
  ]),
);
for (const p of ['leaflet.js', 'leaflet.css']) web.set('/vendor/' + p, 'node_modules/leaflet/dist/' + p);
const type = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html' };
async function payload(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw Error('INVALID');
  const { origin, host } = req.headers;
  if (origin !== undefined && (!URL.canParse(origin) || new URL(origin).host !== host))
    throw Error('DENIED');
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 16384) throw Error('INVALID');
  }
  return JSON.parse(body);
}
export function app({ dir, loader, demo = false }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const filename = resolve(dir, 'settings.json');
  let db = existsSync(filename) ? JSON.parse(readFileSync(filename, 'utf8')) : { prefs: defaults };
  const feed = new Feed(validate(db.prefs), loader);
  let busy = false;
  function save(change) {
    const next = { ...db, ...change };
    writeFileSync(filename + '.new', JSON.stringify(next), { mode: 0o600 });
    renameSync(filename + '.new', filename);
    db = next;
  }
  // Older volumes stored a local password verifier alongside CUBE registration.
  if (Object.hasOwn(db, 'auth')) {
    delete db.auth;
    save({});
  }
  async function handle(req, path) {
    if (path === '/api/view' && req.method === 'GET') {
      void feed.poll();
      return { ...feed.view(), demo };
    }
    if (req.method !== 'POST') throw Error('INVALID');
    const data = await payload(req);
    switch (path) {
      case '/api/admin':
        return {
          prefs: feed.config,
          defaults,
          origin: db.origin,
          base: db.base,
          authorized: Boolean(db.token),
          registered: Boolean(db.id),
        };
      case '/api/airports':
        return airportSearch(String(data.term).slice(0, 100));
      case '/api/save': {
        const prefs = validate(data.prefs);
        save({ prefs });
        feed.configure(prefs);
        void feed.poll();
        return { ok: true };
      }
      case '/api/authorize':
      case '/api/sync': {
        if (busy) throw Error('BUSY');
        busy = true;
        try {
          const origin = address(data.origin),
            base = address(data.base);
          if (path === '/api/authorize') {
            const token = await authorize(origin);
            save({ origin, base, token, id: origin === db.origin ? db.id : null });
            return { ok: true };
          }
          if (db.origin !== origin) throw Error('REAUTHORIZE');
          const result = await sync({ ...db, base });
          save({ id: result.id, base });
          return { action: result.action };
        } finally {
          busy = false;
        }
      }
      default:
        throw Error('INVALID');
    }
  }
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self' https://geocoding-api.open-meteo.com; object-src 'none'; base-uri 'none'",
    );
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      let path = new URL(req.url, 'http://localhost').pathname;
      if (path.startsWith('/api/')) return res.end(JSON.stringify(await handle(req, path)));
      if (path === '/health') return res.end('{"ok":true}');
      if (['/', '/manage'].includes(path)) path = '/admin.html';
      if (['/card/web', '/card/6x4', '/card/4x4'].includes(path)) path = '/card.html';
      const file = web.get(path);
      if (!file || req.method !== 'GET') {
        res.writeHead(404);
        return res.end('{}');
      }
      const bytes = readFileSync(new URL('./' + file, import.meta.url));
      res.setHeader('Content-Type', type[extname(file)] + '; charset=utf-8');
      res.end(bytes);
    } catch (e) {
      res.statusCode = e.message === 'DENIED' ? 403 : 400;
      res.end(JSON.stringify({ error: /^[A-Z_0-9]+$/.test(e.message) ? e.message : 'INVALID' }));
    }
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3096);
  app({ dir: process.env.DATA_DIR || '.local/data' }).listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log('Plane Radar • ' + port),
  );
}
