export const scales = {
  metric: [1, 'km', 1, 'm', 'km/h'],
  imperial: [1.609344, 'mi', 0.3048, 'ft', 'mph'],
  aviation: [1.852, 'NM', 0.3048, 'ft', 'kt'],
};
export const text = (lang, zh, en) => (lang === 'en' ? en : zh);
export function distance(km, units, trim = false) {
  const [d, s] = scales[units];
  const n = (km / d).toFixed(1);
  return (trim ? Number(n) : n) + ' ' + s;
}
export function details(plane, c) {
  const { lang, units } = c;
  const [d, , h, u, s] = scales[units],
    t = plane.track;
  let course = '—';
  if (t != null) {
    const names =
      lang === 'en'
        ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
        : ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    course =
      c.direction === 'compass'
        ? names[Math.round(t / 45) % 8]
        : String(Math.round(t) % 360).padStart(3, '0') + '°';
  }
  return [
    plane.callsign,
    plane.type,
    distance(plane.km, units),
    plane.ground
      ? text(lang, '地面', 'Ground')
      : plane.altitude == null
        ? '—'
        : Math.round(plane.altitude / h).toLocaleString('en-US') + ' ' + u,
    plane.speed == null ? '—' : Math.round(plane.speed / d) + ' ' + s,
    course,
  ];
}
export function status(v, preview = false) {
  const en = v.prefs.lang === 'en',
    t = (a, b) => (en ? b : a);
  const msg = {
    setup: preview
      ? t('保存地点后显示航班', 'Save a location to see flights')
      : t('请先在 CUBE 设置地点', 'Set location in CUBE'),
    loading: t('正在获取航班', 'Loading flights'),
    offline: t('数据源不可用', 'Feed offline'),
    stale: t('数据已过期', 'Stale data'),
    empty: t('附近暂无飞机', 'No aircraft nearby'),
  };
  return msg[v.status] || '';
}
export function ageText(v) {
  if (v.demo) return text(v.prefs.lang, '模拟数据', 'Demo');
  if (v.age == null) return '';
  const s = v.age < 60 ? v.age + ' s' : Math.floor(v.age / 60) + ' min';
  return text(v.prefs.lang, s.replace(' s', ' 秒').replace(' min', ' 分钟') + '前更新', s + ' ago');
}
