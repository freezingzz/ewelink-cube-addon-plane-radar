import { isIP } from 'node:net';

export function address(input) {
  let u;
  try {
    u = new URL(input.includes('://') ? input : 'http://' + input);
  } catch {
    throw Error('ADDRESS');
  }
  if (
    !['http:', 'https:'].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.pathname !== '/' ||
    u.search ||
    u.hash
  )
    throw Error('ADDRESS');
  const h = u.hostname;
  const local =
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.lan') ||
    h === '[::1]' ||
    (isIP(h) === 4 && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h));
  if (!local) throw Error('ADDRESS');
  return u.origin;
}
export function definition(base) {
  return {
    label: 'Plane Radar',
    web_settings: {
      default: '2×1',
      dimensions: [{ size: '2×1', src: base + '/card/web' }],
      drawer_component: { src: base + '/manage' },
    },
    cast_settings: {
      default: '6×4',
      dimensions: ['6x4', '4x4'].map((grid) => ({
        size: grid.replace('x', '×'),
        src: base + '/card/' + grid,
      })),
    },
  };
}
const size = (s) => String(s).replace(/[×X]/g, 'x');
function same(card, want) {
  return (
    card.web_settings?.drawer_component?.src === want.web_settings.drawer_component.src &&
    ['web_settings', 'cast_settings'].every((k) => {
      const part = card[k],
        expected = want[k];
      return (
        size(part?.default) === size(expected.default) &&
        part?.dimensions?.length === expected.dimensions.length &&
        expected.dimensions.every((item) =>
          part.dimensions.some((d) => size(d.size) === size(item.size) && d.src === item.src),
        )
      );
    })
  );
}

async function call(origin, path, token, body) {
  let res, json;
  try {
    res = await fetch(origin + '/open-api/v2/rest/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    json = await res.json();
  } catch {
    throw Error('GATEWAY');
  }
  if (!res.ok || json?.error !== 0) {
    if (json?.error === 401 || res.status === 401) throw Error(token ? 'REAUTHORIZE' : 'APPROVAL');
    throw Error('CUBE_' + (Number.isInteger(json?.error) ? json.error : res.status));
  }
  return json.data;
}
export async function authorize(origin) {
  const data = await call(origin, 'bridge/access_token?app_name=Plane%20Radar');
  if (typeof data?.token !== 'string' || !/^[!-~]{16,4096}$/.test(data.token)) throw Error('GATEWAY');
  return data.token;
}
export async function sync({ origin, base, token, id }) {
  if (!token) throw Error('REAUTHORIZE');
  const want = definition(base);
  const list = async () => {
    const cards = await call(origin, 'ui/cards', token);
    if (!Array.isArray(cards) || cards.some((c) => typeof c?.id !== 'string')) throw Error('GATEWAY');
    return cards;
  };
  const cards = await list();
  const matches = cards.filter(
    (c) =>
      c.id === id ||
      c.label === want.label ||
      c.web_settings?.drawer_component?.src === want.web_settings.drawer_component.src,
  );
  if (matches.length) {
    if (matches.length !== 1 || !same(matches[0], want)) throw Error('CONFLICT');
    return { id: matches[0].id, action: 'unchanged' };
  }
  const created = await call(origin, 'ui/cards', token, want);
  if (!created?.id || typeof created.id !== 'string') throw Error('READBACK');
  const stored = (await list()).find((c) => c.id === created.id);
  if (!stored || !same(stored, want)) throw Error('READBACK');
  return { id: created.id, action: 'created' };
}
