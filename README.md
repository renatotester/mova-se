# Mova-se

Quanto falta para o seu autocarro chegar? Mapa dos transportes públicos da Área Metropolitana de Lisboa que mostra onde estão **agora** os autocarros da Carris Metropolitana, com as linhas e estações de metro, comboio, Metro Sul do Tejo, barco e elétrico.

## O que faz

- **Autocarros em tempo real**: a posição de cada veículo, vinda do GPS e atualizada a cada ~20 segundos, com um deslize suave entre as posições.
- **Pesquisa de linha** por número ou nome (ex.: `1740`, `Sintra`). Mostra o percurso, as paragens e os autocarros daquela linha.
- **Seguir um autocarro**: a câmara acompanha o veículo.
- **Detalhes do veículo**: linha, destino, velocidade, próxima paragem e há quanto tempo chegou o último sinal.
- **Previsão de chegada na paragem**: toque numa paragem e veja em quantos minutos passa cada linha ("1740: 5 min, depois 25 min"). O ponto verde indica previsão ao vivo pelo GPS; sem ele, é a hora do horário.
- **Perto de mim**: as paragens a menos de 500 m, com o próximo autocarro de cada uma.
- **Metro, comboio, barco e elétrico**: traçado e estações de 30 linhas (Metropolitano de Lisboa, CP, Fertagus, MTS, Transtejo/Soflusa, Atlantic Ferries e elétricos da Carris).
- Ligação direta para uma linha: `/#linha=1740`.
- Funciona no telemóvel e no computador, com vista 3D.
- **Instala como aplicação** (PWA): ícone no ecrã principal, abre em ecrã inteiro e abre mesmo com internet fraca.

## De onde vêm os dados

| Dado | Fonte |
|---|---|
| Posição dos autocarros e previsão de chegada | API aberta da Carris Metropolitana, `api.carrismetropolitana.pt` (CC BY 4.0) |
| Linhas, percursos e paragens | GTFS da TML - Transportes Metropolitanos de Lisboa (`api.carrismetropolitana.pt/v2/gtfs`, CC BY 4.0) |
| Metro, comboio, barco e elétrico | © colaboradores do OpenStreetMap (ODbL) |
| Mapa de fundo | OpenFreeMap, OpenMapTiles, © colaboradores do OpenStreetMap |

Os operadores de metro, comboio, barco e elétrico ainda não publicam a posição dos veículos em dados abertos.

Projeto independente, sem ligação à Carris Metropolitana, à TML nem a outros operadores.

## Como funciona

