// Mova-se · autocarros da Área Metropolitana de Lisboa em tempo real.
// Dados ao vivo: API aberta da Carris Metropolitana (CC BY 4.0), lida direto pelo navegador.
const API = 'https://api.carrismetropolitana.pt/v2';
const ATUALIZAR_MS = 20000;      // de quanto em quanto tempo busca as posições
const IDADE_MAX_S = 600;         // ignora veículo sem sinal há mais de 10 min
const ANIMAR_MS = 1800;          // tempo do deslize entre a posição antiga e a nova
const JANELA_S = 2 * 3600;       // mostra as passagens das próximas 2 horas
const $ = (s) => document.querySelector(s);
const fmt = new Intl.NumberFormat('pt-PT');

const E = {
  linhas: {},                    // "1740" -> [numero, nome, cor, corTexto, tipo]
  veiculos: new Map(),           // id -> {...}
  modos: { autocarro: true, trilhos: true },
  linhaSel: null,                // linha selecionada
  seguindo: null,                // id do veículo que a câmara segue
  selecionado: null,             // id do veículo aberto no painel
  paradaAberta: null,            // índice da paragem aberta no painel
  ultimaOk: 0,
  detalhes: new Map(),           // cache de data/linhas/<id>.json
  paradas: null,                 // [lon, lat, nome, [linhas], stop_id]
  paradaPorId: new Map(),
};
window.__movase = E;
// Demonstração de anúncios locais: só com ?demo no endereço. As lojas são fictícias.
const DEMO = new URLSearchParams(location.search).has('demo');
if (new URLSearchParams(location.search).has('teste')) setTimeout(() => (window.__mapaRef = map));

// ---------- utilidades ----------
const limpo = (id) => String(id ?? '').replace(/^(\[[^\]]*\])+/, '');      // "[LA77N]1740" -> "1740"
const operador = (id) => (/^\[([^\]]*)\]/.exec(String(id ?? '')) || [])[1] || '';
function infoLinha(lid) {
  const l = E.linhas[lid];
  if (l) return { num: l[0], nome: l[1], cor: l[2], txt: l[3], tipo: l[4] };
  return { num: lid || '?', nome: 'Carris Metropolitana', cor: '#FFDD00', txt: '#000000', tipo: 'autocarro' };
}
function haQuanto(s) {
  if (s < 60) return `há ${Math.max(0, Math.round(s))} s`;
  return `há ${Math.round(s / 60)} min`;
}
function textoMin(seg) {
  const m = Math.round(seg / 60);
  if (m < 1) return 'a chegar';
  if (m <= 59) return `${m} min`;
  return new Date(Date.now() + seg * 1000).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' });
}
function chip(i) { return `<span class="chip" style="background:${i.cor};color:${i.txt}">${esc(i.num)}</span>`; }
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
const ordemNum = (a, b) => String(a).localeCompare(String(b), 'pt', { numeric: true });

// ---------- mapa ----------
const map = new maplibregl.Map({
  container: 'mapa',
  style: 'https://tiles.openfreemap.org/styles/dark',
  center: [-9.12, 38.70], zoom: 10, minZoom: 8, maxZoom: 18,
  maxBounds: [[-9.9, 38.15], [-8.2, 39.3]],
  attributionControl: { compact: true, customAttribution: 'Autocarros: <a href="https://carrismetropolitana.pt" target="_blank">Carris Metropolitana</a> (CC BY 4.0)' },
  hash: 'c',
});
map.touchZoomRotate.disableRotation();

function imagemSeta() {
  // Seta usada como ícone SDF (pode ser colorida pelo mapa). A ponta fica fora do círculo do veículo.
  const t = 48, c = document.createElement('canvas'); c.width = c.height = t;
  const g = c.getContext('2d'); g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(t / 2, 2); g.lineTo(t / 2 + 8, 14); g.lineTo(t / 2 - 8, 14); g.closePath(); g.fill();
  return g.getImageData(0, 0, t, t);
}

const CAMADAS_TRILHOS = ['trilhos-contorno', 'trilhos-linhas', 'trilhos-barcos', 'trilhos-estacoes', 'trilhos-nomes'];

