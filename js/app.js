// Mova-se · autocarros da Área Metropolitana de Lisboa em tempo real.
// Dados ao vivo: API aberta da Carris Metropolitana (CC BY 4.0), lida direto pelo navegador.
const API = 'https://api.carrismetropolitana.pt/v2';
const ATUALIZAR_MS = 20000;      // de quanto em quanto tempo busca as posições
const IDADE_MAX_S = 600;         // ignora veículo sem sinal há mais de 10 min
const ANIMAR_MS = 1800;          // tempo do deslize entre a posição antiga e a nova
const JANELA_S = 2 * 3600;       // mostra as passagens das próximas 2 horas
const $ = (s) => document.querySelector(s);
const fmt = new Intl.NumberFormat('pt-PT');

// ---------- idioma (português / inglês) ----------
// Sem escolha guardada: português se o telemóvel estiver em português, senão inglês.
const LINGUA = (() => { const g = localStorage.getItem('movase-lingua'); if (g === 'pt' || g === 'en') return g; return /^pt/i.test(navigator.language || '') ? 'pt' : 'en'; })();
const EN = {
  'há {n} s': '{n} s ago', 'há {n} min': '{n} min ago', 'a chegar': 'arriving', 'a sair': 'departing',
  'Autocarros': 'Buses', 'Sem ligação aos dados da Carris Metropolitana. A tentar de novo…': 'No connection to Carris Metropolitana data. Trying again…',
  '{n} autocarro ao vivo': '{n} live bus', '{n} autocarros ao vivo': '{n} live buses',
  'Linha {l}: {k} autocarro agora': 'Route {l}: {k} bus now', 'Linha {l}: {k} autocarros agora': 'Route {l}: {k} buses now',
  '{n} barco': '{n} ferry', '{n} barcos': '{n} ferries',
  'Os dados não chegam há mais de 1 minuto. A tentar de novo…': 'No data for more than 1 minute. Trying again…',
  'Autocarro · Carris Metropolitana': 'Bus · Carris Metropolitana', 'velocidade': 'speed', 'último sinal do GPS': 'last GPS signal',
  'Seguir no mapa': 'Follow on map', 'Deixar de seguir': 'Stop following', 'Ver a linha toda': 'See the whole route',
  'Veículo {v}. A posição é a última enviada pelo GPS e é atualizada a cada ~20 segundos.': 'Vehicle {v}. The position is the last one sent by the GPS and is updated about every 20 seconds.',
  'Destino: ': 'Destination: ', 'sem sinal': 'no signal', 'parado': 'stopped', 'Parado em': 'Stopped at', 'Próxima paragem:': 'Next stop:',
  'Estação de metro': 'Metro station', 'Paragem do Metro Sul do Tejo': 'Metro Sul do Tejo stop', 'Estação de comboio': 'Train station', 'Terminal fluvial': 'Ferry terminal', 'Paragem de elétrico': 'Tram stop', 'Estação': 'Station',
  'Os operadores de metro, comboio, barco e elétrico ainda não publicam a posição dos veículos em dados abertos. Por isso o mapa mostra as linhas e as estações, mas não os veículos ao vivo.': 'Metro, train and tram operators do not publish vehicle positions as open data yet. That is why the map shows the lines and stations, but not live vehicles.',
  'Paragem {s}': 'Stop {s}', '{n} linha passa aqui': '{n} route stops here', '{n} linhas passam aqui': '{n} routes stop here',
  'A procurar as próximas passagens…': 'Looking for the next buses…',
  'previsão ao vivo, pelo GPS do autocarro. Sem o ponto verde: hora prevista no horário.': 'live prediction from the bus GPS. Without the green dot: timetable time.',
  'Não foi possível obter as previsões agora. A tentar de novo…': 'Could not get predictions right now. Trying again…',
  'depois {t}': 'then {t}', 'Sem passagens nas próximas 2 h:': 'No buses in the next 2 h:',
  'Nenhuma passagem nas próximas 2 horas. Linhas desta paragem:': 'No buses in the next 2 hours. Routes at this stop:',
  'Nenhuma linha registada nesta paragem.': 'No routes registered at this stop.',
  'Linha da Carris Metropolitana': 'Carris Metropolitana route', 'autocarro no mapa agora': 'bus on the map now', 'autocarros no mapa agora': 'buses on the map now',
  'paragens no percurso': 'stops on the route', 'Destinos: ': 'Destinations: ',
  'Nenhum autocarro desta linha está a enviar sinal agora. Pode ser fora do horário de serviço.': 'No bus on this route is sending a signal right now. It may be outside service hours.',
  'Ver todas as linhas': 'See all routes', '{n} autocarro no mapa agora': '{n} bus on the map now', '{n} autocarros no mapa agora': '{n} buses on the map now',
  'nenhum no mapa agora': 'none on the map now', 'Nenhuma linha encontrada.': 'No route found.',
  'Este navegador não indica a sua localização.': 'This browser does not share your location.', 'Perto de si': 'Near you',
  'Paragens a menos de 500 m': 'Stops within 500 m', 'Nenhuma paragem a menos de 500 m': 'No stops within 500 m',
  '{n} linha': '{n} route', '{n} linhas': '{n} routes',
  'O mapa cobre as linhas da Carris Metropolitana nos 18 concelhos da Área Metropolitana de Lisboa.': 'The map covers Carris Metropolitana routes in the 18 municipalities of the Lisbon Metropolitan Area.',
  'Não foi possível obter a sua localização. Verifique a permissão do navegador.': 'Could not get your location. Check the browser permission.',
  ' · próximo: ': ' · next: ', 'às ': 'at ', 'em ': 'in ',
  'Mova-se instalado! Procure o ícone no ecrã principal.': 'Mova-se installed! Look for the icon on your home screen.',
  'Dica: toque em Partilhar → "Adicionar ao ecrã principal" para usar o Mova-se como app.': 'Tip: tap Share → "Add to Home Screen" to use Mova-se as an app.',
  'válido de {a} a {b}': 'valid from {a} to {b}',
  'Sem partidas nas próximas 24 horas.': 'No departures in the next 24 hours.', '{n} min de viagem': '{n} min trip',
  'Horário oficial da Transtejo Soflusa. A Transtejo ainda não publica a posição dos barcos em tempo real: no mapa, o barco aparece onde deveria estar segundo o horário.': 'Official Transtejo Soflusa timetable. Transtejo does not publish ferry positions in real time yet: on the map, each ferry is shown where it should be according to the timetable.',
  'Ligação Setúbal – Tróia': 'Setúbal – Tróia route',
  'Esta ligação é feita pela Atlantic Ferries, que ainda não publica horários em dados abertos. Consulte os horários junto do operador.': 'This route is run by Atlantic Ferries, which does not publish timetables as open data yet. Check the timetable with the operator.',
  'Terminal fluvial · Transtejo Soflusa': 'Ferry terminal · Transtejo Soflusa', 'Próximas partidas': 'Next departures', 'Barco · Transtejo Soflusa': 'Ferry · Transtejo Soflusa',
  'saída de {t}': 'departs {t}', 'chegada a {t}': 'arrives {t}', 'Escalas: ': 'Stops: ', 'Próximo terminal:': 'Next terminal:', 'Partidas de {t}': 'Departures from {t}',
  '<b>Posição estimada pelo horário</b>, não pelo GPS. A Transtejo ainda não publica a posição dos barcos em tempo real.': '<b>Position estimated from the timetable</b>, not GPS. Transtejo does not publish ferry positions in real time yet.',
  'Ligação fluvial · Transtejo Soflusa': 'Ferry route · Transtejo Soflusa', 'barco a navegar agora': 'ferry sailing now', 'barcos a navegar agora': 'ferries sailing now',
  'bilhete simples': 'single ticket', 'Partidas de': 'Departures from', 'Barco': 'Ferry', '{n} a navegar agora': '{n} sailing now', 'nenhum a navegar agora': 'none sailing now',
  'Satélite': 'Satellite', 'Mapa': 'Map',
  'Como chegar': 'Directions', 'De: morada, paragem ou local': 'From: address, stop or place', 'Para: morada, paragem ou local': 'To: address, stop or place',
  'Escolher no mapa': 'Pick on map', 'Trocar origem e destino': 'Swap origin and destination', 'Partir da minha localização': 'Start from my location', 'Quando': 'When',
  'Partir agora': 'Leave now', 'Partir às': 'Leave at', 'Chegar até às': 'Arrive by', 'Procurar rotas': 'Find routes', 'Rotas calculadas pelo': 'Routes calculated by',
  'com os dados abertos dos operadores': 'with open data from the operators', 'Toque no mapa para escolher o ponto.': 'Tap the map to pick the point.',
  'Nenhum local encontrado na Área de Lisboa.': 'No place found in the Lisbon area.', 'Paragem / estação': 'Stop / station', 'Ponto no mapa': 'Point on map', 'A minha localização': 'My location',
  'Escolha a origem e o destino da lista de sugestões, no mapa ou com a sua localização.': 'Choose the origin and destination from the suggestions, on the map or with your location.',
  'O Mova-se planeia viagens dentro da Área Metropolitana de Lisboa.': 'Mova-se plans trips within the Lisbon Metropolitan Area.', 'A procurar rotas…': 'Finding routes…',
  'Não foi possível calcular rotas agora. Tente de novo daqui a pouco.': 'Could not calculate routes right now. Please try again shortly.',
  'Nenhuma rota encontrada para esta hora. Experimente outra hora ou um ponto mais perto de uma paragem.': 'No route found for this time. Try another time or a point closer to a stop.',
  '{h} de {p}': '{h} from {p}', '{n} transbordo': '{n} transfer', '{n} transbordos': '{n} transfers', 'Só a pé': 'Walk only', 'destino': 'destination',
  'A pé {m} min ({d} m) até {a}': 'Walk {m} min ({d} m) to {a}', 'A pé': 'Walk', 'Autocarro': 'Bus', 'Metro': 'Metro', 'Comboio': 'Train', 'Elétrico': 'Tram',
  'Teleférico': 'Cable car', 'Ascensor': 'Funicular', 'Transporte': 'Transport', '{n} paragem': '{n} stop', '{n} paragens': '{n} stops', 'Outras opções': 'Other options',
  'A procurar "{t}"…': 'Looking for "{t}"…', 'Não encontrei "{t}" na Área de Lisboa. Experimente outro nome ou escolha no mapa.': 'Could not find "{t}" in the Lisbon area. Try another name or pick it on the map.',
  'Escreva a origem e o destino, ou use a sua localização ou o mapa.': 'Enter the origin and destination, or use your location or the map.',
  'hora ao vivo. Sem o ponto verde: hora do horário. Confirme sempre no local.': 'live time. Without the green dot: timetable time. Always check on site.', 'Ver o local no Street View': 'See the place on Street View',
};
function tr(pt, v) {
  let s = LINGUA === 'en' && EN[pt] != null ? EN[pt] : pt;
  if (v) s = s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  return s;
}
const streetView = (lon, lat) => `<a class="botao sec link-sv" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}" target="_blank" rel="noopener">${tr('Ver o local no Street View')}</a>`;
const plural = (n, um, varios, v) => tr(n === 1 ? um : varios, { n, ...v });
// Textos fixos da página (o HTML vem em português).
function aplicarLingua() {
  document.documentElement.lang = LINGUA === 'en' ? 'en' : 'pt-PT';
  const b = $('#lingua'); b.textContent = LINGUA === 'en' ? 'PT' : 'EN'; b.lang = LINGUA === 'en' ? 'pt-PT' : 'en';
  b.setAttribute('aria-label', LINGUA === 'en' ? 'Mudar para português' : 'Switch to English');
  b.addEventListener('click', () => { localStorage.setItem('movase-lingua', LINGUA === 'en' ? 'pt' : 'en'); location.reload(); });
  document.querySelectorAll('.txt-pt').forEach((x) => (x.hidden = LINGUA === 'en'));
  document.querySelectorAll('.txt-en').forEach((x) => (x.hidden = LINGUA !== 'en'));
  if (LINGUA !== 'en') return;
  document.title = 'Mova-se · Lisbon Metropolitan Area buses in real time';
  const textos = [
    ['#contagem', 'Loading…'], ['[data-modo="autocarro"]', '<i class="bola autocarro"></i>Buses', 1], ['[data-modo="barcos"]', '<i class="bola barcos"></i>Ferries', 1],
    ['[data-modo="trilhos"]', '<i class="bola trilhos"></i>Metro · Train · Tram', 1], ['#fecharSobre', 'Close'],
    ['.rodape', 'Developed by <a href="https://github.com/renatotester" target="_blank" rel="noopener">Renato Bernardo</a>', 1],
  ];
  for (const [sel, txt, html] of textos) { const el = $(sel); if (el) el[html ? 'innerHTML' : 'textContent'] = txt; }
  const atrib = [
    ['#busca', 'placeholder', 'Search route: 1740, Almada, Sintra…'], ['#busca', 'aria-label', 'Search route'], ['#limparBusca', 'aria-label', 'Clear search'],
    ['#abrirSobre', 'aria-label', 'Legend and information'], ['.filtros', 'aria-label', 'What to show on the map'], ['#instalar', 'aria-label', 'Install Mova-se on your phone'],
    ['#instalar', 'title', 'Install app'], ['#pertoDeMim', 'aria-label', 'Near me'], ['#pertoDeMim', 'title', 'Near me'], ['#modo3d', 'aria-label', 'Toggle 3D view'],
    ['#modo3d', 'title', '3D view'], ['#fecharPainel', 'aria-label', 'Close'], ['#abrirRotas', 'aria-label', 'Directions'], ['#abrirRotas', 'title', 'Directions'], ['#mapa', 'aria-label', 'Lisbon Metropolitan Area transport map'],
  ];
  for (const [sel, at, txt] of atrib) $(sel)?.setAttribute(at, txt);
}
aplicarLingua();

