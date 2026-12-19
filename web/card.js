import { ageText, details, distance, status, text } from './units.js';
const $ = (id) => document.getElementById(id);
const layout = location.pathname.split('/').pop();
const web = layout === 'web',
  small = layout === '4x4';
$('card').className = web ? 'web' : small ? 'small' : 'wide';
const preview = web && new URLSearchParams(location.search).has('preview');
$('settings').hidden = !web || preview;
// CUBE embeds the Web tile without popup permission. Stay inside this frame.
if (web && window.self !== window.top) {
  $('settings').target = '_self';
  $('settings').href = '/manage?from=card';
}
const canvas = $('scope'),
  ctx = canvas.getContext('2d');
const planeShape = new Path2D(
  'M0 -10 Q2 -10 2 -5 L2 -2 L9 3 L9 5 L2 3 L1.5 7 L4 9 L4 10 L0 9 L-4 10 L-4 9 L-1.5 7 L-2 3 L-9 5 L-9 3 L-2 -2 L-2 -5 Q-2 -10 0 -10',
);
const tau = 2 * Math.PI,
  blue = '#147bfa',
  green = '#0aa050';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let view,
  focusId,
  positions = new Map(),
  transition = 0,
  lastTick = -1,
  lastFrame = -1,
  focusSince = 0;