map.on('load', async () => {
  map.addImage('seta', imagemSeta(), { sdf: true, pixelRatio: 2 });

  // Metro, comboio, Metro Sul do Tejo, barco e elétrico (OpenStreetMap)
  const ehLinha = ['all', ['!=', ['get', 'tipo'], 'estacao'], ['!=', ['get', 'modo'], 'barco']];
  map.addSource('trilhos', { type: 'geojson', data: 'data/trilhos.json' });
  map.addLayer({ id: 'trilhos-barcos', type: 'line', source: 'trilhos', filter: ['all', ['!=', ['get', 'tipo'], 'estacao'], ['==', ['get', 'modo'], 'barco']],
    paint: { 'line-color': ['get', 'cor'], 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.2, 15, 3], 'line-opacity': 0.75, 'line-dasharray': [2, 2] } });
  map.addLayer({ id: 'trilhos-contorno', type: 'line', source: 'trilhos', filter: ehLinha,
    paint: { 'line-color': '#0b1220', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 3, 15, 9] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  map.addLayer({ id: 'trilhos-linhas', type: 'line', source: 'trilhos', filter: ehLinha,
    paint: { 'line-color': ['get', 'cor'], 'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['match', ['get', 'modo'], 'metro', 2.2, 'eletrico', 1, 1.6], 15, ['match', ['get', 'modo'], 'metro', 6, 'eletrico', 3, 4.5]], 'line-opacity': 0.9 },
    layout: { 'line-cap': 'round', 'line-join': 'round' } });

  // Percurso da linha selecionada
  map.addSource('rota', { type: 'geojson', data: vazio() });
  map.addLayer({ id: 'rota-brilho', type: 'line', source: 'rota', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': ['get', 'cor'], 'line-width': 12, 'line-opacity': 0.22, 'line-blur': 4 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  map.addLayer({ id: 'rota-linha', type: 'line', source: 'rota', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': ['get', 'cor'], 'line-width': 4 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  map.addLayer({ id: 'rota-pontos', type: 'circle', source: 'rota', filter: ['==', ['geometry-type'], 'Point'], minzoom: 12,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 16, 5], 'circle-color': '#0b1220', 'circle-stroke-color': ['get', 'cor'], 'circle-stroke-width': 2 } });

  // Paragens (perto de mim / zoom alto)
  map.addSource('paradas', { type: 'geojson', data: vazio() });
  map.addLayer({ id: 'paradas', type: 'circle', source: 'paradas', minzoom: 14.5,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14.5, 2.5, 18, 6], 'circle-color': '#cfd8e6', 'circle-opacity': 0.75, 'circle-stroke-color': '#0b1220', 'circle-stroke-width': 1 } });

  map.addLayer({ id: 'trilhos-estacoes', type: 'circle', source: 'trilhos', filter: ['==', ['get', 'tipo'], 'estacao'], minzoom: 11.5,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11.5, ['match', ['get', 'modo'], 'eletrico', 1.5, 2.5], 16, ['match', ['get', 'modo'], 'eletrico', 4, 6.5]], 'circle-color': '#0b1220',
      'circle-stroke-color': ['match', ['get', 'modo'], 'metro', '#ffffff', 'mts', '#9fd3ff', 'barco', '#5fc6ff', 'eletrico', '#ffb000', '#d7dee9'],
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11.5, 1.5, 16, 3] } });
  map.addLayer({ id: 'trilhos-nomes', type: 'symbol', source: 'trilhos', filter: ['all', ['==', ['get', 'tipo'], 'estacao'], ['!=', ['get', 'modo'], 'eletrico']], minzoom: 13,
    layout: { 'text-field': ['get', 'nome'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true },
    paint: { 'text-color': '#dfe7f2', 'text-halo-color': '#0b1220', 'text-halo-width': 1.6 } });

  // Autocarros
  if (DEMO) {
    map.addSource('lojas', { type: 'geojson', data: vazio() });
    map.addLayer({ id: 'lojas', type: 'circle', source: 'lojas', minzoom: 11,
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 6, 16, 13], 'circle-color': '#b18cff', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'lojas-nomes', type: 'symbol', source: 'lojas', minzoom: 14,
      layout: { 'text-field': ['concat', ['get', 'nome'], '\nPatrocinado · exemplo'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.4], 'text-anchor': 'top' },
      paint: { 'text-color': '#e4d8ff', 'text-halo-color': '#0b1220', 'text-halo-width': 1.6 } });
  }
  map.addSource('veiculos', { type: 'geojson', data: vazio() });
  map.addLayer({ id: 'veiculos-seta', type: 'symbol', source: 'veiculos', minzoom: 12.5, filter: ['==', ['get', 'mov'], 1],
    layout: { 'icon-image': 'seta', 'icon-rotate': ['get', 'rumo'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 12.5, 0.75, 17, 1.25] },
    paint: { 'icon-color': ['get', 'cor'] } });
  map.addLayer({ id: 'veiculos', type: 'circle', source: 'veiculos',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, ['case', ['==', ['get', 'sel'], 1], 7, 2.5], 13, ['case', ['==', ['get', 'sel'], 1], 10, 5.5], 17, 10],
      'circle-color': ['get', 'cor'],
      'circle-stroke-color': '#0b1220',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, 0.5, 14, 1.2],
      'circle-opacity': ['case', ['==', ['get', 'velho'], 1], 0.45, 1],
      'circle-stroke-opacity': ['case', ['==', ['get', 'velho'], 1], 0.45, 1],
    } });
  map.addLayer({ id: 'veiculos-num', type: 'symbol', source: 'veiculos', minzoom: 14.5,
    layout: { 'text-field': ['get', 'num'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14.5, 8, 17, 11], 'text-allow-overlap': true },
    paint: { 'text-color': ['get', 'txt'] } });
  map.addLayer({ id: 'veiculo-sel', type: 'circle', source: 'veiculos', filter: ['==', ['get', 'id'], ''],
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 9, 17, 22], 'circle-color': 'transparent', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });

  for (const camada of ['veiculos', 'trilhos-estacoes', 'paradas', 'rota-pontos', ...(DEMO ? ['lojas'] : [])]) {
    map.on('mouseenter', camada, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', camada, () => (map.getCanvas().style.cursor = ''));
  }
  map.on('click', clicarMapa);
  map.on('dragstart', () => { if (E.seguindo) pararDeSeguir(); });
  map.on('moveend', () => { if (map.getZoom() >= 14.5) carregarParadas(); });

  try {
    const [linhas, fonte] = await Promise.all([fetch('data/linhas.json').then((r) => r.json()), fetch('data/fonte.json').then((r) => r.json()).catch(() => ({}))]);
    E.linhas = linhas;
    if (fonte.inicio) $('#versaoGtfs').textContent = `válido de ${fonte.inicio.slice(6)}/${fonte.inicio.slice(4, 6)}/${fonte.inicio.slice(0, 4)} a ${fonte.fim.slice(6)}/${fonte.fim.slice(4, 6)}/${fonte.fim.slice(0, 4)}`;
  } catch { /* segue sem os nomes das linhas */ }
  if (map.getZoom() >= 14.5) carregarParadas();
  await atualizar();
  setInterval(atualizar, ATUALIZAR_MS);
  setInterval(tique, 1000);
  abrirDoEndereco();
  if (DEMO) iniciarDemo();
  // No telemóvel, os créditos do mapa ficam recolhidos no botão (i).
  if (window.innerWidth < 700) document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
});

function vazio() { return { type: 'FeatureCollection', features: [] }; }