const E = {
  linhas: {},                    // "1740" -> [numero, nome, cor, corTexto, tipo]
  veiculos: new Map(),           // id -> {...}
  modos: { autocarro: true, trilhos: true, barcos: true },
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
  if (s < 60) return tr('há {n} s', { n: Math.max(0, Math.round(s)) });
  return tr('há {n} min', { n: Math.round(s / 60) });
}
function textoMin(seg) {
  const m = Math.round(seg / 60);
  if (m < 1) return tr('a chegar');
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
  attributionControl: { compact: true, customAttribution: tr('Autocarros') + ': <a href="https://carrismetropolitana.pt" target="_blank">Carris Metropolitana</a> (CC BY 4.0)' },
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

const CAMADAS_TRILHOS = ['trilhos-contorno', 'trilhos-linhas', 'trilhos-estacoes', 'trilhos-nomes'];
const CAMADAS_BARCOS = ['barcos-rotas-fundo', 'barcos-rotas', 'barcos-terminais', 'barcos-terminais-nomes', 'barcos', 'barcos-sigla'];

map.on('load', async () => {
  map.addImage('seta', imagemSeta(), { sdf: true, pixelRatio: 2 });
  prepararSatelite();

  // Metro, comboio, Metro Sul do Tejo, barco e elétrico (OpenStreetMap)
  const ehLinha = ['all', ['!=', ['get', 'tipo'], 'estacao'], ['!=', ['get', 'modo'], 'barco']];
  map.addSource('trilhos', { type: 'geojson', data: 'data/trilhos.json' });
  // Barcos: percursos da Transtejo Soflusa (GTFS) e Setúbal–Tróia (OpenStreetMap)
  map.addSource('barcos-rotas', { type: 'geojson', data: vazio() });
  map.addLayer({ id: 'barcos-rotas-fundo', type: 'line', source: 'barcos-rotas',
    paint: { 'line-color': ['get', 'cor'], 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 5, 15, 14], 'line-opacity': 0.18, 'line-blur': 2 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  map.addLayer({ id: 'barcos-rotas', type: 'line', source: 'barcos-rotas',
    paint: { 'line-color': ['get', 'cor'], 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2, 15, 4.5], 'line-opacity': 0.95, 'line-dasharray': [2, 1.5] } });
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

  // Viagem planeada (Transitous)
  map.addSource('plano', { type: 'geojson', data: vazio() });
  map.addLayer({ id: 'plano-contorno', type: 'line', source: 'plano', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'pe'], 0]], paint: { 'line-color': '#0b1220', 'line-width': 9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  map.addLayer({ id: 'plano-linha', type: 'line', source: 'plano', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'pe'], 0]], paint: { 'line-color': ['get', 'cor'], 'line-width': 6 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  map.addLayer({ id: 'plano-pe', type: 'line', source: 'plano', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'pe'], 1]], paint: { 'line-color': '#e8eef7', 'line-width': 4, 'line-dasharray': [0.1, 1.8] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  map.addLayer({ id: 'plano-pontos', type: 'circle', source: 'plano', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#ffffff', 'circle-stroke-color': ['get', 'cor'], 'circle-stroke-width': 3 } });

  // Paragens (perto de mim / zoom alto)
  map.addSource('paradas', { type: 'geojson', data: vazio() });
  map.addLayer({ id: 'paradas', type: 'circle', source: 'paradas', minzoom: 14.5,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14.5, 2.5, 18, 6], 'circle-color': '#cfd8e6', 'circle-opacity': 0.75, 'circle-stroke-color': '#0b1220', 'circle-stroke-width': 1 } });

  map.addLayer({ id: 'trilhos-estacoes', type: 'circle', source: 'trilhos', filter: ['all', ['==', ['get', 'tipo'], 'estacao'], ['!=', ['get', 'modo'], 'barco']], minzoom: 11.5,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11.5, ['match', ['get', 'modo'], 'eletrico', 1.5, 2.5], 16, ['match', ['get', 'modo'], 'eletrico', 4, 6.5]], 'circle-color': '#0b1220',
      'circle-stroke-color': ['match', ['get', 'modo'], 'metro', '#ffffff', 'mts', '#9fd3ff', 'barco', '#5fc6ff', 'eletrico', '#ffb000', '#d7dee9'],
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11.5, 1.5, 16, 3] } });
  map.addLayer({ id: 'trilhos-nomes', type: 'symbol', source: 'trilhos', filter: ['all', ['==', ['get', 'tipo'], 'estacao'], ['!=', ['get', 'modo'], 'eletrico'], ['!=', ['get', 'modo'], 'barco']], minzoom: 13,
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

  map.addSource('barcos-terminais', { type: 'geojson', data: vazio() });
  map.addLayer({ id: 'barcos-terminais', type: 'circle', source: 'barcos-terminais', minzoom: 9.5,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.5, 4, 16, 9], 'circle-color': '#0b1220', 'circle-stroke-color': '#5fc6ff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9.5, 2, 16, 3.5] } });
  map.addLayer({ id: 'barcos-terminais-nomes', type: 'symbol', source: 'barcos-terminais', minzoom: 11,
    layout: { 'text-field': ['get', 'nome'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-optional': true },
    paint: { 'text-color': '#bfe6ff', 'text-halo-color': '#0b1220', 'text-halo-width': 1.6 } });
  map.addSource('barcos', { type: 'geojson', data: vazio() });
  map.addLayer({ id: 'barcos', type: 'circle', source: 'barcos',
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 6, 13, 11, 17, 16], 'circle-color': ['get', 'cor'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });
  map.addLayer({ id: 'barcos-sigla', type: 'symbol', source: 'barcos', minzoom: 11,
    layout: { 'text-field': ['get', 'sigla'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 17, 14], 'text-allow-overlap': true },
    paint: { 'text-color': ['get', 'txt'] } });

  for (const camada of ['veiculos', 'trilhos-estacoes', 'paradas', 'rota-pontos', 'barcos', 'barcos-terminais', ...(DEMO ? ['lojas'] : [])]) {
    map.on('mouseenter', camada, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', camada, () => (map.getCanvas().style.cursor = ''));
  }
  map.on('click', clicarMapa);
  map.on('dragstart', () => { if (E.seguindo) pararDeSeguir(); });
  map.on('moveend', () => { if (map.getZoom() >= 14.5) carregarParadas(); });

  try {
    const [linhas, fonte] = await Promise.all([fetch('data/linhas.json').then((r) => r.json()), fetch('data/fonte.json').then((r) => r.json()).catch(() => ({}))]);
    E.linhas = linhas;
    const dt = (x) => `${x.slice(6)}/${x.slice(4, 6)}/${x.slice(0, 4)}`;
    if (fonte.inicio) document.querySelectorAll('.versaoGtfs').forEach((x) => (x.textContent = tr('válido de {a} a {b}', { a: dt(fonte.inicio), b: dt(fonte.fim) })));
  } catch { /* segue sem os nomes das linhas */ }
  if (map.getZoom() >= 14.5) carregarParadas();
  carregarBarcos();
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
    mostrarAviso(tr('Sem ligação aos dados da Carris Metropolitana. A tentar de novo…')); $('.pulso').classList.add('parado'); return;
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
  let txt = tr(n === 1 ? '{n} autocarro ao vivo' : '{n} autocarros ao vivo', { n: fmt.format(n) });
  if (E.linhaSel) {
    const k = [...E.veiculos.values()].filter((v) => v.linha === E.linhaSel).length;
    txt = tr(k === 1 ? 'Linha {l}: {k} autocarro agora' : 'Linha {l}: {k} autocarros agora', { l: infoLinha(E.linhaSel).num, k });
  }
  if (!E.linhaSel && E.modos.barcos && B.ativos) txt += ' · ' + plural(B.ativos, '{n} barco', '{n} barcos');
  $('#contagem').textContent = txt;
}

function tique() {
  if (E.selecionado) atualizarIdade();
  if (E.ultimaOk && Date.now() - E.ultimaOk > ATUALIZAR_MS * 3) { mostrarAviso(tr('Os dados não chegam há mais de 1 minuto. A tentar de novo…')); $('.pulso').classList.add('parado'); }
}

// ---------- cliques ----------
function clicarMapa(ev) {
  if (P.escolher) return escolherNoMapa(ev.lngLat);
  const camadas = ['lojas', 'barcos', 'barcos-sigla', 'veiculos', 'veiculos-seta', 'barcos-terminais', 'trilhos-estacoes', 'rota-pontos', 'paradas'].filter((c) => map.getLayer(c));
  const pad = 10, b = [[ev.point.x - pad, ev.point.y - pad], [ev.point.x + pad, ev.point.y + pad]];
  const f = map.queryRenderedFeatures(b, { layers: camadas })[0];
  if (!f) { if (!E.linhaSel && E.modoPainel !== 'plano') fecharPainel(); return; }
  if (f.layer.id === 'lojas') return abrirLoja(f.properties.id, 'mapa');
  if (f.layer.id.startsWith('barcos-terminais')) return abrirTerminal(f.properties.id);
  if (f.layer.id.startsWith('barcos')) return abrirBarco(+f.properties.id);
  if (f.layer.id.startsWith('veiculos')) return abrirVeiculo(f.properties.id);
  if (f.layer.id === 'trilhos-estacoes') return abrirEstacao(f.properties);
  if (f.layer.id === 'rota-pontos' || f.layer.id === 'paradas') return abrirParada(f.properties);
}

// ---------- painel ----------
function abrirPainel(html, opcoes = {}) {
  if (E.modoPainel === 'plano' && opcoes.tipo !== 'plano') limparPlano();
  E.modoPainel = opcoes.tipo || null;
  E.paradaAberta = null; E.terminalAberto = null;
  $('#conteudoPainel').innerHTML = html; $('#painel').hidden = false; document.body.classList.add('com-painel');
}
function fecharPainel() {
  if (E.modoPainel === 'plano') limparPlano();
  E.modoPainel = null;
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
    <div class="etiqueta">${tr('Autocarro · Carris Metropolitana')}</div>
    <div class="cabeca">${chip(i)}<h2 id="pDestino">${esc(i.nome)}</h2></div>
    <p class="sub" id="pSentido"></p>
    <div class="dados">
      <div class="dado"><b id="pVel">–</b><span>${tr('velocidade')}</span></div>
      <div class="dado"><b id="pIdade">–</b><span>${tr('último sinal do GPS')}</span></div>
    </div>
    <p class="sub" id="pProxima"></p>
    <div id="lojaDestino"></div>
    <div class="acoes" style="margin-top:12px">
      <button class="botao" id="bSeguir">${tr('Seguir no mapa')}</button>
      ${E.linhaSel === v.linha ? '' : `<button class="botao sec" id="bLinha">${tr('Ver a linha toda')}</button>`}
    </div>
    <p class="nota">${tr('Veículo {v}. A posição é a última enviada pelo GPS e é atualizada a cada ~20 segundos.', { v: esc(limpo(id)) })}</p>`);
  $('#bSeguir').addEventListener('click', () => (E.seguindo === id ? pararDeSeguir() : seguir(id)));
  $('#bLinha')?.addEventListener('click', () => selecionarLinha(v.linha, { manterVeiculo: id }));
  atualizarPainelVeiculo();
  if (E.seguindo && E.seguindo !== id) pararDeSeguir();
  const d = await detalhesLinha(v.linha);
  const padrao = d?.padroes?.[v.padrao];
  if (padrao?.[0] && E.selecionado === id) $('#pSentido').textContent = tr('Destino: ') + padrao[0];
  if (DEMO && E.selecionado === id) { await carregarParadas(); const ult = d?.paradas?.[v.padrao]?.at(-1); if (ult !== undefined && E.paradas?.[ult]) mostrarLojas('#lojaDestino', [ult], 'destino'); }
  await carregarParadas();
  if (E.selecionado === id) atualizarPainelVeiculo();
}
function atualizarPainelVeiculo() {
  const v = E.veiculos.get(E.selecionado);
  if (!v) { const s = $('#pIdade'); if (s) s.textContent = tr('sem sinal'); return; }
  const vel = $('#pVel'); if (vel) vel.textContent = v.vel < 3 ? tr('parado') : `${Math.round(v.vel)} km/h`;
  const prox = $('#pProxima'), idx = E.paradaPorId.get(v.paragem);
  if (prox) prox.innerHTML = idx === undefined ? '' : `${v.estado === 'STOPPED_AT' ? tr('Parado em') : tr('Próxima paragem:')} <b>${esc(E.paradas[idx][2])}</b>`;
  atualizarIdade();
}
function atualizarIdade() {
  const v = E.veiculos.get(E.selecionado), s = $('#pIdade'); if (!v || !s) return;
  const idade = Date.now() / 1000 - v.ts; s.textContent = haQuanto(idade); s.classList.toggle('idade-velha', idade > 180);
}
function seguir(id) {
  E.seguindo = id; const b = $('#bSeguir'); if (b) { b.textContent = tr('Deixar de seguir'); b.classList.add('on'); }
  const v = E.veiculos.get(id); if (v) map.easeTo({ center: posAtual(v), zoom: Math.max(map.getZoom(), 15.5), duration: 900 });
}
function pararDeSeguir() { E.seguindo = null; const b = $('#bSeguir'); if (b) { b.textContent = tr('Seguir no mapa'); b.classList.remove('on'); } }

function abrirEstacao(p) {
  const modo = tr({ metro: 'Estação de metro', mts: 'Paragem do Metro Sul do Tejo', comboio: 'Estação de comboio', barco: 'Terminal fluvial', eletrico: 'Paragem de elétrico' }[p.modo] || 'Estação');
  abrirPainel(`
    <div class="etiqueta">${modo}</div>
    <h2>${esc(p.nome)}</h2>
    <p class="sub">${esc(p.linhas)}</p>
    <p class="nota">${tr('Os operadores de metro, comboio, barco e elétrico ainda não publicam a posição dos veículos em dados abertos. Por isso o mapa mostra as linhas e as estações, mas não os veículos ao vivo.')}</p>`);
}

function acharParada(lon, lat) {
  return E.paradas ? E.paradas.findIndex((x) => Math.abs(x[0] - lon) < 1e-5 && Math.abs(x[1] - lat) < 1e-5) : -1;
}

async function abrirParada(p) {
  await carregarParadas();
  const idx = acharParada(+p.lon, +p.lat); if (idx < 0) return;
  const [, , nome, lids, sid] = E.paradas[idx];
  abrirPainel(`
    <div class="etiqueta">${tr('Paragem {s}', { s: esc(sid) })}</div>
    <h2>${esc(nome)}</h2>
    <p class="sub">${plural(lids.length, '{n} linha passa aqui', '{n} linhas passam aqui')}</p>
    <ul class="lista chegadas" id="chegadas"><li class="nota">${tr('A procurar as próximas passagens…')}</li></ul>
    <div class="acoes" style="margin-top:12px">${streetView(E.paradas[idx][0], E.paradas[idx][1])}</div>
    <div id="lojaParagem"></div>
    <p class="nota"><span class="vivo"></span>${tr('previsão ao vivo, pelo GPS do autocarro. Sem o ponto verde: hora prevista no horário.')}</p>`);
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
  if (!porLinha) { ul.innerHTML = `<li class="nota">${tr('Não foi possível obter as previsões agora. A tentar de novo…')}</li>`; return; }
  const comPassagem = [...porLinha.keys()].sort((a, b) => porLinha.get(a)[0].t - porLinha.get(b)[0].t || ordemNum(a, b));
  const semPassagem = lids.filter((l) => !porLinha.has(l)).sort(ordemNum);
  ul.innerHTML = comPassagem.map((lid) => {
    const i = infoLinha(lid);
    const [prox, dep] = porLinha.get(lid);
    const quando = `<span class="eta"><b class="${prox.vivo ? '' : 'horario'}">${prox.vivo ? '<span class="vivo"></span>' : ''}${textoMin(prox.seg)}</b>${dep ? `<small class="${dep.vivo ? '' : 'horario'}">${tr('depois {t}', { t: textoMin(dep.seg) })}</small>` : ''}</span>`;
    const veic = prox.veic && E.veiculos.has(prox.veic) ? prox.veic : '';
    return `<li><button data-linha="${esc(lid)}" ${veic ? `data-veiculo="${esc(veic)}"` : ''}>${chip(i)}<span class="eta-nome">${esc(prox.destino || i.nome)}</span>${quando}</button></li>`;
  }).join('')
    + (semPassagem.length ? `<li class="sem-passagem"><span class="nota">${tr(comPassagem.length ? 'Sem passagens nas próximas 2 h:' : 'Nenhuma passagem nas próximas 2 horas. Linhas desta paragem:')}</span><span class="lista-chips">${semPassagem.map((l) => `<button data-linha="${esc(l)}">${chip(infoLinha(l))}</button>`).join('')}</span></li>` : '')
    || `<li class="nota">${tr('Nenhuma linha registada nesta paragem.')}</li>`;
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
    <div class="etiqueta">${tr('Linha da Carris Metropolitana')}</div>
    <div class="cabeca">${chip(i)}<h2>${esc(i.nome)}</h2></div>
    <div class="dados">
      <div class="dado"><b>${naLinha.length}</b><span>${tr(naLinha.length === 1 ? 'autocarro no mapa agora' : 'autocarros no mapa agora')}</span></div>
      <div class="dado"><b>${nParagens || '–'}</b><span>${tr('paragens no percurso')}</span></div>
    </div>
    ${destinos.length ? `<p class="sub">${tr('Destinos: ')}${destinos.slice(0, 4).map(esc).join(' · ')}</p>` : ''}
    ${naLinha.length ? '' : `<p class="nota">${tr('Nenhum autocarro desta linha está a enviar sinal agora. Pode ser fora do horário de serviço.')}</p>`}
    <div id="lojasLinha"></div>
    <div class="acoes" style="margin-top:12px"><button class="botao sec" id="bLimpar">${tr('Ver todas as linhas')}</button></div>`);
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
  const barcos = buscarBarcos(q);
  opcoes = [...barcos.map((rid) => 'barco:' + rid), ...res.slice(0, 8 - barcos.length).map((r) => r[1])]; ativa = -1;
  sug.innerHTML = opcoes.length ? opcoes.map((lid, k) => { if (lid.startsWith('barco:')) return opcaoBarco(lid.slice(6), k); const i = infoLinha(lid); const n = ao.get(lid) || 0; return `<li role="option" id="op${k}" data-linha="${esc(lid)}" aria-selected="false">${chip(i)}<div><div class="sug-nome">${esc(i.nome)}</div><div class="sug-tipo">${n ? plural(n, '{n} autocarro no mapa agora', '{n} autocarros no mapa agora') : tr('nenhum no mapa agora')}</div></div></li>`; }).join('')
    : `<li class="vazio">${tr('Nenhuma linha encontrada.')}</li>`;
  sug.hidden = false; inp.setAttribute('aria-expanded', 'true');
});
inp.addEventListener('keydown', (e) => {
  if (sug.hidden || !opcoes.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ativa = (ativa + (e.key === 'ArrowDown' ? 1 : -1) + opcoes.length) % opcoes.length; marcarOpcao(); }
  else if (e.key === 'Enter') { e.preventDefault(); escolher(opcoes[Math.max(0, ativa)]); inp.blur(); }
  else if (e.key === 'Escape') fecharSugestoes();
});
function marcarOpcao() { sug.querySelectorAll('[role=option]').forEach((li, k) => li.setAttribute('aria-selected', k === ativa)); inp.setAttribute('aria-activedescendant', 'op' + ativa); }
sug.addEventListener('click', (e) => { const li = e.target.closest('[data-linha]'); if (li) { escolher(li.dataset.linha); inp.blur(); } });
function escolher(op) { if (op.startsWith('barco:')) { fecharSugestoes(); abrirLinhaBarco(op.slice(6)); } else selecionarLinha(op); }
function fecharSugestoes() { sug.hidden = true; inp.setAttribute('aria-expanded', 'false'); }
$('#limparBusca').addEventListener('click', () => { limparLinha(); fecharPainel(); fecharSugestoes(); inp.focus(); });
document.addEventListener('click', (e) => { if (!e.target.closest('.topo')) fecharSugestoes(); });

// ---------- filtros ----------
document.querySelectorAll('.filtro').forEach((b) => b.addEventListener('click', () => {
  const m = b.dataset.modo; E.modos[m] = !E.modos[m];
  b.classList.toggle('on', E.modos[m]); b.setAttribute('aria-pressed', E.modos[m]);
  if (m === 'trilhos') for (const c of CAMADAS_TRILHOS) map.setLayoutProperty(c, 'visibility', E.modos.trilhos ? 'visible' : 'none');
  if (m === 'barcos') { for (const c of CAMADAS_BARCOS) map.setLayoutProperty(c, 'visibility', E.modos.barcos ? 'visible' : 'none'); atualizarContagem(); }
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
  if (!navigator.geolocation) return mostrarAviso(tr('Este navegador não indica a sua localização.'), 5000);
  const b = $('#pertoDeMim'); b.classList.add('ativo');
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const c = [pos.coords.longitude, pos.coords.latitude];
    marcarEu(c);
    map.flyTo({ center: c, zoom: 16, duration: 1200 });
    await carregarParadas();
    const perto = (E.paradas || []).map((p) => [dist(c, p), p]).filter(([d]) => d < 500).sort((a, b) => a[0] - b[0]).slice(0, 8);
    abrirPainel(`
      <div class="etiqueta">${tr('Perto de si')}</div>
      <h2>${tr(perto.length ? 'Paragens a menos de 500 m' : 'Nenhuma paragem a menos de 500 m')}</h2>
      <ul class="lista">${perto.map(([d, p]) => `<li><button data-lon="${p[0]}" data-lat="${p[1]}" data-nome="${esc(p[2])}"><b>${Math.round(d)} m</b><span>${esc(p[2])}<br><small class="nota">${plural(p[3].length, '{n} linha', '{n} linhas')}</small></span></button></li>`).join('')}</ul>
      ${perto.length ? '' : `<p class="nota">${tr('O mapa cobre as linhas da Carris Metropolitana nos 18 concelhos da Área Metropolitana de Lisboa.')}</p>`}`);
    $('#conteudoPainel').querySelectorAll('[data-lon]').forEach((x) => x.addEventListener('click', () => { map.easeTo({ center: [+x.dataset.lon, +x.dataset.lat], zoom: 17 }); abrirParada({ lon: x.dataset.lon, lat: x.dataset.lat }); }));
    proximasPerto(perto);
  }, () => { b.classList.remove('ativo'); mostrarAviso(tr('Não foi possível obter a sua localização. Verifique a permissão do navegador.'), 5000); }, { enableHighAccuracy: true, timeout: 12000 });
});
async function proximasPerto(perto) {
  await Promise.all(perto.map(async ([, p]) => {
    let porLinha; try { porLinha = await passagens(p[4]); } catch { return; }
    let melhor = null;
    for (const [lid, lista] of porLinha) if (lista[0] && (!melhor || lista[0].t < melhor.t)) melhor = { ...lista[0], lid };
    const alvo = document.querySelector(`#conteudoPainel [data-lon="${p[0]}"][data-lat="${p[1]}"] small`);
    if (alvo && melhor) { const t = textoMin(melhor.seg); alvo.innerHTML += `${tr(' · próximo: ')}<b>${esc(infoLinha(melhor.lid).num)}</b> ${t === tr('a chegar') ? t : tr(t.includes(':') ? 'às ' : 'em ') + t}`; }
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
function abrirSobre() { const d = $('#sobre'); d.showModal(); d.scrollTop = 0; const h = d.querySelector(':scope > div:not([hidden]) h2'); h.tabIndex = -1; h.focus(); }
$('#abrirSobre').addEventListener('click', abrirSobre);

// ---------- instalar como app (PWA) ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
let pedidoInstalar = null;
const btnInstalar = $('#instalar');
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; btnInstalar.hidden = false; });
btnInstalar.addEventListener('click', async () => {
  if (!pedidoInstalar) return abrirSobre();
  pedidoInstalar.prompt();
  await pedidoInstalar.userChoice.catch(() => {});
  pedidoInstalar = null; btnInstalar.hidden = true;
});
window.addEventListener('appinstalled', () => { btnInstalar.hidden = true; mostrarAviso(tr('Mova-se instalado! Procure o ícone no ecrã principal.'), 5000); });
// No iPhone não existe o aviso automático de instalar: mostra a dica uma vez.
const ehIphone = /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (ehIphone && !instalado && !localStorage.getItem('movase-dica-ios')) {
  setTimeout(() => { mostrarAviso(tr('Dica: toque em Partilhar → "Adicionar ao ecrã principal" para usar o Mova-se como app.'), 9000); localStorage.setItem('movase-dica-ios', '1'); }, 4000);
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

// ---------- barcos (Transtejo Soflusa) ----------
// Horários oficiais em GTFS (data/barcos.json). A Transtejo ainda não publica a posição dos barcos em tempo real:
// a posição no mapa é ESTIMADA a partir do horário, e o painel diz isso.
const B = { dados: null, ativos: 0, posicoes: new Map() };
const DIA_S = 86400;

async function carregarBarcos() {
  try { B.dados = await fetch('data/barcos.json').then((r) => r.json()); } catch { return; }
  const { linhas, shapes, terminais, viagens, extra } = B.dados;
  // Um desenho por linha e percurso; o barco usa a distância acumulada do percurso.
  const rotas = [], vistos = new Set();
  for (const [rid, , , sh] of viagens) {
    if (vistos.has(sh) || !shapes[sh]) continue; vistos.add(sh);
    rotas.push({ type: 'Feature', properties: { cor: linhas[rid].cor }, geometry: { type: 'LineString', coordinates: shapes[sh].map(([x, y]) => [x, y]) } });
  }
  for (const f of extra) if (f.properties.tipo !== 'estacao') rotas.push({ ...f, properties: { cor: '#5fc6ff' } });
  map.getSource('barcos-rotas')?.setData({ type: 'FeatureCollection', features: rotas });
  const term = Object.entries(terminais).map(([id, [nome, x, y]]) => ({ type: 'Feature', properties: { id, nome }, geometry: { type: 'Point', coordinates: [x, y] } }));
  for (const f of extra) if (f.properties.tipo === 'estacao') term.push({ type: 'Feature', properties: { id: 'osm:' + f.properties.nome, nome: f.properties.nome.replace(/ \(.*\)$/, '') }, geometry: f.geometry });
  map.getSource('barcos-terminais')?.setData({ type: 'FeatureCollection', features: term });
  moverBarcos();
  setInterval(moverBarcos, 2000);
}

// Data, dia da semana (0 = segunda) e segundos desde a meia-noite, no fuso de Lisboa.
function lisboa(desloc = 0) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const d = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + desloc));
  const data = d.toISOString().slice(0, 10).replace(/-/g, '');
  return { data, dia: (d.getUTCDay() + 6) % 7, seg: +p.hour * 3600 + +p.minute * 60 + +p.second };
}
function servicoAtivo(sid, data, dia) {
  const s = B.dados.servicos[sid]; if (!s) return false;
  if (s.menos.includes(data)) return false;
  if (s.mais.includes(data)) return true;
  return s.dias[dia] === '1' && data >= s.ini && data <= s.fim;
}
// Viagens de ontem (que passam da meia-noite), hoje e amanhã, com o tempo contado a partir da meia-noite de hoje.
function viagensDoDia() {
  const hoje = lisboa(0), res = [];
  for (const off of [-1, 0, 1]) {
    const { data, dia } = lisboa(off);
    B.dados.viagens.forEach((v, k) => { if (servicoAtivo(v[1], data, dia)) res.push({ k, v, base: off * DIA_S }); });
  }
  return { agora: hoje.seg, lista: res };
}
function pontoNoPercurso(sh, dist, frac) {
  const pts = B.dados.shapes[sh]; if (!pts?.length) return null;
  const total = pts[pts.length - 1][2];
  if (!total) { const i = Math.min(pts.length - 1, Math.floor(frac * (pts.length - 1))); return [pts[i][0], pts[i][1]]; }
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][2] >= dist) { const a = pts[i - 1], b = pts[i], k = b[2] > a[2] ? (dist - a[2]) / (b[2] - a[2]) : 0; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
  }
  return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
}
function moverBarcos() {
  if (!B.dados) return;
  const { agora, lista } = viagensDoDia(), feats = [];
  B.posicoes.clear();
  for (const { k, v, base } of lista) {
    const [rid, , , sh, pa] = v;
    const t = agora - base, ini = pa[0][2], fim = pa[pa.length - 1][1];
    if (t < ini || t > fim) continue;
    let dist = pa[0][3];
    for (let i = 0; i < pa.length; i++) {
      const [, cheg, part, d] = pa[i];
      if (t >= cheg && t <= part) { dist = d; break; }
      const prox = pa[i + 1];
      if (prox && t > part && t < prox[1]) { dist = d + (prox[3] - d) * (t - part) / (prox[1] - part); break; }
    }
    const pos = pontoNoPercurso(sh, dist, (t - ini) / Math.max(1, fim - ini)); if (!pos) continue;
    const l = B.dados.linhas[rid];
    B.posicoes.set(k, { pos, base });
    feats.push({ type: 'Feature', properties: { id: k, cor: l.cor, txt: l.txt, sigla: l.sigla }, geometry: { type: 'Point', coordinates: pos } });
  }
  map.getSource('barcos')?.setData({ type: 'FeatureCollection', features: feats });
  if (B.ativos !== feats.length) { B.ativos = feats.length; atualizarContagem(); }
}

const horaDe = (s) => { s = ((Math.round(s) % DIA_S) + DIA_S) % DIA_S; return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`; };
function textoPartida(seg, abs) {
  const m = Math.round(seg / 60);
  if (m < 1) return tr('a sair');
  if (m <= 59) return `${m} min`;
  return horaDe(abs);
}
const chipBarco = (l) => `<span class="chip" style="background:${l.cor};color:${l.txt}">${esc(l.sigla)}</span>`;
const precoTxt = (p) => (p == null ? '' : p.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' }));

// Próximas partidas de um terminal, agrupadas por ligação e destino.
function partidas(tid, soLinha) {
  const { agora, lista } = viagensDoDia(), grupos = new Map();
  for (const { v, base } of lista) {
    const [rid, , destino, , pa] = v; if (soLinha && rid !== soLinha) continue;
    const i = pa.findIndex((p) => p[0] === tid); if (i < 0 || i === pa.length - 1 || !pa[i][4]) continue;
    const abs = pa[i][2] + base, falta = abs - agora;
    if (falta < -30 || falta > DIA_S) continue;
    const chave = rid + '|' + destino;
    (grupos.get(chave) || grupos.set(chave, { rid, destino, horas: [] }).get(chave)).horas.push({ abs, falta, duracao: pa[pa.length - 1][1] - pa[i][2] });
  }
  const res = [...grupos.values()];
  res.forEach((g) => g.horas.sort((a, b) => a.abs - b.abs));
  return res.sort((a, b) => a.horas[0].abs - b.horas[0].abs);
}
function htmlPartidas(lista) {
  if (!lista.length) return `<li class="nota">${tr('Sem partidas nas próximas 24 horas.')}</li>`;
  return lista.map((g) => {
    const l = B.dados.linhas[g.rid], [a, b] = g.horas;
    return `<li><button data-barco-linha="${esc(g.rid)}">${chipBarco(l)}<span class="eta-nome">→ ${esc(g.destino)}<br><small class="nota">${tr('{n} min de viagem', { n: Math.round(a.duracao / 60) })}${l.preco != null ? ' · ' + precoTxt(l.preco) : ''}</small></span><span class="eta"><b class="horario">${textoPartida(a.falta, a.abs)}</b>${b ? `<small class="horario">${tr('depois {t}', { t: horaDe(b.abs) })}</small>` : ''}</span></button></li>`;
  }).join('');
}
function ligarBotoesBarco() {
  $('#conteudoPainel').querySelectorAll('[data-barco-linha]').forEach((x) => x.addEventListener('click', () => abrirLinhaBarco(x.dataset.barcoLinha)));
  $('#conteudoPainel').querySelectorAll('[data-terminal]').forEach((x) => x.addEventListener('click', () => abrirTerminal(x.dataset.terminal, true)));
}
const NOTA_BARCOS = `<p class="nota">${tr('Horário oficial da Transtejo Soflusa. A Transtejo ainda não publica a posição dos barcos em tempo real: no mapa, o barco aparece onde deveria estar segundo o horário.')}</p>`;

function abrirTerminal(tid, voar) {
  if (!B.dados) return;
  if (String(tid).startsWith('osm:')) {
    return abrirPainel(`<div class="etiqueta">${tr('Terminal fluvial')}</div><h2>${esc(String(tid).slice(4))}</h2><p class="sub">${tr('Ligação Setúbal – Tróia')}</p>
      <p class="nota">${tr('Esta ligação é feita pela Atlantic Ferries, que ainda não publica horários em dados abertos. Consulte os horários junto do operador.')}</p>`);
  }
  const t = B.dados.terminais[tid]; if (!t) return;
  if (voar) map.easeTo({ center: [t[1], t[2]], zoom: Math.max(map.getZoom(), 13.5), duration: 800 });
  const desenhar = () => {
    abrirPainel(`
      <div class="etiqueta">${tr('Terminal fluvial · Transtejo Soflusa')}</div>
      <h2>${esc(t[0])}</h2>
      <p class="sub">${tr('Próximas partidas')}</p>
      <ul class="lista chegadas">${htmlPartidas(partidas(tid))}</ul>
      <div class="acoes" style="margin-top:12px">${streetView(t[1], t[2])}</div>
      ${NOTA_BARCOS}`);
    ligarBotoesBarco();
    E.terminalAberto = tid;
  };
  desenhar();
  clearInterval(B.tTerminal);
  B.tTerminal = setInterval(() => { if (E.terminalAberto === tid && !$('#painel').hidden) { const sc = $('#painel').scrollTop; desenhar(); $('#painel').scrollTop = sc; } else clearInterval(B.tTerminal); }, 30000);
}

function abrirBarco(k) {
  const v = B.dados?.viagens[k]; if (!v) return;
  const [rid, , destino, , pa] = v, l = B.dados.linhas[rid], info = B.posicoes.get(k), base = info?.base || 0;
  const nomeT = (id) => B.dados.terminais[id]?.[0] || id;
  const agora = lisboa(0).seg - base;
  const proxima = pa.find((p) => p[1] >= agora) || pa[pa.length - 1];
  abrirPainel(`
    <div class="etiqueta">${tr('Barco · Transtejo Soflusa')}</div>
    <div class="cabeca">${chipBarco(l)}<h2>${esc(l.nome)}</h2></div>
    <p class="sub">${tr('Destino: ')}<b>${esc(destino)}</b></p>
    <div class="dados">
      <div class="dado"><b>${horaDe(pa[0][2])}</b><span>${tr('saída de {t}', { t: esc(nomeT(pa[0][0])) })}</span></div>
      <div class="dado"><b>${horaDe(pa[pa.length - 1][1])}</b><span>${tr('chegada a {t}', { t: esc(nomeT(pa[pa.length - 1][0])) })}</span></div>
    </div>
    ${pa.length > 2 ? `<p class="sub">${tr('Escalas: ')}${pa.map((p) => `${esc(nomeT(p[0]))} ${horaDe(p[1])}`).join(' · ')}</p>` : ''}
    <p class="sub">${tr('Próximo terminal:')} <b>${esc(nomeT(proxima[0]))}</b></p>
    <div class="acoes" style="margin-top:12px"><button class="botao sec" data-terminal="${esc(proxima[0])}">${tr('Partidas de {t}', { t: esc(nomeT(proxima[0])) })}</button></div>
    <p class="nota">${tr('<b>Posição estimada pelo horário</b>, não pelo GPS. A Transtejo ainda não publica a posição dos barcos em tempo real.')}</p>`);
  ligarBotoesBarco();
  if (info) map.easeTo({ center: info.pos, zoom: Math.max(map.getZoom(), 12.5), duration: 700 });
}

function abrirLinhaBarco(rid) {
  if (!B.dados) return;
  const l = B.dados.linhas[rid]; if (!l) return;
  $('#busca').value = `${l.sigla} · ${l.nome}`; $('#limparBusca').hidden = false;
  const caixa = new maplibregl.LngLatBounds(), terms = [];
  for (const [r, , , sh, pa] of B.dados.viagens) if (r === rid) {
    (B.dados.shapes[sh] || []).forEach(([x, y]) => caixa.extend([x, y]));
    for (const p of pa) if (!terms.includes(p[0])) terms.push(p[0]);
  }
  const tel = window.innerWidth < 700;
  if (!caixa.isEmpty()) map.fitBounds(caixa, { padding: { top: tel ? 220 : 80, bottom: tel ? 300 : 60, left: tel ? 30 : 440, right: tel ? 30 : 400 }, maxZoom: 13.5, duration: 900 });
  const nAgora = [...B.posicoes.keys()].filter((k) => B.dados.viagens[k][0] === rid).length;
  abrirPainel(`
    <div class="etiqueta">${tr('Ligação fluvial · Transtejo Soflusa')}</div>
    <div class="cabeca">${chipBarco(l)}<h2>${esc(l.nome)}</h2></div>
    <div class="dados">
      <div class="dado"><b>${nAgora}</b><span>${tr(nAgora === 1 ? 'barco a navegar agora' : 'barcos a navegar agora')}</span></div>
      <div class="dado"><b>${precoTxt(l.preco) || '–'}</b><span>${tr('bilhete simples')}</span></div>
    </div>
    ${terms.map((tid) => { const lista = partidas(tid, rid); return lista.length ? `<p class="sub" style="margin-top:10px">${tr('Partidas de')} <b>${esc(B.dados.terminais[tid]?.[0] || tid)}</b></p><ul class="lista chegadas">${htmlPartidas(lista)}</ul>` : ''; }).join('')}
    ${NOTA_BARCOS}`);
  $('#conteudoPainel').querySelectorAll('[data-barco-linha]').forEach((x) => (x.disabled = true));
}

function buscarBarcos(q) {
  if (!B.dados) return [];
  const res = [];
  for (const [rid, l] of Object.entries(B.dados.linhas)) {
    if (normalizar(l.sigla) === q || normalizar(l.nome).includes(q) || 'barco'.startsWith(q) || 'barcos'.startsWith(q) || 'ferry'.startsWith(q) || 'cacilheiro'.startsWith(q)) res.push(rid);
  }
  return q.length < 2 && !Object.values(B.dados.linhas).some((l) => normalizar(l.sigla) === q) ? [] : res.slice(0, 5);
}
function opcaoBarco(rid, k) {
  const l = B.dados.linhas[rid];
  const n = [...B.posicoes.keys()].filter((x) => B.dados.viagens[x][0] === rid).length;
  return `<li role="option" id="op${k}" data-linha="barco:${esc(rid)}" aria-selected="false">${chipBarco(l)}<div><div class="sug-nome">⛴ ${esc(l.nome)}</div><div class="sug-tipo">${tr('Barco')} · ${n ? tr('{n} a navegar agora', { n }) : tr('nenhum a navegar agora')}</div></div></li>`;
}

// ---------- fundo: satélite ou mapa ----------
// Satélite: imagens Esri World Imagery, com os nomes de ruas e lugares do mapa base por cima.
// As camadas de preenchimento e as linhas do mapa base escondem-se; os nomes (symbol) ficam.
let CAMADAS_BASE = [];
function prepararSatelite() {
  CAMADAS_BASE = map.getStyle().layers.filter((l) => l.type !== 'symbol').map((l) => l.id);
  const antes = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  map.addSource('satelite', { type: 'raster', tileSize: 256, maxzoom: 19,
    tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    attribution: 'Satélite: Esri, Maxar, Earthstar Geographics' });
  map.addLayer({ id: 'satelite', type: 'raster', source: 'satelite', layout: { visibility: 'none' }, paint: { 'raster-brightness-max': 0.78, 'raster-saturation': -0.15 } }, antes);
  aplicarFundo(localStorage.getItem('movase-fundo') || 'satelite');
}
function aplicarFundo(f) {
  const sat = f === 'satelite';
  for (const id of CAMADAS_BASE) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', sat ? 'none' : 'visible');
  map.setLayoutProperty('satelite', 'visibility', sat ? 'visible' : 'none');
  const b = $('#fundo'); if (b) { b.textContent = sat ? tr('Mapa') : tr('Satélite'); b.setAttribute('aria-pressed', sat); b.title = sat ? tr('Mapa') : tr('Satélite'); }
  localStorage.setItem('movase-fundo', f);
}
$('#fundo')?.addEventListener('click', () => aplicarFundo(localStorage.getItem('movase-fundo') === 'mapa' ? 'satelite' : 'mapa'));

// ---------- planear viagem (Transitous) ----------
// Rotas com autocarro, metro, comboio, barco e a pé, calculadas pelo Transitous (https://transitous.org),
// serviço comunitário e gratuito para projetos abertos e sem fins comerciais. Créditos visíveis no painel.
// Pedidos só quando a pessoa toca em "Procurar rotas" (a sugestão de locais espera a pessoa parar de escrever).
const TRANSITOUS = 'https://api.transitous.org/api/v1';
const CAIXA_AML = [-9.65, 38.35, -8.45, 39.2];          // oeste, sul, leste, norte
const P = { de: null, para: null, quando: 'agora', hora: '', resultados: null, aberto: null, escolher: null, cache: new Map(), marcas: [] };

function dentroAML(lat, lon) { return lon > CAIXA_AML[0] && lon < CAIXA_AML[2] && lat > CAIXA_AML[1] && lat < CAIXA_AML[3]; }
function horaLisboa(iso) { return new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' }); }
const minutos = (s) => Math.max(1, Math.round(s / 60));
function duracaoTxt(s) { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; }
// Hora local de Lisboa ("2026-12-30T14:05") -> instante ISO em UTC.
function lisboaParaISO(v) {
  const [d, h] = v.split('T'); const [y, mo, da] = d.split('-').map(Number); const [hh, mi] = h.split(':').map(Number);
  const palpite = Date.UTC(y, mo - 1, da, hh, mi);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(palpite)).map((x) => [x.type, x.value]));
  const desvio = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - palpite;
  return new Date(palpite - desvio).toISOString();
}
function agoraLisboaLocal() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
function polyline(s, prec = 7) {
  const f = Math.pow(10, prec), out = []; let i = 0, la = 0, lo = 0;
  while (i < s.length) {
    for (const k of [0, 1]) { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); const d = r & 1 ? ~(r >> 1) : r >> 1; if (k === 0) la += d; else lo += d; }
    out.push([lo / f, la / f]);
  }
  return out;
}
const MODO = {
  WALK: ['🚶', 'A pé'], BUS: ['🚌', 'Autocarro'], COACH: ['🚌', 'Autocarro'], SUBWAY: ['Ⓜ', 'Metro'], METRO: ['🚆', 'Comboio'], RAIL: ['🚆', 'Comboio'],
  SUBURBAN: ['🚆', 'Comboio'], REGIONAL_RAIL: ['🚆', 'Comboio'], REGIONAL_FAST_RAIL: ['🚆', 'Comboio'], LONG_DISTANCE: ['🚆', 'Comboio'], HIGHSPEED_RAIL: ['🚆', 'Comboio'],
  FERRY: ['⛴', 'Barco'], TRAM: ['🚋', 'Elétrico'], CABLE_CAR: ['🚡', 'Teleférico'], FUNICULAR: ['🚞', 'Ascensor'], AERIAL_LIFT: ['🚡', 'Teleférico'],
};
const modoDe = (m) => MODO[m] || ['🚍', 'Transporte'];
// Cor da etapa: a da Carris Metropolitana vem dos nossos dados; as outras, do próprio Transitous.
function corEtapa(l) {
  if (/Carris Metropolitana/i.test(l.agencyName || '') && E.linhas[l.routeShortName]) { const i = infoLinha(l.routeShortName); return [i.cor, i.txt]; }
  if (l.routeColor) return ['#' + l.routeColor, '#' + (l.routeTextColor || 'ffffff')];
  return [{ FERRY: '#5fc6ff', SUBWAY: '#4e84c4', TRAM: '#ffb000', BUS: '#ffc93c' }[l.mode] || '#d7dee9', '#0b1220'];
}
function chipEtapa(l) {
  const [cor, txt] = corEtapa(l), [ic] = modoDe(l.mode);
  let nome = l.routeShortName || l.displayName || '';
  if (/Comboios de Portugal/i.test(l.agencyName || '') && nome.length < 3) nome = 'CP';   // a CP usa siglas como "U" (urbanos)
  return `<span class="chip etapa" style="background:${cor};color:${txt}">${ic} ${esc(nome)}</span>`;
}

function abrirPlaneador() {
  fecharSugestoes();
  abrirPainel(`
    <div class="etiqueta">${tr('Como chegar')}</div>
    <div class="plano">
      <div class="campos">
        <div class="campo"><span class="ponto-o"></span><input id="pDe" autocomplete="off" placeholder="${tr('De: morada, paragem ou local')}" value="${esc(P.de?.nome || '')}"><button class="mini" data-escolher="de" title="${tr('Escolher no mapa')}" aria-label="${tr('Escolher no mapa')}">📍</button></div>
        <div class="campo"><span class="ponto-d"></span><input id="pPara" autocomplete="off" placeholder="${tr('Para: morada, paragem ou local')}" value="${esc(P.para?.nome || '')}"><button class="mini" data-escolher="para" title="${tr('Escolher no mapa')}" aria-label="${tr('Escolher no mapa')}">📍</button></div>
        <button class="trocar" id="pTrocar" title="${tr('Trocar origem e destino')}" aria-label="${tr('Trocar origem e destino')}">⇅</button>
      </div>
      <ul class="sugestoes plano-sug" id="pSug" hidden></ul>
      <div class="acoes"><button class="botao sec" id="pMeuLocal">◎ ${tr('Partir da minha localização')}</button></div>
      <div class="quando">
        <select id="pQuando" aria-label="${tr('Quando')}">
          <option value="agora">${tr('Partir agora')}</option><option value="partir">${tr('Partir às')}</option><option value="chegar">${tr('Chegar até às')}</option>
        </select>
        <input type="datetime-local" id="pHora" ${P.quando === 'agora' ? 'hidden' : ''}>
      </div>
      <button class="botao" id="pProcurar">${tr('Procurar rotas')}</button>
    </div>
    <ul class="lista rotas" id="pResultados"></ul>
    <p class="nota creditos">${tr('Rotas calculadas pelo')} <a href="https://transitous.org/sources/" target="_blank" rel="noopener">Transitous</a> ${tr('com os dados abertos dos operadores')} · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p>`, { tipo: 'plano' });
  const q = $('#pQuando'), h = $('#pHora');
  q.value = P.quando; h.value = P.hora || agoraLisboaLocal();
  q.addEventListener('change', () => { P.quando = q.value; h.hidden = q.value === 'agora'; if (!h.hidden && !h.value) h.value = agoraLisboaLocal(); });
  h.addEventListener('change', () => (P.hora = h.value));
  for (const campo of ['de', 'para']) ligarCampo(campo);
  $('#pTrocar').addEventListener('click', () => { [P.de, P.para] = [P.para, P.de]; $('#pDe').value = P.de?.nome || ''; $('#pPara').value = P.para?.nome || ''; marcarPontos(); });
  $('#pMeuLocal').addEventListener('click', usarMinhaLocalizacao);
  $('#conteudoPainel').querySelectorAll('[data-escolher]').forEach((b) => b.addEventListener('click', () => {
    P.escolher = b.dataset.escolher; mostrarAviso(tr('Toque no mapa para escolher o ponto.'), 6000);
    if (window.innerWidth < 700) { $('#painel').hidden = true; document.body.classList.remove('com-painel'); }
  }));
  $('#pProcurar').addEventListener('click', procurarRotas);
  if (P.resultados) mostrarResultados();
  marcarPontos();
}

let tGeo = null;
function ligarCampo(campo) {
  const inpC = $(campo === 'de' ? '#pDe' : '#pPara'), lista = $('#pSug');
  inpC.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tGeo); lista.hidden = true; inpC.blur(); procurarRotas(); } });
  inpC.addEventListener('input', () => {
    P[campo] = null; clearTimeout(tGeo);
    const texto = inpC.value.trim(); if (texto.length < 3) { lista.hidden = true; return; }
    tGeo = setTimeout(async () => {
      const r = await geocodificar(texto); if (inpC.value.trim() !== texto) return;
      lista.innerHTML = r.length ? r.map((x, k) => `<li data-k="${k}"><span class="sug-ic">${x.ic}</span><div><div class="sug-nome">${esc(x.nome)}</div><div class="sug-tipo">${esc(x.zona)}</div></div></li>`).join('') : `<li class="vazio">${tr('Nenhum local encontrado na Área de Lisboa.')}</li>`;
      lista.hidden = false;
      lista.querySelectorAll('[data-k]').forEach((li) => li.addEventListener('click', () => {
        const x = r[+li.dataset.k]; P[campo] = { nome: x.nome, lat: x.lat, lon: x.lon }; inpC.value = x.nome; lista.hidden = true; marcarPontos();
        if (P.de && P.para) procurarRotas();
      }));
    }, 450);
  });
}
async function geocodificar(texto) {
  const chave = 'g|' + LINGUA + '|' + texto.toLowerCase();
  if (P.cache.has(chave)) return P.cache.get(chave);
  let res = [];
  try {
    const r = await fetch(`${TRANSITOUS}/geocode?text=${encodeURIComponent(texto)}&language=${LINGUA}&place=38.72,-9.14`);
    const j = r.ok ? await r.json() : [];
    const vistos = new Set();
    for (const x of j) {
      if (!dentroAML(x.lat, x.lon)) continue;
      const zona = (x.areas || []).find((a) => a.default)?.name || '';
      const nome = x.type === 'ADDRESS' ? [x.street, x.houseNumber].filter(Boolean).join(' ') || x.name : x.name;
      const k = nome + '|' + zona; if (vistos.has(k)) continue; vistos.add(k);
      res.push({ nome, zona: (x.type === 'STOP' ? tr('Paragem / estação') + ' · ' : '') + zona, lat: x.lat, lon: x.lon, ic: x.type === 'STOP' ? '🚏' : x.type === 'ADDRESS' ? '🏠' : '📍' });
      if (res.length >= 6) break;
    }
  } catch { res = []; }
  P.cache.set(chave, res);
  return res;
}
async function nomeDoPonto(lat, lon) {
  try {
    const r = await fetch(`${TRANSITOUS}/reverse-geocode?place=${lat},${lon}&language=${LINGUA}`);
    const j = r.ok ? await r.json() : []; const x = j[0];
    if (x) return x.type === 'ADDRESS' ? [x.street, x.houseNumber].filter(Boolean).join(' ') || x.name : x.name;
  } catch { /* sem nome */ }
  return tr('Ponto no mapa');
}
async function escolherNoMapa(lngLat) {
  const campo = P.escolher; P.escolher = null; esconderAviso();
  P[campo] = { nome: tr('Ponto no mapa'), lat: lngLat.lat, lon: lngLat.lng };
  abrirPlaneador();
  const nome = await nomeDoPonto(lngLat.lat, lngLat.lng);
  if (P[campo]?.lat === lngLat.lat) { P[campo].nome = nome; const el = $(campo === 'de' ? '#pDe' : '#pPara'); if (el) el.value = nome; }
  if (P.de && P.para) procurarRotas();
}
function usarMinhaLocalizacao() {
  if (!navigator.geolocation) return mostrarAviso(tr('Este navegador não indica a sua localização.'), 5000);
  navigator.geolocation.getCurrentPosition((pos) => {
    const c = [pos.coords.longitude, pos.coords.latitude]; marcarEu(c);
    P.de = { nome: tr('A minha localização'), lat: c[1], lon: c[0] };
    const el = $('#pDe'); if (el) el.value = P.de.nome;
    marcarPontos();
    if (P.para) procurarRotas(); else $('#pPara')?.focus();
  }, () => mostrarAviso(tr('Não foi possível obter a sua localização. Verifique a permissão do navegador.'), 5000), { enableHighAccuracy: true, timeout: 12000 });
}

function marcarPontos() {
  P.marcas.forEach((m) => m.remove()); P.marcas = [];
  for (const [campo, cls] of [['de', 'marca-o'], ['para', 'marca-d']]) {
    const p = P[campo]; if (!p) continue;
    const el = document.createElement('div'); el.className = 'marca-plano ' + cls;
    P.marcas.push(new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map));
  }
}

async function procurarRotas() {
  const ul = $('#pResultados'); if (!ul) return;
  $('#pSug').hidden = true;
  // Quem escreve e toca logo em "Procurar" sem escolher sugestão: usa o primeiro local encontrado.
  for (const campo of ['de', 'para']) {
    const el = $(campo === 'de' ? '#pDe' : '#pPara'), texto = el?.value.trim() || '';
    if (P[campo] || !texto) continue;
    ul.innerHTML = `<li class="nota">${tr('A procurar "{t}"…', { t: esc(texto) })}</li>`;
    const r = await geocodificar(texto);
    if (!r.length) { ul.innerHTML = `<li class="nota">${tr('Não encontrei "{t}" na Área de Lisboa. Experimente outro nome ou escolha no mapa.', { t: esc(texto) })}</li>`; el.focus(); return; }
    P[campo] = { nome: r[0].nome, lat: r[0].lat, lon: r[0].lon }; el.value = r[0].nome;
  }
  marcarPontos();
  if (!P.de || !P.para) { ul.innerHTML = `<li class="nota">${tr('Escreva a origem e o destino, ou use a sua localização ou o mapa.')}</li>`; return; }
  if (!dentroAML(P.de.lat, P.de.lon) || !dentroAML(P.para.lat, P.para.lon)) { ul.innerHTML = `<li class="nota">${tr('O Mova-se planeia viagens dentro da Área Metropolitana de Lisboa.')}</li>`; return; }
  const h = $('#pHora'); P.hora = h.value;
  const iso = P.quando === 'agora' ? new Date().toISOString() : lisboaParaISO(h.value || agoraLisboaLocal());
  const url = `${TRANSITOUS}/plan?fromPlace=${P.de.lat},${P.de.lon}&toPlace=${P.para.lat},${P.para.lon}&time=${encodeURIComponent(iso)}&arriveBy=${P.quando === 'chegar'}&language=${LINGUA}`;
  ul.innerHTML = `<li class="nota">${tr('A procurar rotas…')}</li>`;
  const chave = url.replace(/time=[^&]*/, 'time=' + iso.slice(0, 16));
  try {
    let j = P.cache.get(chave);
    if (!j) { const r = await fetch(url); if (!r.ok) throw new Error(r.status); j = await r.json(); P.cache.set(chave, j); }
    P.resultados = j;
  } catch {
    ul.innerHTML = `<li class="nota">${tr('Não foi possível calcular rotas agora. Tente de novo daqui a pouco.')}</li>`; return;
  }
  mostrarResultados();
}
function mostrarResultados() {
  const ul = $('#pResultados'); if (!ul || !P.resultados) return;
  const its = (P.resultados.itineraries || []).filter((it) => it.legs.some((l) => l.mode !== 'WALK'));
  const ape = (P.resultados.direct || []).find((d) => d.legs?.length === 1 && d.legs[0].mode === 'WALK');
  if (!its.length && !ape) { ul.innerHTML = `<li class="nota">${tr('Nenhuma rota encontrada para esta hora. Experimente outra hora ou um ponto mais perto de uma paragem.')}</li>`; return; }
  ul.innerHTML = its.map((it, k) => {
    const etapas = it.legs.map((l) => l.mode === 'WALK' ? (l.duration >= 120 ? `<span class="etapa-pe">🚶${minutos(l.duration)}</span>` : '') : chipEtapa(l)).filter(Boolean).join('<span class="seta-etapa">›</span>');
    const primeira = it.legs.find((l) => l.mode !== 'WALK');
    const vivo = it.legs.some((l) => l.realTime);
    return `<li><button data-it="${k}"><span class="rota-txt"><span class="rota-horas">${horaLisboa(it.startTime)} – ${horaLisboa(it.endTime)}</span><span class="rota-etapas">${etapas}</span><small class="nota">${vivo ? '<span class="vivo"></span>' : ''}${tr('{h} de {p}', { h: horaLisboa(primeira.startTime), p: esc(primeira.from.name) })}${it.transfers ? ' · ' + plural(it.transfers, '{n} transbordo', '{n} transbordos') : ''}</small></span><b class="rota-dur">${duracaoTxt(it.duration)}</b></button></li>`;
  }).join('') + (ape ? `<li><button data-ape="1"><span class="rota-txt"><span class="rota-horas">🚶 ${tr('Só a pé')}</span><small class="nota">${Math.round(ape.legs[0].distance || 0)} m</small></span><b class="rota-dur">${duracaoTxt(ape.duration)}</b></button></li>` : '');
  ul.querySelectorAll('[data-it]').forEach((b) => b.addEventListener('click', () => abrirItinerario(its[+b.dataset.it])));
  ul.querySelector('[data-ape]')?.addEventListener('click', () => abrirItinerario(ape));
  if (its[0]) desenharItinerario(its[0], true);
}

function desenharItinerario(it, semZoom) {
  const feats = [], caixa = new maplibregl.LngLatBounds();
  for (const l of it.legs) {
    const coords = l.legGeometry?.points ? polyline(l.legGeometry.points, l.legGeometry.precision || 7) : [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]];
    coords.forEach((c) => caixa.extend(c));
    feats.push({ type: 'Feature', properties: { pe: l.mode === 'WALK' ? 1 : 0, cor: l.mode === 'WALK' ? '#e8eef7' : corEtapa(l)[0] }, geometry: { type: 'LineString', coordinates: coords } });
    if (l.mode !== 'WALK') for (const s of [l.from, l.to]) feats.push({ type: 'Feature', properties: { cor: corEtapa(l)[0], nome: s.name }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } });
  }
  map.getSource('plano')?.setData({ type: 'FeatureCollection', features: feats });
  if (!semZoom && !caixa.isEmpty()) { const tel = window.innerWidth < 700; map.fitBounds(caixa, { padding: { top: tel ? 190 : 80, bottom: tel ? Math.round(window.innerHeight * 0.62) + 20 : 60, left: tel ? 30 : 440, right: tel ? 30 : 400 }, maxZoom: 16, duration: 900 }); }
}
function limparPlano() { map.getSource('plano')?.setData(vazio()); P.marcas.forEach((m) => m.remove()); P.marcas = []; P.escolher = null; }

function abrirItinerario(it) {
  desenharItinerario(it);
  const passos = it.legs.map((l) => {
    if (l.mode === 'WALK') {
      if (l.duration < 30) return '';
      const ate = l.to.name === 'END' ? (P.para?.nome || tr('destino')) : l.to.name;
      return `<li class="passo pe"><span class="passo-ic">🚶</span><span>${tr('A pé {m} min ({d} m) até {a}', { m: minutos(l.duration), d: Math.round(l.distance || 0), a: `<b>${esc(ate)}</b>` })}</span></li>`;
    }
    const [, nomeModo] = modoDe(l.mode), n = (l.intermediateStops || []).length + 1;
    return `<li class="passo"><span class="passo-ic">${chipEtapa(l)}</span><span>
      <span class="passo-modo">${tr(nomeModo)} · ${esc(l.agencyName || '')}</span>
      <b>${horaLisboa(l.startTime)}</b> ${esc(l.from.name)} ${l.realTime ? '<span class="vivo" title="ao vivo"></span>' : ''}<br>
      <small class="nota">→ ${esc(l.headsign || l.routeLongName || '')} · ${plural(n, '{n} paragem', '{n} paragens')} · ${minutos(l.duration)} min</small><br>
      <b>${horaLisboa(l.endTime)}</b> ${esc(l.to.name)}</span></li>`;
  }).join('');
  abrirPainel(`
    <div class="etiqueta">${tr('Como chegar')}</div>
    <h2>${horaLisboa(it.startTime)} – ${horaLisboa(it.endTime)} · ${duracaoTxt(it.duration)}</h2>
    <p class="sub">${esc(P.de?.nome || '')} → ${esc(P.para?.nome || '')}</p>
    <ul class="lista passos">${passos}</ul>
    <div class="acoes" style="margin-top:12px"><button class="botao sec" id="pVoltar">← ${tr('Outras opções')}</button></div>
    <p class="nota"><span class="vivo"></span>${tr('hora ao vivo. Sem o ponto verde: hora do horário. Confirme sempre no local.')}</p>
    <p class="nota creditos">${tr('Rotas calculadas pelo')} <a href="https://transitous.org/sources/" target="_blank" rel="noopener">Transitous</a> ${tr('com os dados abertos dos operadores')} · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p>`, { tipo: 'plano' });
  $('#pVoltar').addEventListener('click', abrirPlaneador);
}

if (DEMO) $('#abrirRotas').hidden = true;   // anúncios (mesmo de exemplo) não podem usar o Transitous
else $('#abrirRotas').addEventListener('click', abrirPlaneador);
