// Baixa do OpenStreetMap os trilhos e estações de metro, comboio, metro de superfície, barco e elétrico da Área Metropolitana de Lisboa.
// Uso: node scripts/preparar-trilhos.mjs   →  data/trilhos.json (GeoJSON)
// Dados © colaboradores do OpenStreetMap (ODbL).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Uma relação (um sentido) por linha. IDs de relação do OpenStreetMap.
const LINHAS = [
  { id: 370761, modo: 'metro', nome: 'Linha Amarela', cor: '#F4BC18' },
  { id: 371021, modo: 'metro', nome: 'Linha Azul', cor: '#4E84C4' },
  { id: 371080, modo: 'metro', nome: 'Linha Verde', cor: '#00AAA6' },
  { id: 371084, modo: 'metro', nome: 'Linha Vermelha', cor: '#DF096F' },
  { id: 6680813, modo: 'mts', nome: 'MTS Linha 1', cor: '#01A3E1' },
  { id: 7817932, modo: 'mts', nome: 'MTS Linha 2', cor: '#FFCC01' },
  { id: 7817935, modo: 'mts', nome: 'MTS Linha 3', cor: '#BCD019' },
  { id: 1903811, modo: 'comboio', nome: 'Linha de Sintra', cor: '#A41E45' },
  { id: 8163120, modo: 'comboio', nome: 'Linha de Sintra (Meleças)', cor: '#1E8642' },
  { id: 8163662, modo: 'comboio', nome: 'Linha de Sintra (Oriente)', cor: '#5871B5' },
  { id: 18331388, modo: 'comboio', nome: 'Sintra - Alverca', cor: '#EB753A' },
  { id: 8158318, modo: 'comboio', nome: 'Linha de Cascais', cor: '#FDC500' },
  { id: 18317501, modo: 'comboio', nome: 'Linha da Azambuja', cor: '#A162A5' },
  { id: 18298965, modo: 'comboio', nome: 'Alcântara - Azambuja', cor: '#9A9A9A' },
  { id: 18157386, modo: 'comboio', nome: 'Linha do Sado', cor: '#2DAAE1' },
  { id: 10483783, modo: 'comboio', nome: 'Barreiro - Praias do Sado', cor: '#2DAAE1' },
  { id: 14612299, modo: 'comboio', nome: 'Fertagus', cor: '#DD4250' },
  { id: 18019610, modo: 'barco', nome: 'Cais do Sodré - Cacilhas', cor: '#FBBA00' },
  { id: 18020952, modo: 'barco', nome: 'Cais do Sodré - Seixal', cor: '#009A9D' },
  { id: 18020981, modo: 'barco', nome: 'Cais do Sodré - Montijo', cor: '#E71E6C' },
  { id: 18021083, modo: 'barco', nome: 'Terreiro do Paço - Barreiro', cor: '#5284C4' },
  { id: 18021163, modo: 'barco', nome: 'Belém - Trafaria', cor: '#EB8B41' },
  { id: 22716917, modo: 'barco', nome: 'Algés - Porto Brandão', cor: '#D000D9' },
  { id: 19254003, modo: 'barco', nome: 'Setúbal - Tróia', cor: '#00BC3C' },
  { id: 275382, modo: 'eletrico', nome: 'Elétrico 25E', cor: '#FF9A3C' },
  { id: 372750, modo: 'eletrico', nome: 'Elétrico 18E', cor: '#FF4D94' },
  { id: 1411178, modo: 'eletrico', nome: 'Elétrico 12E', cor: '#FF9A3C' },
  { id: 6549265, modo: 'eletrico', nome: 'Elétrico 15E', cor: '#FF4D94' },
  { id: 6552489, modo: 'eletrico', nome: 'Elétrico 28E', cor: '#FFB000' },
  { id: 8681895, modo: 'eletrico', nome: 'Elétrico 24E', cor: '#FF9A3C' },
];

const q = `[out:json][timeout:180];relation(id:${LINHAS.map((l) => l.id).join(',')});out geom;`;
const r = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', headers: { 'User-Agent': 'mova-se/0.1 (mapa de transporte)', 'Content-Type': 'application/x-www-form-urlencoded' },
  body: 'data=' + encodeURIComponent(q),
});
if (!r.ok) throw new Error('Overpass ' + r.status);
const d = await r.json();

const r5 = (x) => Math.round(x * 1e5) / 1e5;
const feats = [];
const estacoes = new Map();
for (const rel of d.elements) {
  const l = LINHAS.find((x) => x.id === rel.id); if (!l) continue;
  const linhas = [];
  for (const m of rel.members) {
    if (m.type === 'way' && m.geometry && !/platform/.test(m.role)) linhas.push(m.geometry.map((g) => [r5(g.lon), r5(g.lat)]));
    if (m.type === 'node' && /stop|station/.test(m.role) && m.lat) {
      // O nome da estação vem da própria relação de paradas; usamos a posição do nó.
      const k = l.modo + ':' + Math.round(m.lat * 500) + ':' + Math.round(m.lon * 500);
      if (!estacoes.has(k)) estacoes.set(k, { modo: l.modo, lon: r5(m.lon), lat: r5(m.lat), linhas: new Set(), ref: m.ref });
      estacoes.get(k).linhas.add(l.nome);
    }
  }
  feats.push({ type: 'Feature', properties: { modo: l.modo, nome: l.nome, cor: l.cor }, geometry: { type: 'MultiLineString', coordinates: linhas } });
}

// Nomes das estações: busca os nós de parada com nome.
const ids = [];
for (const rel of d.elements) for (const m of rel.members) if (m.type === 'node' && /stop|station/.test(m.role)) ids.push(m.ref);
const r2 = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', headers: { 'User-Agent': 'mova-se/0.1 (mapa de transporte)', 'Content-Type': 'application/x-www-form-urlencoded' },
  body: 'data=' + encodeURIComponent(`[out:json][timeout:120];node(id:${[...new Set(ids)].join(',')});out;`),
});
const nos = new Map((await r2.json()).elements.map((n) => [n.id, n.tags || {}]));
for (const e of estacoes.values()) {
  const t = nos.get(e.ref) || {};
  const nome = (t.name || '').replace(/^(Estação|Estacao|Station|Terminal Fluvial( de| do)?)\s+/i, '').trim();
  if (!nome) continue;
  feats.push({ type: 'Feature', properties: { tipo: 'estacao', modo: e.modo, nome, linhas: [...e.linhas].join(' · ') }, geometry: { type: 'Point', coordinates: [e.lon, e.lat] } });
}

fs.writeFileSync(path.join(RAIZ, 'data', 'trilhos.json'), JSON.stringify({ type: 'FeatureCollection', features: feats }));
const n = feats.filter((f) => f.properties.tipo === 'estacao');
console.log(`ok: ${feats.length - n.length} linhas, ${n.length} estações (${['metro', 'mts', 'comboio', 'barco', 'eletrico'].map((m) => m + ' ' + n.filter((f) => f.properties.modo === m).length).join(', ')})`);
