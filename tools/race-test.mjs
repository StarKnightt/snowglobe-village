// Two villagers click the same empty cell at the same moment. Exactly one must win.
import { ConvexHttpClient } from 'convex/browser';
import { readFileSync } from 'node:fs';

const url = readFileSync('.env.local', 'utf8').match(/VITE_CONVEX_URL=(\S+)/)[1];
const a = new ConvexHttpClient(url);
const b = new ConvexHttpClient(url);
const cell = { x: -6, z: 4 };
const go = (c, id, name) =>
  c.mutation('village:place', { villagerId: id, name, ...cell, kind: 'pine', rot: 0 }).then(() => 'won', (e) => `lost (${JSON.stringify(e.data)})`);
const results = await Promise.all([go(a, 'racetesta0000001', 'Racer A'), go(b, 'racetestb0000001', 'Racer B')]);
console.log('A:', results[0]);
console.log('B:', results[1]);
const rows = (await a.query('village:pieces', {})).filter((p) => p.x === cell.x && p.z === cell.z);
console.log('rows in that cell:', rows.length, rows.map((r) => r.by));
// tidy up the winner's piece
for (const r of rows) await a.mutation('village:remove', { villagerId: r.mine, id: r.id });
process.exit(rows.length === 1 && results.filter((r) => r === 'won').length === 1 ? 0 : 1);
