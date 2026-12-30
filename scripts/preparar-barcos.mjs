// Prepara os barcos (transporte fluvial) para o mapa.
// Fonte: GTFS oficial da Transtejo Soflusa (TTSL). O endereço oficial é https://api.transtejo.pt/files/GTFS.zip;
// quando está fora do ar, a cópia do catálogo Mobility Database serve: https://files.mobilitydatabase.org/mdb-2921/latest.zip
// Uso: descompacte o zip numa pasta e rode   node scripts/preparar-barcos.mjs <pasta-do-gtfs>
// Saída: data/barcos.json (linhas, terminais, percursos, calendário e viagens).
// A ligação Setúbal–Tróia (Atlantic Ferries) não tem GTFS aberto: entra só o percurso, vindo de data/trilhos.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASTA = process.argv[2];
if (!PASTA || !fs.existsSync(path.join(PASTA, 'stop_times.txt'))) { console.error('Indique a pasta do GTFS da Transtejo Soflusa.'); process.exit(1); }

function csv(nome) {
  const txt = fs.readFileSync(path.join(PASTA, nome), 'utf8').replace(/^\uFEFF/, '');
  const linhas = txt.split(/\r?\n/).filter(Boolean);
  const partir = (l) => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; };
  const cab = partir(linhas[0]);
  return linhas.slice(1).map((l) => { const v = partir(l); return Object.fromEntries(cab.map((c, i) => [c, v[i] ?? ''])); });
}
const r5 = (x) => Math.round(+x * 1e5) / 1e5;
const seg = (h) => { const [a, b, c] = h.split(':').map(Number); return a * 3600 + b * 60 + (c || 0); };

// Preço por linha (fare_rules liga a tarifa à linha).
const precos = Object.fromEntries(csv('fare_attributes.txt').map((f) => [f.fare_id, +f.price]));
const precoLinha = {};
if (fs.existsSync(path.join(PASTA, 'fare_rules.txt'))) for (const f of csv('fare_rules.txt')) if (f.route_id) precoLinha[f.route_id] = precos[f.fare_id];

const linhas = {};
for (const r of csv('routes.txt')) linhas[r.route_id] = { sigla: r.route_short_name, nome: r.route_long_name, cor: '#' + (r.route_color || '5fc6ff'), txt: '#' + (r.route_text_color || '000000'), preco: precoLinha[r.route_id] ?? null };

const terminais = {};
for (const s of csv('stops.txt')) terminais[s.stop_id] = [s.stop_name, r5(s.stop_lon), r5(s.stop_lat)];

// Percursos com a distância acumulada (para pôr o barco no sítio certo entre dois terminais).
const shapes = {};
for (const p of csv('shapes.txt')) (shapes[p.shape_id] ||= []).push([+p.shape_pt_sequence, r5(p.shape_pt_lon), r5(p.shape_pt_lat), +p.shape_dist_traveled || 0]);
for (const k of Object.keys(shapes)) shapes[k] = shapes[k].sort((a, b) => a[0] - b[0]).map(([, x, y, d]) => [x, y, d]);

const servicos = {};
for (const c of csv('calendar.txt')) servicos[c.service_id] = { dias: [c.monday, c.tuesday, c.wednesday, c.thursday, c.friday, c.saturday, c.sunday].join(''), ini: c.start_date, fim: c.end_date, mais: [], menos: [] };
for (const c of csv('calendar_dates.txt')) { const s = (servicos[c.service_id] ||= { dias: '0000000', ini: '', fim: '', mais: [], menos: [] }); (c.exception_type === '1' ? s.mais : s.menos).push(c.date); }

const paragens = {};
for (const st of csv('stop_times.txt')) (paragens[st.trip_id] ||= []).push([+st.stop_sequence, st.stop_id, seg(st.arrival_time), seg(st.departure_time), +st.shape_dist_traveled || 0, st.pickup_type === '1' ? 0 : 1]);
const viagens = [];
for (const t of csv('trips.txt')) {
  const p = (paragens[t.trip_id] || []).sort((a, b) => a[0] - b[0]); if (p.length < 2) continue;
  // [linha, serviço, destino, percurso, [[terminal, chegada, partida, distância, embarca]]]
  viagens.push([t.route_id, t.service_id, t.trip_headsign, t.shape_id, p.map(([, s, a, d, dist, emb]) => [s, a, d, dist, emb])]);
}

// Setúbal–Tróia: só o desenho, a partir do OpenStreetMap.
const extra = [];
try {
  const tr = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/trilhos.json'), 'utf8'));
  for (const f of tr.features) if (f.properties.modo === 'barco' && /Tróia/.test(f.properties.nome + (f.properties.linhas || ''))) extra.push(f);
} catch { /* sem trilhos.json */ }

let ini = '99999999', fim = '0';
for (const s of Object.values(servicos)) { if (s.ini && s.ini < ini) ini = s.ini; if (s.fim > fim) fim = s.fim; }
const saida = { fonte: { operador: 'Transtejo Soflusa', gerado: new Date().toISOString().slice(0, 10), fim }, linhas, terminais, shapes, servicos, viagens, extra };
fs.writeFileSync(path.join(RAIZ, 'data/barcos.json'), JSON.stringify(saida));
console.log(`${Object.keys(linhas).length} ligações, ${Object.keys(terminais).length} terminais, ${viagens.length} viagens, ${extra.length} extra · ${(fs.statSync(path.join(RAIZ, 'data/barcos.json')).size / 1024).toFixed(0)} KB`);