const active = () => view?.status === 'live';
function setFocus() {
  const c = view.prefs,
    top = view.planes.slice(0, c.count);
  const idx = top.findIndex((p) => p.id === focusId);
  const now = Date.now();
  if (!active() || web || !c.rotate || idx < 0) {
    focusId = top[0]?.id;
    focusSince = now;
  } else if (now - focusSince >= c.rotate * 1000) {
    focusId = top[(idx + 1) % top.length].id;
    focusSince = now;
  }
}
function render() {
  setFocus();
  const c = view.prefs;
  const t = (zh, en) => text(c.lang, zh, en);
  document.documentElement.lang = c.lang;
  $('name').textContent = c.name || t('飞行雷达', 'Plane Radar');
  $('settings').textContent = t('设置', 'Settings');
  $('total').textContent = ['empty', 'live'].includes(view.status)
    ? t(view.planes.length + ' 架', view.planes.length + ' aircraft')
    : '';
  $('age').textContent = ageText(view);
  $('radius').textContent = distance(c.range, c.units, true);
  $('notice').textContent = status(view, preview);
  $('card').classList.toggle('paused', !active());
  $('card').classList.toggle('failed', ['offline', 'stale'].includes(view.status));
  $('rows').replaceChildren();
  const planes = web
    ? view.planes.slice(0, 1)
    : small
      ? view.planes.filter((p) => p.id === focusId)
      : view.planes.slice(0, 3);
  if (active())
    for (const p of planes) {
      const row = $('row').content.firstElementChild.cloneNode(true);
      const values = details(p, c);
      row.classList.toggle('selected', p.id === focusId && c.highlight);
      row.querySelectorAll('b,small,strong,span').forEach((el, i) => (el.textContent = values[i]));
      $('rows').append(row);
    }
  canvas.setAttribute(
    'aria-label',
    [
      $('name').textContent,
      $('total').textContent,
      $('notice').textContent,
      ...planes.map((p) => p.callsign),
    ].join(' '),
  );
  draw(performance.now());
}
function receive(next) {
  if (view?.updated !== next.updated || view?.status !== next.status) {
    positions = new Map(
      active() &&
      next.status === 'live' &&
      view?.prefs.range === next.prefs.range &&
      next.updated - view.updated < (view.prefs.refresh + 12) * 1000
        ? view.planes.map((p) => [p.id, p])
        : [],
    );
    transition = performance.now();
  }
  view = next;
  lastTick = Date.now();
  render();
}
async function poll() {
  try {
    const response = await fetch('/api/view', { signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw Error();
    receive(await response.json());
  } catch {
    if (view) {
      const age = view.age == null ? null : view.age + Math.round((Date.now() - lastTick) / 1000);
      receive({ ...view, status: 'offline', age, planes: age > 60 ? [] : view.planes });
    } else {
      $('card').classList.add('failed', 'paused');
      $('notice').textContent = '服务不可用 / Offline';
    }
  } finally {
    setTimeout(poll, document.hidden ? 5000 : 1000);
  }
}
function dot(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
}
function draw(now) {
  if (!view || !canvas.clientWidth || !canvas.clientHeight) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio || 1, 3);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const c = view.prefs;
  const r = Math.min(w, h) / 2 - (c.cardinal ? 18 : 9),
    unit = r / c.range;
  if (r <= 0) return;
  ctx.setTransform(dpr, 0, 0, dpr, (w * dpr) / 2, (h * dpr) / 2);
  ctx.clearRect(-w / 2, -h / 2, w, h);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.lineWidth = 1;
  dot(0, 0, r, '#f2f8ff');
  ctx.strokeStyle = '#c0dafa';
  for (const radius of c.rings ? [r, (r * 2) / 3, r / 3] : [r]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.stroke();
  }
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 24; i++) {
    const x = Math.sin((tau * i) / 24),
      y = -Math.cos((tau * i) / 24);
    ctx.beginPath();
    ctx.moveTo(x * r, y * r);
    ctx.lineTo(x * (r - 4), y * (r - 4));
    ctx.stroke();
    if (c.cardinal && i % 6 === 0) {
      ctx.fillStyle = '#53647b';
      ctx.font = '600 11px system-ui';
      ctx.fillText('NESW'[i / 6], x * (r + 10), y * (r + 10));
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, tau);
  ctx.clip();
  ctx.strokeStyle = '#8299b7';
  ctx.lineWidth = 2;
  for (const [a, b] of view.runways) {
    ctx.beginPath();
    ctx.moveTo(a.x * unit, a.y * unit);
    ctx.lineTo(b.x * unit, b.y * unit);
    ctx.stroke();
  }
  if (c.scan && !reduced.matches && ['live', 'empty'].includes(view.status)) {
    const angle = (now * tau) / (c.sweep * 1000);
    ctx.save();
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, -r, 0, 0);
    g.addColorStop(0, '#208ffc00');
    g.addColorStop(1, '#168bff36');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, -1, 0);
    ctx.fill();
    ctx.strokeStyle = '#63acff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  dot(0, 0, 4.5, 'white');
  dot(0, 0, 3, blue);
  if (active()) for (const [x, y] of view.dots) dot(x * r, y * r, 2.3, '#69a5ef');
  const ease = c.smooth && !reduced.matches ? Math.min(1, Math.max(0, (now - transition) / 1200)) : 1;
  const dense = view.planes.length > 8;
  const markers = view.planes
    .map((p) => {
      const prev = positions.get(p.id) || p;
      const x = unit * (p.x * ease + prev.x * (1 - ease)),
        y = unit * (p.y * ease + prev.y * (1 - ease));
      const selected = focusId === p.id && c.highlight && active();
      return { p, x, y, selected };
    })
    .reverse()
    .sort((a, b) => Number(a.selected) - Number(b.selected));
  for (const { p, x, y, selected } of markers) {
    const color = active() ? (selected ? green : blue) : '#919ba9';
    const size = selected
      ? Math.min(18, r * 0.23)
      : Math.max(6, Math.min(dense ? 12 : 16, r * (dense ? 0.13 : 0.19)));
    if (c.trails && (!dense || selected) && p.history.length >= 2) {
      ctx.strokeStyle = color + '73';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const [hx, hy] of p.history.slice(0, -1)) ctx.lineTo(hx * unit, hy * unit);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    if (selected) {
      ctx.strokeStyle = '#41b87999';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.7, 0, tau);
      ctx.stroke();
    }
    if (p.track == null) dot(x, y, size / 4, color);
    else {
      ctx.save();
      ctx.fillStyle = color;
      ctx.translate(x, y);
      ctx.rotate((p.track * tau) / 360);
      ctx.scale(size / 20, size / 20);
      ctx.fill(planeShape);
      ctx.restore();
    }
    if (selected && c.labels && !web && !dense && p.callsign !== '—') {
      ctx.font = '600 11px system-ui';
      const half = ctx.measureText(p.callsign).width / 2 + 3;
      for (const [tx, ty] of [
        [x, y - 19],
        [x, y + 19],
        [x + half + 15, y],
        [x - half - 15, y],
      ]) {
        if (
          Math.hypot(Math.abs(tx) + half, Math.abs(ty) + 7) > r ||
          markers.some((m) => Math.abs(m.x - tx) < half + 8 && Math.abs(m.y - ty) < 15) ||
          (Math.abs(tx) < half + 4 && Math.abs(ty) < 12)
        )
          continue;
        ctx.fillStyle = '#f7fbffec';
        ctx.fillRect(tx - half, ty - 7, 2 * half, 14);
        ctx.fillStyle = '#087d43';
        ctx.fillText(p.callsign, tx, ty);
        break;
      }
    }
  }
}
function animate(now) {
  if (
    view &&
    now - lastFrame > 45 &&
    !reduced.matches &&
    (active() || view.status === 'empty') &&
    (view.prefs.scan || (view.prefs.smooth && now - transition < 1300))
  ) {
    draw(now);
    lastFrame = now;
  }
  requestAnimationFrame(animate);
}
new ResizeObserver(() => draw(performance.now())).observe(canvas);
poll();
requestAnimationFrame(animate);