- Site estático (HTML, CSS e JavaScript, sem framework), com o mapa em [MapLibre GL JS](https://maplibre.org/).
- A API da Carris Metropolitana permite o acesso direto pelo navegador (CORS aberto), por isso não há servidor intermediário.

| Arquivo | O que é |
|---|---|
| `index.html`, `css/`, `js/` | O site |
| `data/` | Linhas, paragens, percursos e trilhos já preparados |
| `scripts/preparar-dados.mjs` | Gera `data/` a partir do GTFS da Carris Metropolitana |
| `scripts/preparar-trilhos.mjs` | Gera `data/trilhos.json` a partir do OpenStreetMap |
| `scripts/servidor-dev.mjs` | Servidor para testar no computador |

## Rodar no computador

```bash
node scripts/servidor-dev.mjs
# abre http://localhost:5174
```

## Atualizar os dados das linhas

O GTFS tem cerca de 150 MB (e 1,7 GB descompactado).

```bash
curl -L -o gtfs.zip https://api.carrismetropolitana.pt/v2/gtfs
unzip gtfs.zip -d gtfs
node scripts/preparar-dados.mjs gtfs
node scripts/preparar-trilhos.mjs
```

## Publicar (Cloudflare Pages)

Ao mudar arquivos do site, aumente `VERSAO` em `sw.js` (ex.: `movase-v2`) para os telemóveis com a app instalada receberem a versão nova.

```bash
npx wrangler pages deploy . --project-name mova-se
```

## Autor

Desenvolvido por Renato Bernardo · [github.com/renatotester](https://github.com/renatotester)

© 2026 Renato Bernardo. Código aberto sob a licença [GNU AGPL-3.0](LICENSE): pode usar, estudar e modificar, desde que publique o seu código com a mesma licença, mesmo quando o oferece como site. Os dados pertencem às suas fontes, citadas acima.

## Demonstração de anúncios locais

Abra `https://mova-se.pages.dev/?demo` para ver como ficariam anúncios de lojas perto das paragens.
As lojas são fictícias (`data/lojas-exemplo.json`) e aparecem sempre marcadas "Patrocinado · exemplo".
Sem `?demo`, o site não mostra nenhum anúncio.

- **No mapa**: um ponto roxo para cada loja.
- **Na paragem**: cartão "Enquanto espera", por baixo das previsões, para lojas a menos de 300 m.
- **Na linha**: "Lojas no percurso", incluindo as que ficam no fim da linha.
- **No autocarro**: "Ao chegar ao destino", para a loja perto da última paragem.

A loja é escolhida pela paragem, não pela localização da pessoa, e os contadores de vistas e toques ficam só no telemóvel.

## Barcos (Transtejo Soflusa)

Ligações Cacilhas, Seixal e Montijo – Cais do Sodré, Barreiro – Terreiro do Paço e Trafaria – Porto Brandão – Belém – Algés.

- **No mapa**: percursos, terminais e barcos. A Transtejo ainda não publica a posição em tempo real, por isso o barco aparece onde deveria estar segundo o horário, e o painel diz isso.
- **No terminal**: próximas partidas por destino, duração da viagem e preço.
- **Na pesquisa**: escreva "cacilhas", "barreiro" ou "barco".

Setúbal – Tróia (Atlantic Ferries) aparece só com o percurso, porque não há horários em dados abertos.

Para atualizar os horários, descarregue o GTFS oficial (https://api.transtejo.pt/files/GTFS.zip ou, se estiver fora do ar, a cópia https://files.mobilitydatabase.org/mdb-2921/latest.zip). Descompacte-o numa pasta e corra:

    node scripts/preparar-barcos.mjs <pasta-do-gtfs>

## Idioma, legenda e fundo do mapa

- **Português e inglês**: o botão EN/PT no topo troca a língua, e a escolha fica guardada. Sem escolha, o app usa português se o telemóvel estiver em português, e inglês nos outros casos. Os textos estão em `EN` e `tr()` (js/app.js) e nos blocos `.txt-pt` e `.txt-en` do "?".
- **Legenda do mapa**: no "?", com os símbolos e as cores.
- **Satélite**: é o fundo padrão (Esri World Imagery), com os nomes das ruas por cima. O botão Mapa/Satélite troca o fundo.
  - Atenção: o uso gratuito destas imagens serve para projetos sem fins comerciais. Antes de vender ou pôr anúncios, é preciso uma conta com chave (Esri Location Platform ou MapTiler).
- **Street View**: as paragens e os terminais têm um botão que abre o local no Google Maps. É só um link, sem chave nem custos.

## Planear viagem (Transitous)

O botão verde ao lado da pesquisa abre "Como chegar":
- origem e destino com sugestões, a sua localização ou um ponto escolhido no mapa;
- partir agora, partir a uma hora ou chegar até uma hora;
- opções com autocarro, metro, comboio, barco e a pé, desenhadas no mapa passo a passo.

As rotas vêm do [Transitous](https://transitous.org), um serviço comunitário e gratuito, com os créditos visíveis no painel e no "?". As regras dele exigem que o projeto seja **de código aberto e sem fins comerciais**. Por isso:
- o planeador fica escondido no modo `?demo` (anúncios);
- se o Mova-se passar a ter anúncios ou clientes pagos, é preciso trocar o planeador por um servidor próprio (MOTIS ou OpenTripPlanner).

## Bugs encontrados testando

| # | O que acontecia | Causa | Correção |
|---|---|---|---|
| 1 | Os horários das paragens apareciam com 3 a 4 horas de diferença | O relógio usava o fuso do computador do teste (Brasil), e não o de Lisboa | Todas as horas são mostradas no fuso `Europe/Lisbon` |
| 2 | Algumas paragens diziam "Não foi possível obter as previsões" | A API responde 404 quando a paragem não tem passagens, e o app tratava isso como falha | 404 passou a significar "sem passagens nas próximas 2 horas" |
| 3 | O planeador de rotas funcionava nos testes automáticos, mas não no telemóvel | Os testes tocavam sempre numa sugestão da lista. Quem escrevia o local e tocava logo em "Procurar" recebia só um aviso | Sem sugestão escolhida, o app usa o primeiro local encontrado; a tecla Enter também procura |
| 4 | Depois de uma atualização, o telemóvel abria a página nova com o código antigo | O service worker respondia primeiro com a cópia guardada | Código e estilos vêm primeiro da rede; a cópia guardada só é usada sem internet |

O bug 3 foi encontrado no telemóvel real: o teste automático confirmava o caminho que eu tinha desenhado, mas não o caminho que as pessoas usam.