// ---------- dados ao vivo ----------
async function atualizar() {
  if (document.hidden && E.ultimaOk) return;
  let lista;
  try {
    const r = await fetch(`${API}/vehicles`, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    lista = await r.json();
  } catch {
    mostrarAviso('Sem ligação aos dados da Carris Metropolitana. A tentar de novo…'); $('.pulso').classList.add('parado'); return;
  }
  const agora = Date.now() / 1000;
  const vistos = new Set();
  for (const v of lista) {
    if (typeof v.lat !== 'number' || typeof v.lon !== 'number') continue;
    const ts = v.timestamp > 1e12 ? v.timestamp / 1000 : v.timestamp;
    if (!ts || agora - ts > IDADE_MAX_S) continue;
    const id = v.id; vistos.add(id);
    const linha = limpo(v.line_id);
    const atual = E.veiculos.get(id);
    const de = atual ? posAtual(atual) : [v.lon, v.lat];
    E.veiculos.set(id, { id, linha, padrao: limpo(v.pattern_id), paragem: v.stop_id, estado: v.current_status, lon: v.lon, lat: v.lat, de, t0: performance.now(),
      rumo: v.bearing ?? 0, vel: v.speed || 0, ts, info: infoLinha(linha) });
  }
  esconderAviso(); $('.pulso').classList.remove('parado');
  for (const id of E.veiculos.keys()) if (!vistos.has(id)) E.veiculos.delete(id);
  E.ultimaOk = Date.now();
  animar();
  atualizarContagem();
  if (E.selecionado) atualizarPainelVeiculo();
  if (E.paradaAberta !== null) preencherChegadas(E.paradaAberta);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - E.ultimaOk > ATUALIZAR_MS) atualizar(); });

function posAtual(v) {
  const k = Math.min(1, (performance.now() - v.t0) / ANIMAR_MS);
  const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  return [v.de[0] + (v.lon - v.de[0]) * e, v.de[1] + (v.lat - v.de[1]) * e];
}

let animando = false, ultimoQuadro = 0;
function animar() {
  if (animando) return; animando = true; const inicio = performance.now();
  const passo = (t) => {
    if (t - ultimoQuadro > 60 || t - inicio > ANIMAR_MS) { ultimoQuadro = t; desenhar(); }
    if (t - inicio <= ANIMAR_MS + 50) requestAnimationFrame(passo); else { animando = false; desenhar(); }
  };
  requestAnimationFrame(passo);
}

function visivel(v) {
  if (!E.modos.autocarro) return false;
  if (E.linhaSel && v.linha !== E.linhaSel) return false;
  return true;
}

function desenhar() {
  const agora = Date.now() / 1000, feats = [];
  for (const v of E.veiculos.values()) {
    if (!visivel(v)) continue;
    feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: posAtual(v) },
      properties: { id: v.id, cor: v.info.cor, txt: v.info.txt, num: v.info.num, rumo: v.rumo, mov: v.vel > 3 ? 1 : 0, sel: E.linhaSel ? 1 : 0, velho: agora - v.ts > 180 ? 1 : 0 } });
  }
  map.getSource('veiculos')?.setData({ type: 'FeatureCollection', features: feats });
  if (E.seguindo) { const v = E.veiculos.get(E.seguindo); if (v) map.jumpTo({ center: posAtual(v) }); }
}

function atualizarContagem() {
  const n = E.veiculos.size;
  let txt = `${fmt.format(n)} ${n === 1 ? 'autocarro' : 'autocarros'} ao vivo`;
  if (E.linhaSel) {
    const k = [...E.veiculos.values()].filter((v) => v.linha === E.linhaSel).length;
    txt = `Linha ${infoLinha(E.linhaSel).num}: ${k} ${k === 1 ? 'autocarro' : 'autocarros'} agora`;
  }
  $('#contagem').textContent = txt;
}

function tique() {
  if (E.selecionado) atualizarIdade();
  if (E.ultimaOk && Date.now() - E.ultimaOk > ATUALIZAR_MS * 3) { mostrarAviso('Os dados não chegam há mais de 1 minuto. A tentar de novo…'); $('.pulso').classList.add('parado'); }
}

// ---------- cliques ----------
function clicarMapa(ev) {
  const camadas = ['lojas', 'veiculos', 'veiculos-seta', 'trilhos-estacoes', 'rota-pontos', 'paradas'].filter((c) => map.getLayer(c));
  const pad = 10, b = [[ev.point.x - pad, ev.point.y - pad], [ev.point.x + pad, ev.point.y + pad]];
  const f = map.queryRenderedFeatures(b, { layers: camadas })[0];
  if (!f) { if (!E.linhaSel) fecharPainel(); return; }
  if (f.layer.id === 'lojas') return abrirLoja(f.properties.id, 'mapa');
  if (f.layer.id.startsWith('veiculos')) return abrirVeiculo(f.properties.id);
  if (f.layer.id === 'trilhos-estacoes') return abrirEstacao(f.properties);
  if (f.layer.id === 'rota-pontos' || f.layer.id === 'paradas') return abrirParada(f.properties);
}

