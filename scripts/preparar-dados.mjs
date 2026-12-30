// Prepara os dados do mapa a partir do GTFS da Carris Metropolitana (TML).
// Uso: node scripts/preparar-dados.mjs <pasta-do-gtfs-descompactado>
// GTFS: https://api.carrismetropolitana.pt/v2/gtfs  (licença CC BY 4.0)
// Saída: pasta data/ (linhas, paragens e um arquivo por linha).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const GTFS = process.argv[2];
if (!GTFS) { console.error('Informe a pasta do GTFS.'); process.exit(1); }
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(RAIZ, 'data');
fs.rmSync(path.join(DATA, 'linhas'), { recursive: true, force: true });
fs.mkdirSync(path.join(DATA, 'linhas'), { recursive: true });

function dividir(l) {
  if (!l.includes('"')) return l.split(',');
  const out = []; let cur = '', q = false;
  for (let k = 0; k < l.length; k++) {
    const c = l[k];
    if (c === '"') { if (q && l[k + 1] === '"') { cur += '"'; k++; } else q = !q; }
    else if (c === ',' && !q) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}
function lerCsv(nome) {
  const linhas = fs.readFileSync(path.join(GTFS, nome), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  const cab = dividir(linhas[0]);
  return linhas.slice(1).map((l) => { const v = dividir(l); const o = {}; cab.forEach((c, i) => (o[c] = v[i])); return o; });
}
async function porLinha(nome, fn) {
  const rl = readline.createInterface({ input: fs.createReadStream(path.join(GTFS, nome)), crlfDelay: Infinity });
  let cab;
  for await (const l of rl) { if (!cab) { cab = dividir(l.replace(/^\uFEFF/, '')); continue; } if (l) fn(dividir(l), cab); }
}
const r5 = (x) => Math.round(x * 1e5) / 1e5;
// "[FNANW][A2L1N]4001_0_3" -> "4001_0_3" (tira o plano e o operador, que mudam de período para período)
const limpo = (id) => String(id || '').replace(/^(\[[^\]]*\])+/, '');

function simplificar(pts, tol = 6e-5) {
  if (pts.length < 3) return pts;
  const manter = new Uint8Array(pts.length); manter[0] = manter[pts.length - 1] = 1;
  const pilha = [[0, pts.length - 1]];
  while (pilha.length) {
    const [a, b] = pilha.pop(); let max = 0, idx = -1;
    const [x1, y1] = pts[a], [x2, y2] = pts[b]; const dx = x2 - x1, dy = y2 - y1; const d2 = dx * dx + dy * dy || 1e-18;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = pts[i]; let t = ((x - x1) * dx + (y - y1) * dy) / d2; t = Math.max(0, Math.min(1, t));
      const ex = x1 + t * dx - x, ey = y1 + t * dy - y; const d = ex * ex + ey * ey;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol * tol) { manter[idx] = 1; pilha.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => manter[i]);
}

console.log('linhas…');
const linhas = {};      // "1740" -> [numero, nome, cor, corTexto, tipo]
const linhaDaRota = {}; // route_id -> "1740"
for (const r of lerCsv('routes.txt')) {
  const lid = limpo(r.route_id).replace(/_\d+$/, '');
  linhaDaRota[r.route_id] = lid;
  const variante = +(/_(\d+)$/.exec(r.route_id)?.[1] ?? 0);
  if (!linhas[lid] || variante === 0) linhas[lid] = [r.route_short_name || lid, r.route_long_name, '#' + (r.route_color || 'F2C14E'), '#' + (r.route_text_color || '000000'), 'autocarro'];
}

console.log('viagens…');
const porLinhaId = {};  // "1740" -> { padroes: {pid:[destino, sentido]}, shapes: {pid: shape_id original} }
const repDoPadrao = {};  // pid -> trip_id representativo (para achar as paragens)
await porLinha('trips.txt', (v, cab) => {
  const t = {}; cab.forEach((c, i) => (t[c] = v[i]));
  const lid = linhaDaRota[t.route_id]; if (!lid) return;
  const pid = limpo(t.pattern_id || t.shape_id);
  const l = (porLinhaId[lid] ||= { padroes: {}, shapes: {} });
  if (!l.padroes[pid]) l.padroes[pid] = [t.trip_headsign || '', +t.direction_id || 0];
  if (!l.shapes[pid]) l.shapes[pid] = t.shape_id;
  if (!repDoPadrao[pid]) repDoPadrao[pid] = t.trip_id;
});
const shapesUsados = new Set(Object.values(porLinhaId).flatMap((l) => Object.values(l.shapes)));
const padraoDaTrip = new Map(Object.entries(repDoPadrao).map(([p, t]) => [t, p]));

console.log('trajetos (arquivo grande)…');
const shapes = {};
await porLinha('shapes.txt', (v, cab) => {
  const i = cab.indexOf('shape_id'); if (!shapesUsados.has(v[i])) return;
  const la = cab.indexOf('shape_pt_lat'), lo = cab.indexOf('shape_pt_lon'), sq = cab.indexOf('shape_pt_sequence');
  (shapes[v[i]] ||= []).push([+v[sq], +v[lo], +v[la]]);
});
for (const k in shapes) shapes[k] = simplificar(shapes[k].sort((a, b) => a[0] - b[0]).map(([, x, y]) => [x, y])).map(([x, y]) => [r5(x), r5(y)]);

console.log('paragens…');
const paradaIdx = new Map();
const paradas = []; // [lon, lat, nome, Set(linhas), stop_id]
for (const p of lerCsv('stops.txt')) {
  if (p.location_type && p.location_type !== '0') continue;
  paradaIdx.set(p.stop_id, paradas.length);
  paradas.push([r5(+p.stop_lon), r5(+p.stop_lat), (p.stop_name || '').trim(), new Set(), p.stop_id]);
}

console.log('horários (arquivo muito grande, demora alguns minutos)…');
const seqDoPadrao = {};
let ti, si, sq;
await porLinha('stop_times.txt', (v, cab) => {
  if (ti === undefined) { ti = cab.indexOf('trip_id'); si = cab.indexOf('stop_id'); sq = cab.indexOf('stop_sequence'); }
  const pid = padraoDaTrip.get(v[ti]); if (!pid) return;
  const idx = paradaIdx.get(v[si]); if (idx === undefined) return;
  (seqDoPadrao[pid] ||= []).push([+v[sq], idx]);
});

console.log('gravando…');
let total = 0, nLinhas = 0;
for (const [lid, l] of Object.entries(porLinhaId)) {
  if (!linhas[lid]) continue;
  const shp = {}, pts = {};
  for (const [pid, sid] of Object.entries(l.shapes)) {
    if (shapes[sid]) shp[pid] = shapes[sid];
    if (seqDoPadrao[pid]) {
      pts[pid] = seqDoPadrao[pid].sort((a, b) => a[0] - b[0]).map(([, i]) => i);
      for (const i of pts[pid]) paradas[i][3].add(lid);
    }
  }
  const arq = JSON.stringify({ padroes: l.padroes, shapes: shp, paradas: pts });
  total += arq.length; nLinhas++;
  fs.writeFileSync(path.join(DATA, 'linhas', lid + '.json'), arq);
}
for (const lid of Object.keys(linhas)) if (!porLinhaId[lid]) delete linhas[lid];
fs.writeFileSync(path.join(DATA, 'linhas.json'), JSON.stringify(linhas));
// Só as paragens por onde passa alguma linha. Os índices dos arquivos por linha apontam para esta lista.
const novoIdx = new Map(); const usadas = [];
paradas.forEach((p, i) => { if (p[3].size) { novoIdx.set(i, usadas.length); usadas.push([p[0], p[1], p[2], [...p[3]], p[4]]); } });
for (const lid of Object.keys(porLinhaId)) {
  const f = path.join(DATA, 'linhas', lid + '.json'); if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const pid in d.paradas) d.paradas[pid] = d.paradas[pid].map((i) => novoIdx.get(i));
  fs.writeFileSync(f, JSON.stringify(d));
}
fs.writeFileSync(path.join(DATA, 'paradas.json'), JSON.stringify(usadas));
const info = lerCsv('feed_info.txt')[0] || {};
fs.writeFileSync(path.join(DATA, 'fonte.json'), JSON.stringify({ gtfs: info.feed_publisher_name, inicio: info.feed_start_date, fim: info.feed_end_date, gerado: new Date().toISOString().slice(0, 10) }));
console.log(`ok: ${nLinhas} linhas, ${usadas.length} paragens, arquivos por linha ${(total / 1e6).toFixed(1)} MB`);
