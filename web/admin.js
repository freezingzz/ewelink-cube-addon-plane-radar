import { details, scales, distance, text, ageText, status } from './units.js';
const $ = (id) => document.getElementById(id);
const inCard = new URLSearchParams(location.search).get('from') === 'card';
document.body.classList.toggle('in-card', inCard);
$('backToCard').hidden = !inCard;
let lang = navigator.language.startsWith('zh') ? 'zh' : 'en',
  prefs,
  defaults;
let map,
  marker,
  circle,
  locationName = '',
  savedArea,
  gatewayStatus,
  timer,
  noticeTimer,
  searching = false;
const t = (zh, en) => text(lang, zh, en);
const messages = {
  INVALID: ['请检查输入并重试', 'Check the fields and retry'],
  DENIED: ['请求来源不匹配，请从插件页面重试', 'Origin mismatch. Retry from the add-on page.'],
  ADDRESS: ['请输入局域网地址与端口，不含路径', 'Enter a LAN origin with port and no path'],
  APPROVAL: ['请前往 CUBE 确认后再次申请', 'Approve in CUBE, then request access again'],
  GATEWAY: ['无法连接 CUBE，请检查网关地址', 'Cannot reach CUBE. Check the gateway URL.'],
  REAUTHORIZE: ['请重新申请 CUBE 授权', 'Request CUBE access again'],
  READBACK: ['网关未完整返回两档尺寸，请检查已有卡片', 'Card readback failed. Check sizes in CUBE.'],
  CONFLICT: [
    '现有卡片地址或尺寸冲突，已保留原卡',
    'Card address or size conflict. Existing card preserved.',
  ],
  HEIGHT: ['请检查最低和最高高度', 'Check altitude limits'],
  LOCATION: ['请先确定雷达中心', 'Choose the radar centre first'],
  BUSY: ['正在同步，请稍候', 'Sync in progress'],
};
function notify(message, error = false) {
  clearTimeout(noticeTimer);
  $('error').textContent = error ? message : '';
  $('feedback').textContent = error ? '' : message;
  noticeTimer = setTimeout(
    () => {
      $('error').textContent = $('feedback').textContent = '';
    },
    error ? 8000 : 4000,
  );
}
function failure(e) {
  notify(
    messages[e.message]
      ? t(...messages[e.message])
      : e.message.startsWith('CUBE_')
        ? t('网关拒绝请求，错误码 ', 'CUBE returned ') + e.message.slice(5)
        : t('请求失败，请检查网络或输入', 'Request failed. Check the network and input.'),
    true,
  );
}
async function api(path, data = {}) {
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(25000),
  });
  const json = await res.json();
  if (!res.ok) throw Error(json.error);
  return json;
}
function run(id, fn) {
  $(id).addEventListener('click', async () => {
    $(id).disabled = true;
    try {
      await fn();
    } catch (e) {
      failure(e);
    } finally {
      $(id).disabled = false;
    }
  });
}
function localize() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-en]').forEach((el) => {
    el.dataset.zh ||= el.textContent;
    el.textContent = el.dataset[lang];
  });
  $('language').textContent = t('English', '中文');
  if (gatewayStatus) $('connection').textContent = t(...gatewayStatus);
  $('query').placeholder = t('城市、地区、机场名称或代码', 'City, region, airport or code');
  if (prefs) {
    prefs.lang = lang;
    settings();
    showCenter();
  }
}
$('language').onclick = () => {
  lang = lang === 'zh' ? 'en' : 'zh';
  localize();
};
function field(group, key, title, options) {
  const label = document.createElement('label');
  label.className = 'setting';
  const name = document.createElement('span');
  name.textContent = title;
  const el = document.createElement(options ? 'select' : 'input');
  el.id = 'opt-' + key;
  const factor = ['min', 'max'].includes(key) ? scales[prefs.units][2] : 1;
  if (options) {
    for (const o of options) {
      const [value, caption] = Array.isArray(o) ? o : [o, o];
      el.add(new Option(caption, value));
    }
    el.value = String(prefs[key]);
  } else if (typeof prefs[key] === 'boolean') {
    el.type = 'checkbox';
    el.role = 'switch';
    el.checked = prefs[key];
  } else if (key === 'name') {
    el.maxLength = 32;
    el.placeholder = t('飞行雷达', 'Plane Radar');
    el.value = prefs.name;
  } else {
    el.type = 'number';
    el.step = 'any';
    el.placeholder = t('不限', 'Any');
    el.value = prefs[key] == null ? '' : Math.round(prefs[key] / factor);
  }
  el.oninput = () => {
    if (el.type === 'checkbox') prefs[key] = el.checked;
    else if (el.type === 'number') prefs[key] = el.value === '' ? null : Number(el.value) * factor;
    else prefs[key] = typeof prefs[key] === 'number' ? Number(el.value) : el.value;
    if (key === 'range') showCenter();
    if (key === 'units') settings();
  };
  label.append(name, el);
  $(group).append(label);
}
function settings() {
  ['basic', 'display', 'motion', 'filter'].forEach((k) => $(k).replaceChildren());
  const sec = (choices) => choices.map((v) => [v, v ? v + t(' 秒', ' s') : t('关闭', 'Off')]);
  const option = (group, key, zh, en, choices) => field(group, key, t(zh, en), choices);
  option(
    'basic',
    'range',
    '显示半径',
    'Radius',
    [5, 10, 15, 25, 50, 100].map((k) => [k, distance(k, prefs.units, true)]),
  );
  option('display', 'name', '卡片标题', 'Card title');
  option('display', 'units', '计量单位', 'Units', [
    ['metric', t('公制', 'Metric') + ' · km, m, km/h'],
    ['imperial', t('英制', 'Imperial') + ' · mi, ft, mph'],
    ['aviation', t('航空', 'Aviation') + ' · NM, ft, kt'],
  ]);
  option('display', 'direction', '航迹方向', 'Ground track', [
    ['degrees', t('角度', 'Degrees')],
    ['compass', t('八方位', 'Compass')],
  ]);
  for (const row of [
    ['rings', '距离圈', 'Range rings'],
    ['cardinal', '方位标识', 'Compass labels'],
    ['labels', '呼号标注', 'Callsign label'],
    ['highlight', '高亮当前飞机', 'Highlight focus'],
    ['runways', '附近跑道', 'Nearby runways'],
    ['outside', '范围外方向点', 'Edge dots'],
  ])
    option('display', ...row);
  option('motion', 'scan', '雷达扫描', 'Radar sweep');
  option('motion', 'sweep', '扫描一圈', 'Sweep period', sec([4, 6, 10, 15]));
  option('motion', 'smooth', '位置平滑过渡', 'Smooth movement');
  option('motion', 'trails', '保留轨迹', 'Trail history', sec([0, 15, 30, 60]));
  option('motion', 'rotate', 'CAST 轮播间隔', 'CAST rotation', sec([0, 4, 6, 10, 15]));
  option('motion', 'count', '轮播最近几架', 'Nearest to rotate', [1, 2, 3]);
  option('filter', 'ground', '包含地面飞机', 'Include ground traffic');
  const suffix = ' (' + scales[prefs.units][3] + ')';
  option('filter', 'min', '最低高度' + suffix, 'Min altitude' + suffix);
  option('filter', 'max', '最高高度' + suffix, 'Max altitude' + suffix);
  option('filter', 'refresh', '航班刷新', 'Refresh feed', sec([3, 5, 10, 15, 30]));
}
function areaKey() {
  return prefs.center ? [...prefs.center, prefs.range].join(',') : '';
}
function showAreaState() {
  const pending = prefs.center && areaKey() !== savedArea;
  $('centerAction').hidden = !pending;
  $('previewNote').hidden = !pending || !savedArea;
  $('areaState').textContent = !prefs.center
    ? ''
    : pending
      ? t('待保存', 'Unsaved')
      : t('已保存', 'Saved');
}
function showCenter() {
  const p = prefs.center;
  showAreaState();
  $('area').textContent = p
    ? [locationName, p.map((v) => v.toFixed(5)).join(', '), distance(prefs.range, prefs.units, true)]
        .filter(Boolean)
        .join(' · ')
    : t('请选择一个地点，或粘贴坐标。', 'Choose a place or paste coordinates.');
  if (!p) return;
  $('pair').value = p.join(', ');
  if (!map) return;
  if (!marker) {
    marker = L.marker(p, {
      draggable: true,
      icon: L.divIcon({ className: 'centre-pin', iconSize: [20, 20] }),
      title: t('拖动调整中心', 'Drag to adjust centre'),
    }).addTo(map);
    marker.on('drag', () => circle.setLatLng(marker.getLatLng()));
    marker.on('dragend', () => {
      const point = marker.getLatLng().wrap();
      choose([point.lat, point.lng], '', false);
    });
    circle = L.circle(p, {
      radius: prefs.range * 1000,
      color: '#167bfa',
      weight: 1.5,
      fillOpacity: 0.1,
      interactive: false,
    }).addTo(map);
  }
  marker.setLatLng(p);
  circle.setLatLng(p).setRadius(prefs.range * 1000);
}
function choose(p, name = '', fit = true) {
  if (p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180)
    throw Error('LOCATION');
  prefs.center = p.map((v) => Number(v.toFixed(6)));
  locationName = name;
  $('results').replaceChildren();
  $('searchNote').textContent = '';
  showCenter();
  if (map && fit) map.fitBounds(circle.getBounds(), { padding: [8, 8] });
}
function openMap() {
  $('map').hidden = $('mapNote').hidden = false;
  if (!map) {
    map = L.map('map', { worldCopyJump: true });
    map.setView(prefs.center || [20, 0], prefs.center ? 9 : 1);
    const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '© <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    layer.on('tileerror', () => {
      $('mapNote').textContent = t(
        '地图载入失败，仍可选择搜索结果或使用坐标。',
        'Map unavailable. Search results and coordinates still work.',
      );
    });
    map.on('click', (e) => {
      const p = e.latlng.wrap();
      choose([p.lat, p.lng], '', false);
    });
    new ResizeObserver(() => map.invalidateSize()).observe($('map'));
  }
  showCenter();
  if (circle) map.fitBounds(circle.getBounds(), { padding: [8, 8] });
}
run('mapButton', openMap);
run('usePair', () => {
  const parts = $('pair')
    .value.trim()
    .split(/[,，\s]+/);
  if (parts.length !== 2 || parts.includes('')) throw Error('LOCATION');
  choose(parts.map(Number));
});
$('locate').hidden = !window.isSecureContext || !navigator.geolocation;
run('locate', () =>
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      choose([pos.coords.latitude, pos.coords.longitude]);
      openMap();
    },
    () => notify(t('无法定位，请搜索或点地图', 'Location unavailable. Search or use the map.'), true),
    { timeout: 9000 },
  ),
);
$('lookup').onsubmit = async (e) => {
  e.preventDefault();
  const term = $('query').value.trim();
  if (!term || searching) return;
  searching = true;
  $('results').replaceChildren();
  $('searchNote').textContent = t('正在搜索…', 'Searching…');
  const append = ({ name, position }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.onclick = () => {
      choose(position, name);
      openMap();
    };
    $('results').append(button);
  };
  try {
    const local = await api('airports', { term });
    local.slice(0, 5).forEach(append);
    if (!local.some((a) => a.name.split(' · ')[0] === term.toUpperCase())) {
      try {
        const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
        url.search = new URLSearchParams({ name: term, count: 5, language: lang });
        const json = await (await fetch(url, { signal: AbortSignal.timeout(6500) })).json();
        if ($('results').hasChildNodes() || $('searchNote').textContent)
          for (const p of json.results || [])
            append({
              name: [p.name, p.admin1, p.country].filter(Boolean).join(' · '),
              position: [p.latitude, p.longitude],
            });
      } catch {
        if (!$('results').hasChildNodes() && $('searchNote').textContent) {
          $('searchNote').textContent = t(
            '城市搜索暂不可用，请用机场代码、地图或坐标。',
            'City lookup unavailable. Try an airport code, map or coordinates.',
          );
          return;
        }
      }
    }
    if ($('searchNote').textContent)
      $('searchNote').textContent = $('results').hasChildNodes() ? '' : t('未找到地点', 'No results');
  } catch (e) {
    failure(e);
  } finally {
    searching = false;
  }
};
run('reset', () => {
  prefs = { ...defaults, center: prefs.center, lang };
  settings();
  showCenter();
  notify(t('已恢复默认选项，保存后生效', 'Defaults restored. Save to apply.'));
});
async function saveSettings() {
  if (!prefs.center) {
    $('locationPanel').open = true;
    throw Error('LOCATION');
  }
  const parts = $('pair')
    .value.trim()
    .split(/[,，\s]+/);
  if (parts.length !== 2 || !parts.every((x, i) => x !== '' && Number(x) === prefs.center[i])) {
    $('locationPanel').open = true;
    $('manual').open = true;
    notify(t('请先点「采用」确认坐标', 'Choose Use to confirm your coordinates first.'), true);
    return;
  }
  const submittedArea = areaKey();
  $('save').disabled = $('saveCenter').disabled = true;
  try {
    await api('save', { prefs });
  } finally {
    $('save').disabled = $('saveCenter').disabled = false;
  }
  savedArea = submittedArea;
  showAreaState();
  notify(
    areaKey() === savedArea
      ? t('已保存，卡片将自动刷新', 'Saved. Cards refresh automatically.')
      : t('已保存上次提交的范围，新选择仍待保存', 'Previous area saved. New selection is unsaved.'),
  );
  refresh();
}
run('save', saveSettings);
run('saveCenter', saveSettings);
for (const action of ['authorize', 'sync']) {
  run(action, async () => {
    const result = await api(action, { origin: $('origin').value.trim(), base: $('base').value.trim() });
    gatewayStatus =
      action === 'authorize'
        ? ['已授权，请同步卡片', 'Access granted. Sync your card.']
        : result.action === 'created'
          ? ['已创建并核对卡片', 'Card created and verified']
          : ['卡片已是最新', 'Card already up to date'];
    $('connection').textContent = t(...gatewayStatus);
    notify($('connection').textContent);
  });
}
async function refresh() {
  clearTimeout(timer);
  if (inCard) return;
  try {
    const v = await (await fetch('/api/view')).json();
    $('flightStatus').textContent = [status(v, true), ageText(v)].filter(Boolean).join(' · ');
    $('aircraft').replaceChildren();
    if (v.status === 'live')
      for (const p of v.planes) {
        const row = document.createElement('div');
        row.className = 'flight';
        const vals = details(p, v.prefs);
        for (let i = 0; i < 6; i++) {
          if (i % 3 === 0) row.append(document.createElement('div'));
          const el = document.createElement(['b', 'small', 'strong'][i] || 'span');
          el.textContent = vals[i];
          row.lastChild.append(el);
        }
        $('aircraft').append(row);
      }
  } catch {
    $('flightStatus').textContent = t('无法连接', 'Offline');
    $('aircraft').replaceChildren();
  } finally {
    clearTimeout(timer);
    timer = setTimeout(refresh, 3000);
  }
}
async function start() {
  const data = await api('admin');
  prefs = data.prefs;
  savedArea = areaKey();
  defaults = data.defaults;
  if (prefs.center) lang = prefs.lang;
  $('admin').hidden = false;
  if (!inCard) $('preview').src = '/card/web?preview';
  if (window.innerWidth < 781 || !prefs.center) $('aircraft').closest('details').open = false;
  $('origin').value = data.origin || location.protocol + '//' + location.hostname;
  $('base').value = data.base || location.origin;
  $('cube').open = !data.registered;
  $('locationPanel').open = !prefs.center;
  if (inCard) $('display').closest('details').open = false;
  gatewayStatus = data.registered
    ? ['已登记', 'Registered']
    : data.authorized
      ? ['已授权', 'Authorized']
      : ['尚未授权', 'Not authorized'];
  localize();
  refresh();
}
start().catch(failure);