// ---------- painel ----------
function abrirPainel(html) {
  E.paradaAberta = null;
  $('#conteudoPainel').innerHTML = html; $('#painel').hidden = false; document.body.classList.add('com-painel');
}
function fecharPainel() {
  $('#painel').hidden = true; document.body.classList.remove('com-painel');
  E.selecionado = null; E.paradaAberta = null; pararDeSeguir(); marcarSelecionado('');
}
$('#fecharPainel').addEventListener('click', () => { if (E.linhaSel) limparLinha(); fecharPainel(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#painel').hidden) { if (E.linhaSel) limparLinha(); fecharPainel(); } });

function marcarSelecionado(id) { if (map.getLayer('veiculo-sel')) map.setFilter('veiculo-sel', ['==', ['get', 'id'], id || '']); }

async function abrirVeiculo(id) {
  const v = E.veiculos.get(id); if (!v) return;
  E.selecionado = id; marcarSelecionado(id);
  const i = v.info;
  abrirPainel(`
    <div class="etiqueta">Autocarro · Carris Metropolitana</div>
    <div class="cabeca">${chip(i)}<h2 id="pDestino">${esc(i.nome)}</h2></div>
    <p class="sub" id="pSentido"></p>
    <div class="dados">
      <div class="dado"><b id="pVel">–</b><span>velocidade</span></div>
      <div class="dado"><b id="pIdade">–</b><span>último sinal do GPS</span></div>
    </div>
    <p class="sub" id="pProxima"></p>
    <div id="lojaDestino"></div>
    <div class="acoes" style="margin-top:12px">
      <button class="botao" id="bSeguir">Seguir no mapa</button>
      ${E.linhaSel === v.linha ? '' : '<button class="botao sec" id="bLinha">Ver a linha toda</button>'}
    </div>
    <p class="nota">Veículo ${esc(limpo(id))}. A posição é a última enviada pelo GPS e é atualizada a cada ~20 segundos.</p>`);
  $('#bSeguir').addEventListener('click', () => (E.seguindo === id ? pararDeSeguir() : seguir(id)));
  $('#bLinha')?.addEventListener('click', () => selecionarLinha(v.linha, { manterVeiculo: id }));
  atualizarPainelVeiculo();
  if (E.seguindo && E.seguindo !== id) pararDeSeguir();
  const d = await detalhesLinha(v.linha);
  const padrao = d?.padroes?.[v.padrao];
  if (padrao?.[0] && E.selecionado === id) $('#pSentido').textContent = 'Destino: ' + padrao[0];
  if (DEMO && E.selecionado === id) { await carregarParadas(); const ult = d?.paradas?.[v.padrao]?.at(-1); if (ult !== undefined && E.paradas?.[ult]) mostrarLojas('#lojaDestino', [ult], 'destino'); }
  await carregarParadas();
  if (E.selecionado === id) atualizarPainelVeiculo();
}
function atualizarPainelVeiculo() {
  const v = E.veiculos.get(E.selecionado);
  if (!v) { const s = $('#pIdade'); if (s) s.textContent = 'sem sinal'; return; }
  const vel = $('#pVel'); if (vel) vel.textContent = v.vel < 3 ? 'parado' : `${Math.round(v.vel)} km/h`;
  const prox = $('#pProxima'), idx = E.paradaPorId.get(v.paragem);
  if (prox) prox.innerHTML = idx === undefined ? '' : `${v.estado === 'STOPPED_AT' ? 'Parado em' : 'Próxima paragem:'} <b>${esc(E.paradas[idx][2])}</b>`;
  atualizarIdade();
}
function atualizarIdade() {
  const v = E.veiculos.get(E.selecionado), s = $('#pIdade'); if (!v || !s) return;
  const idade = Date.now() / 1000 - v.ts; s.textContent = haQuanto(idade); s.classList.toggle('idade-velha', idade > 180);
}
function seguir(id) {
  E.seguindo = id; const b = $('#bSeguir'); if (b) { b.textContent = 'Deixar de seguir'; b.classList.add('on'); }
  const v = E.veiculos.get(id); if (v) map.easeTo({ center: posAtual(v), zoom: Math.max(map.getZoom(), 15.5), duration: 900 });
}
function pararDeSeguir() { E.seguindo = null; const b = $('#bSeguir'); if (b) { b.textContent = 'Seguir no mapa'; b.classList.remove('on'); } }

function abrirEstacao(p) {
  const modo = { metro: 'Estação de metro', mts: 'Paragem do Metro Sul do Tejo', comboio: 'Estação de comboio', barco: 'Terminal fluvial', eletrico: 'Paragem de elétrico' }[p.modo] || 'Estação';
  abrirPainel(`
    <div class="etiqueta">${modo}</div>
    <h2>${esc(p.nome)}</h2>
    <p class="sub">${esc(p.linhas)}</p>
    <p class="nota">Os operadores de metro, comboio, barco e elétrico ainda não publicam a posição dos veículos em dados abertos. Por isso o mapa mostra as linhas e as estações, mas não os veículos ao vivo.</p>`);
}

function acharParada(lon, lat) {
  return E.paradas ? E.paradas.findIndex((x) => Math.abs(x[0] - lon) < 1e-5 && Math.abs(x[1] - lat) < 1e-5) : -1;
}

async function abrirParada(p) {
  await carregarParadas();
  const idx = acharParada(+p.lon, +p.lat); if (idx < 0) return;
  const [, , nome, lids, sid] = E.paradas[idx];
  abrirPainel(`
    <div class="etiqueta">Paragem ${esc(sid)}</div>
    <h2>${esc(nome)}</h2>
    <p class="sub">${lids.length} ${lids.length === 1 ? 'linha passa' : 'linhas passam'} aqui</p>
    <ul class="lista chegadas" id="chegadas"><li class="nota">A procurar as próximas passagens…</li></ul>
    <div id="lojaParagem"></div>
    <p class="nota"><span class="vivo"></span>previsão ao vivo, pelo GPS do autocarro. Sem o ponto verde: hora prevista no horário.</p>`);
  E.paradaAberta = idx;
  if (DEMO) mostrarLojas('#lojaParagem', [idx], 'paragem');
  await preencherChegadas(idx);
}

// Próximas passagens numa paragem, pela API da Carris Metropolitana.
async function passagens(sid) {
  const r = await fetch(`${API}/arrivals/by_stop/${encodeURIComponent(sid)}`, { cache: 'no-store' });
  if (r.status === 404) return new Map();                   // paragem sem passagens registadas
  if (!r.ok) throw new Error(r.status);
  const agora = Date.now() / 1000, porLinha = new Map();
  for (const a of await r.json()) {
    if (a.observed_arrival_unix) continue;                     // já passou
    const t = a.estimated_arrival_unix || a.scheduled_arrival_unix; if (!t) continue;
    if (t < agora - 60 || t - agora > JANELA_S) continue;
    const lid = limpo(a.line_id);
    const veic = a.vehicle_id ? `[${operador(a.line_id)}]${a.vehicle_id}` : null;
    (porLinha.get(lid) || porLinha.set(lid, []).get(lid)).push({ t, seg: t - agora, vivo: !!a.estimated_arrival_unix, destino: a.headsign, veic });
  }
  for (const l of porLinha.values()) l.sort((a, b) => a.t - b.t);
  return porLinha;
}

async function preencherChegadas(idx) {
  const [, , , lids, sid] = E.paradas[idx];
  let porLinha;
  try { porLinha = await passagens(sid); } catch { porLinha = null; }
  const ul = $('#chegadas'); if (!ul || E.paradaAberta !== idx) return;
  if (!porLinha) { ul.innerHTML = '<li class="nota">Não foi possível obter as previsões agora. A tentar de novo…</li>'; return; }
  const comPassagem = [...porLinha.keys()].sort((a, b) => porLinha.get(a)[0].t - porLinha.get(b)[0].t || ordemNum(a, b));
  const semPassagem = lids.filter((l) => !porLinha.has(l)).sort(ordemNum);
  ul.innerHTML = comPassagem.map((lid) => {
    const i = infoLinha(lid);
    const [prox, dep] = porLinha.get(lid);
    const quando = `<span class="eta"><b class="${prox.vivo ? '' : 'horario'}">${prox.vivo ? '<span class="vivo"></span>' : ''}${textoMin(prox.seg)}</b>${dep ? `<small class="${dep.vivo ? '' : 'horario'}">depois ${textoMin(dep.seg)}</small>` : ''}</span>`;
    const veic = prox.veic && E.veiculos.has(prox.veic) ? prox.veic : '';
    return `<li><button data-linha="${esc(lid)}" ${veic ? `data-veiculo="${esc(veic)}"` : ''}>${chip(i)}<span class="eta-nome">${esc(prox.destino || i.nome)}</span>${quando}</button></li>`;
  }).join('')
    + (semPassagem.length ? `<li class="sem-passagem"><span class="nota">${comPassagem.length ? 'Sem passagens nas próximas 2 h:' : 'Nenhuma passagem nas próximas 2 horas. Linhas desta paragem:'}</span><span class="lista-chips">${semPassagem.map((l) => `<button data-linha="${esc(l)}">${chip(infoLinha(l))}</button>`).join('')}</span></li>` : '')
    || '<li class="nota">Nenhuma linha registada nesta paragem.</li>';
  ul.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.veiculo;
    if (id && E.veiculos.has(id)) { const v = E.veiculos.get(id); map.easeTo({ center: posAtual(v), zoom: Math.max(map.getZoom(), 15) }); abrirVeiculo(id); }
    else selecionarLinha(b.dataset.linha);
  }));
}

