import { app } from '../server.js';

export function sample(count = 8) {
  const positions = [
    [0.24, 0.14, 53],
    [-0.43, 0.3, 137],
    [-0.18, -0.63, 254],
    [0.72, -0.3, 18],
    [0.05, 0.83, 286],
    [-0.68, -0.2, 22],
    [0.44, -0.58, 313],
    [0.56, 0.54, 111],
    [-0.8, 0.18, 355],
    [-0.28, 0.76, 25],
    [-0.52, -0.48, 48],
    [0.68, 0.06, 178],
    [0.16, -0.76, 192],
    [0.82, 0.28, 49],
    [-0.58, 0.58, 188],
    [0.2, 0.66, 90],
  ];
  return (c) =>
    positions.slice(0, count).map(([x, y, track], i) => ({
      hex: 'demo' + i,
      flight: ['CES218', 'CCA983', 'CSN627'][i] || 'DEMO' + i,
      t: ['A321', 'B738', 'A320'][i % 3],
      track,
      alt_baro: [6070, 10007, 14009][i % 3],
      gs: [231, 284, 329][i % 3],
      seen_pos: 1,
      lat: c.center[0] + (c.range * y) / 111.195,
      lon: c.center[1] + (c.range * x) / (111.195 * Math.cos((c.center[0] * Math.PI) / 180)),
    }));
}
if (import.meta.url === new URL('file://' + process.argv[1]).href) {
  const server = app({
    dir: process.env.DATA_DIR || '.local/demo',
    loader: sample(Number(process.env.COUNT || 8)),
    demo: true,
  });
  server.listen(Number(process.env.PORT || 0), '127.0.0.1', () => console.log(server.address().port));
}