// ---------- linha selecionada ----------
async function detalhesLinha(lid) {
  if (!E.linhas[lid]) return null;
  if (!E.detalhes.has(lid)) E.detalhes.set(lid, fetch(`data/linhas/${encodeURIComponent(lid)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return E.detalhes.get(lid);
}

async function selecionarLinha(lid, { manterVeiculo, semZoom } = {}) {
  E.linhaSel = lid; pararDeSeguir();
  const i = infoLinha(lid);
  $('#busca').value = `${i.num} · ${i.nome}`; $('#limparBusca').hidden = false; fecharSugestoes();
  history.replaceState(null, '', `#linha=${encodeURIComponent(i.num)}&${location.hash.replace(/^#/, '').split('&').filter((p) => p.startsWith('c=')).join('&')}`);
  desenhar(); atualizarContagem();
  const d = await detalhesLinha(lid);
  await carregarParadas();
  const feats = [];
  const caixa = new maplibregl.LngLatBounds();
  if (d) {
    for (const coords of Object.values(d.shapes)) { feats.push({ type: 'Feature', properties: { cor: i.cor }, geometry: { type: 'LineString', coordinates: coords } }); coords.forEach((c) => caixa.extend(c)); }
    const vistos = new Set();
    for (const lista of Object.values(d.paradas)) for (const idx of lista) {
      if (vistos.has(idx) || !E.paradas?.[idx]) continue; vistos.add(idx);
      const [x, y, nome] = E.paradas[idx];
      feats.push({ type: 'Feature', properties: { cor: i.cor, nome, lon: x, lat: y }, geometry: { type: 'Point', coordinates: [x, y] } });
    }
  }
  map.getSource('rota').setData({ type: 'FeatureCollection', features: feats });
  const naLinha = [...E.veiculos.values()].filter((v) => v.linha === lid);
  naLinha.forEach((v) => caixa.extend([v.lon, v.lat]));
  const tel = window.innerWidth < 700;
  if (!semZoom && !caixa.isEmpty()) map.fitBounds(caixa, { padding: { top: tel ? 200 : 80, bottom: tel ? 280 : 60, left: tel ? 30 : 440, right: tel ? 30 : 400 }, maxZoom: 14.5, duration: 900 });
  if (manterVeiculo) return abrirVeiculo(manterVeiculo);
  const destinos = d ? [...new Set(Object.values(d.padroes).map((p) => p[0]).filter(Boolean))] : [];
  const nParagens = d ? new Set(Object.values(d.paradas).flat()).size : 0;
  abrirPainel(`
    <div class="etiqueta">Linha da Carris Metropolitana</div>
    <div class="cabeca">${chip(i)}<h2>${esc(i.nome)}</h2></div>
    <div class="dados">
      <div class="dado"><b>${naLinha.length}</b><span>${naLinha.length === 1 ? 'autocarro no mapa agora' : 'autocarros no mapa agora'}</span></div>
      <div class="dado"><b>${nParagens || '–'}</b><span>paragens no percurso</span></div>
    </div>
    ${destinos.length ? `<p class="sub">Destinos: ${destinos.slice(0, 4).map(esc).join(' · ')}</p>` : ''}
    ${naLinha.length ? '' : '<p class="nota">Nenhum autocarro desta linha está a enviar sinal agora. Pode ser fora do horário de serviço.</p>'}
    <div id="lojasLinha"></div>
    <div class="acoes" style="margin-top:12px"><button class="botao sec" id="bLimpar">Ver todas as linhas</button></div>`);
  if (DEMO && d) { const ult = new Set(Object.values(d.paradas).map((l) => l.at(-1))); mostrarLojas('#lojasLinha', [...new Set(Object.values(d.paradas).flat())], 'linha', ult); }
  $('#bLimpar').addEventListener('click', () => { limparLinha(); fecharPainel(); });
}
function limparLinha() {
  E.linhaSel = null; $('#busca').value = ''; $('#limparBusca').hidden = true;
  map.getSource('rota')?.setData(vazio());
  history.replaceState(null, '', '#' + location.hash.replace(/^#/, '').split('&').filter((p) => p.startsWith('c=')).join('&'));
  desenhar(); atualizarContagem();
}

function abrirDoEndereco() {
  const m = /linha=([^&]+)/.exec(location.hash); if (!m) return;
  const num = decodeURIComponent(m[1]).toUpperCase();
  const lid = Object.keys(E.linhas).find((r) => String(E.linhas[r][0]).toUpperCase() === num);
  if (lid) selecionarLinha(lid);
}

// ---------- pesquisa ----------
const inp = $('#busca'), sug = $('#sugestoes');
let opcoes = [], ativa = -1;
function normalizar(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
inp.addEventListener('input', () => {
  const q = normalizar(inp.value.trim()); $('#limparBusca').hidden = !inp.value;
  if (!q) return fecharSugestoes();
  const ao = new Map(); for (const v of E.veiculos.values()) ao.set(v.linha, (ao.get(v.linha) || 0) + 1);
  const res = [];
  for (const [lid, l] of Object.entries(E.linhas)) {
    const num = normalizar(l[0]), nome = normalizar(l[1]);
    let p = -1;
    if (num === q) p = 0; else if (num.startsWith(q)) p = 1; else if (nome.includes(q)) p = 2;
    if (p >= 0) res.push([p, lid, l]);
  }
  res.sort((a, b) => a[0] - b[0] || ordemNum(a[2][0], b[2][0]));
  opcoes = res.slice(0, 8).map((r) => r[1]); ativa = -1;
  sug.innerHTML = opcoes.length ? opcoes.map((lid, k) => { const i = infoLinha(lid); const n = ao.get(lid) || 0; return `<li role="option" id="op${k}" data-linha="${esc(lid)}" aria-selected="false">${chip(i)}<div><div class="sug-nome">${esc(i.nome)}</div><div class="sug-tipo">${n ? n + (n === 1 ? ' autocarro' : ' autocarros') + ' no mapa agora' : 'nenhum no mapa agora'}</div></div></li>`; }).join('')
    : '<li class="vazio">Nenhuma linha encontrada.</li>';
  sug.hidden = false; inp.setAttribute('aria-expanded', 'true');
});
inp.addEventListener('keydown', (e) => {
  if (sug.hidden || !opcoes.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ativa = (ativa + (e.key === 'ArrowDown' ? 1 : -1) + opcoes.length) % opcoes.length; marcarOpcao(); }
  else if (e.key === 'Enter') { e.preventDefault(); selecionarLinha(opcoes[Math.max(0, ativa)]); inp.blur(); }
  else if (e.key === 'Escape') fecharSugestoes();
});
function marcarOpcao() { sug.querySelectorAll('[role=option]').forEach((li, k) => li.setAttribute('aria-selected', k === ativa)); inp.setAttribute('aria-activedescendant', 'op' + ativa); }
sug.addEventListener('click', (e) => { const li = e.target.closest('[data-linha]'); if (li) { selecionarLinha(li.dataset.linha); inp.blur(); } });
function fecharSugestoes() { sug.hidden = true; inp.setAttribute('aria-expanded', 'false'); }
$('#limparBusca').addEventListener('click', () => { limparLinha(); fecharPainel(); fecharSugestoes(); inp.focus(); });
document.addEventListener('click', (e) => { if (!e.target.closest('.topo')) fecharSugestoes(); });

// ---------- filtros ----------
document.querySelectorAll('.filtro').forEach((b) => b.addEventListener('click', () => {
  const m = b.dataset.modo; E.modos[m] = !E.modos[m];
  b.classList.toggle('on', E.modos[m]); b.setAttribute('aria-pressed', E.modos[m]);
  if (m === 'trilhos') for (const c of CAMADAS_TRILHOS) map.setLayoutProperty(c, 'visibility', E.modos.trilhos ? 'visible' : 'none');
  desenhar();
}));

// ---------- paragens ----------
let carregandoParadas = null;
function carregarParadas() {
  if (E.paradas) return Promise.resolve();
  carregandoParadas ||= fetch('data/paradas.json').then((r) => r.json()).then((p) => {
    E.paradas = p;
    p.forEach((x, i) => E.paradaPorId.set(x[4], i));
    map.getSource('paradas').setData({ type: 'FeatureCollection', features: p.map(([x, y, nome]) => ({ type: 'Feature', properties: { nome, lon: x, lat: y }, geometry: { type: 'Point', coordinates: [x, y] } })) });
  }).catch(() => { carregandoParadas = null; });
  return carregandoParadas;
}

// ---------- perto de mim ----------
$('#pertoDeMim').addEventListener('click', () => {
  if (!navigator.geolocation) return mostrarAviso('Este navegador não indica a sua localização.', 5000);
  const b = $('#pertoDeMim'); b.classList.add('ativo');
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const c = [pos.coords.longitude, pos.coords.latitude];
    marcarEu(c);
    map.flyTo({ center: c, zoom: 16, duration: 1200 });
    await carregarParadas();
    const perto = (E.paradas || []).map((p) => [dist(c, p), p]).filter(([d]) => d < 500).sort((a, b) => a[0] - b[0]).slice(0, 8);
    abrirPainel(`
      <div class="etiqueta">Perto de si</div>
      <h2>${perto.length ? 'Paragens a menos de 500 m' : 'Nenhuma paragem a menos de 500 m'}</h2>
      <ul class="lista">${perto.map(([d, p]) => `<li><button data-lon="${p[0]}" data-lat="${p[1]}" data-nome="${esc(p[2])}"><b>${Math.round(d)} m</b><span>${esc(p[2])}<br><small class="nota">${p[3].length} ${p[3].length === 1 ? 'linha' : 'linhas'}</small></span></button></li>`).join('')}</ul>
      ${perto.length ? '' : '<p class="nota">O mapa cobre as linhas da Carris Metropolitana nos 18 concelhos da Área Metropolitana de Lisboa.</p>'}`);
    $('#conteudoPainel').querySelectorAll('[data-lon]').forEach((x) => x.addEventListener('click', () => { map.easeTo({ center: [+x.dataset.lon, +x.dataset.lat], zoom: 17 }); abrirParada({ lon: x.dataset.lon, lat: x.dataset.lat }); }));
    proximasPerto(perto);
  }, () => { b.classList.remove('ativo'); mostrarAviso('Não foi possível obter a sua localização. Verifique a permissão do navegador.', 5000); }, { enableHighAccuracy: true, timeout: 12000 });
});
async function proximasPerto(perto) {
  await Promise.all(perto.map(async ([, p]) => {
    let porLinha; try { porLinha = await passagens(p[4]); } catch { return; }
    let melhor = null;
    for (const [lid, lista] of porLinha) if (lista[0] && (!melhor || lista[0].t < melhor.t)) melhor = { ...lista[0], lid };
    const alvo = document.querySelector(`#conteudoPainel [data-lon="${p[0]}"][data-lat="${p[1]}"] small`);
    if (alvo && melhor) { const t = textoMin(melhor.seg); alvo.innerHTML += ` · próximo: <b>${esc(infoLinha(melhor.lid).num)}</b> ${t === 'a chegar' ? 'a chegar' : (t.includes(':') ? 'às ' : 'em ') + t}`; }
  }));
}
let marcadorEu;
function marcarEu(c) {
  if (!marcadorEu) { const el = document.createElement('div'); el.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#4aa3ff;border:3px solid #fff;box-shadow:0 0 0 6px rgba(74,163,255,.25)'; marcadorEu = new maplibregl.Marker({ element: el }); }
  marcadorEu.setLngLat(c).addTo(map);
}
function dist(a, b) { const R = 6371000, r = Math.PI / 180; const dx = (b[0] - a[0]) * r * Math.cos(a[1] * r), dy = (b[1] - a[1]) * r; return R * Math.hypot(dx, dy); }

// ---------- 3D ----------
$('#modo3d').addEventListener('click', (e) => {
  const on = map.getPitch() < 10; map.easeTo({ pitch: on ? 55 : 0, bearing: on ? -20 : 0, duration: 800 });
  e.currentTarget.setAttribute('aria-pressed', on);
});

// ---------- avisos e sobre ----------
let tAviso;
function mostrarAviso(t, ms) { const a = $('#aviso'); a.textContent = t; a.hidden = false; clearTimeout(tAviso); if (ms) tAviso = setTimeout(esconderAviso, ms); }
function esconderAviso() { $('#aviso').hidden = true; }
$('#abrirSobre').addEventListener('click', () => $('#sobre').showModal());

// ---------- instalar como app (PWA) ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
let pedidoInstalar = null;
const btnInstalar = $('#instalar');
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; btnInstalar.hidden = false; });
btnInstalar.addEventListener('click', async () => {
  if (!pedidoInstalar) return $('#sobre').showModal();
  pedidoInstalar.prompt();
  await pedidoInstalar.userChoice.catch(() => {});
  pedidoInstalar = null; btnInstalar.hidden = true;
});
window.addEventListener('appinstalled', () => { btnInstalar.hidden = true; mostrarAviso('Mova-se instalado! Procure o ícone no ecrã principal.', 5000); });
// No iPhone não existe o aviso automático de instalar: mostra a dica uma vez.
const ehIphone = /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (ehIphone && !instalado && !localStorage.getItem('movase-dica-ios')) {
  setTimeout(() => { mostrarAviso('Dica: toque em Partilhar → "Adicionar ao ecrã principal" para usar o Mova-se como app.', 9000); localStorage.setItem('movase-dica-ios', '1'); }, 4000);
}

// ---------- demonstração: anúncios de lojas perto das paragens ----------
// Só aparece com ?demo. As lojas são fictícias e estão sempre marcadas "Exemplo" e "Patrocinado".
// A localização de quem usa nunca sai do telemóvel: as lojas são escolhidas pela paragem, não pela pessoa.
const RAIO_LOJA = 300;            // metros entre a loja e a paragem
let LOJAS = [];
async function iniciarDemo() {
  try { LOJAS = await fetch('data/lojas-exemplo.json').then((r) => r.json()); } catch { return; }
  map.getSource('lojas')?.setData({ type: 'FeatureCollection', features: LOJAS.map((l) => ({ type: 'Feature', properties: { id: l.id, nome: l.nome }, geometry: { type: 'Point', coordinates: [l.lon, l.lat] } })) });
  const faixa = document.createElement('div');
  faixa.className = 'faixa-demo';
  faixa.innerHTML = '<span><b>Demonstração</b> · anúncios com lojas de exemplo</span><button id="bVerLojas">Ver lojas</button><a href="/">Sair</a>';
  $('.topo').appendChild(faixa);
  $('#bVerLojas').addEventListener('click', listarLojas);
}
function contar(id, tipo) {
  const k = 'movase-demo-' + tipo + '-' + id; const n = +(localStorage.getItem(k) || 0) + 1; localStorage.setItem(k, n); return n;
}
const contagem = (id, tipo) => +(localStorage.getItem('movase-demo-' + tipo + '-' + id) || 0);
const minAPe = (m) => Math.max(1, Math.round(m / 80));   // ~80 m por minuto a pé

// Lojas a menos de RAIO_LOJA de alguma das paragens indicadas (a mais próxima de cada loja).
function lojasPerto(idxs) {
  const res = [];
  for (const l of LOJAS) {
    let melhor = null;
    for (const i of idxs) { const p = E.paradas?.[i]; if (!p) continue; const d = dist([l.lon, l.lat], p); if (d <= RAIO_LOJA && (!melhor || d < melhor.d)) melhor = { d, i }; }
    if (melhor) res.push({ loja: l, ...melhor });
  }
  return res.sort((a, b) => a.d - b.d);
}
function mostrarLojas(sel, idxs, onde, finais) {
  const caixa = $(sel); if (!caixa || !LOJAS.length) return;
  const lista = lojasPerto(idxs); if (!lista.length) return;
  const titulo = { paragem: 'Enquanto espera', destino: 'Ao chegar ao destino', linha: 'Lojas no percurso' }[onde];
  caixa.innerHTML = `<div class="anuncios"><div class="anuncio-topo"><span>${titulo}</span><span class="selo">Patrocinado · exemplo</span></div>${(onde === 'linha' ? lista : lista.slice(0, 1)).map(({ loja: l, d, i }) => {
    contar(l.id, 'vistas');
    const ondeTxt = onde === 'linha' ? (finais?.has(i) ? 'no fim da linha, ' : 'perto da paragem ') + esc(E.paradas[i][2]) : `a ${Math.round(d)} m da paragem · ${minAPe(d)} min a pé`;
    return `<button class="anuncio" data-loja="${esc(l.id)}"><span class="anuncio-icone">${l.icone}</span><span class="anuncio-texto"><b>${esc(l.nome)}</b><span>${esc(l.oferta)}</span><small>${ondeTxt}</small></span><span class="anuncio-cupao">${esc(l.cupao)}</span></button>`;
  }).join('')}</div>`;
  caixa.querySelectorAll('[data-loja]').forEach((b) => b.addEventListener('click', () => abrirLoja(b.dataset.loja, onde)));
}
async function abrirLoja(id, origem) {
  const l = LOJAS.find((x) => x.id === id); if (!l) return;
  contar(l.id, 'toques');
  await carregarParadas();
  let perto = null;
  (E.paradas || []).forEach((p, i) => { const d = dist([l.lon, l.lat], p); if (!perto || d < perto.d) perto = { d, i }; });
  const p = perto && E.paradas[perto.i];
  map.easeTo({ center: [l.lon, l.lat], zoom: Math.max(map.getZoom(), 16.5), duration: 800 });
  abrirPainel(`
    <div class="etiqueta">${esc(l.tipo)} · <span class="selo">Patrocinado · exemplo</span></div>
    <h2>${l.icone} ${esc(l.nome)}</h2>
    <p class="sub">${esc(l.horario)}</p>
    <div class="oferta"><span>${esc(l.oferta)}</span><span>Mostre o código <b>${esc(l.cupao)}</b> no balcão</span></div>
    ${p ? `<p class="sub">A ${Math.round(perto.d)} m da paragem <b>${esc(p[2])}</b> (${minAPe(perto.d)} min a pé) · ${p[3].length} ${p[3].length === 1 ? 'linha' : 'linhas'}</p>` : ''}
    <div class="acoes" style="margin-top:12px">${p ? '<button class="botao" id="bParagemLoja">Ver os autocarros desta paragem</button>' : ''}</div>
    <div class="dados">
      <div class="dado"><b>${contagem(l.id, 'vistas')}</b><span>vezes que o anúncio apareceu</span></div>
      <div class="dado"><b>${contagem(l.id, 'toques')}</b><span>toques no anúncio</span></div>
    </div>
    <p class="nota">Pacote <b>${esc(l.pacote)}</b>. Loja fictícia, só para demonstração. Os números acima contam apenas neste telemóvel; num anúncio real, a loja recebe o total de todos os utilizadores, sem dados pessoais.</p>`);
  $('#bParagemLoja')?.addEventListener('click', () => { map.easeTo({ center: [p[0], p[1]], zoom: 17 }); abrirParada({ lon: p[0], lat: p[1] }); });
}
function listarLojas() {
  abrirPainel(`
    <div class="etiqueta">Demonstração</div>
    <h2>Lojas de exemplo</h2>
    <p class="sub">Toque numa loja para ver o anúncio. Depois abra a paragem ao lado: o anúncio aparece por baixo das previsões, sem as tapar.</p>
    <ul class="lista">${LOJAS.map((l) => `<li><button data-loja="${esc(l.id)}"><span class="anuncio-icone">${l.icone}</span><span>${esc(l.nome)}<br><small class="nota">${esc(l.tipo)} · pacote ${esc(l.pacote)}</small></span></button></li>`).join('')}</ul>
    <p class="nota">Ideia para testar: procure a linha <b>1740</b>. O Café Exemplo aparece no fim da linha (Marquês de Pombal) e a Padaria Exemplo na outra ponta (Algueirão-Mem Martins).</p>`);
  $('#conteudoPainel').querySelectorAll('[data-loja]').forEach((b) => b.addEventListener('click', () => abrirLoja(b.dataset.loja, 'lista')));
}
