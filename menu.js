// menu.js — cardápio (tela inicial) e a tela de opções de cada jogo.
import { NOMES_NIVEL } from './bots.js';
import { esc, mostrarRegras, desativarMesas } from './comum.js';
import { naipe } from './arte.js';

export const NOMES_JOGO = { truco: 'Truco', cacheta: 'Cacheta', copas: 'Copas', canastra: 'Canastra', domino: 'Dominó', vinteum: '21' };
const SELO = { truco: 'P', cacheta: 'X', copas: 'C', canastra: 'O', domino: 'D', vinteum: 'F' };
const GENTE = { truco: '2 ou 4', cacheta: '2 a 6', copas: '4', canastra: '2 ou 4', domino: '2 a 4', vinteum: '2 a 6' };
// Jogos em que a pessoa escolhe quantos bots entram (até 6 na mesa).
const MESA_LIVRE = ['cacheta', 'vinteum'];
// Jogos com número fixo de lugares: onde fica guardado o formato.
export const FORMATO = { canastra: 'canastraModo', truco: 'trucoModo', domino: 'dominoModo' };
const FORMATOS = [[2, '1 contra 1'], [4, 'Duplas']];
const FORMATOS_DOMINO = [[2, '1 contra 1'], [3, '3, cada um por si'], [4, 'Duplas']];

// Cardápio: a lousa com os jogos.
export function mostrarInicio(raiz, { sala = null, aoEscolher, aoTorneio, aoOnline, aoVoltarSala, aoRanking, aoAparencia }) {
  desativarMesas();
  raiz.innerHTML = `
  <div class="tela menu inicio">
    <div class="fachada">
      <header class="letreiro"><h1>Boteco<br>do 99</h1></header>
      <nav class="lousa" aria-label="Jogos">
        <h2>Cardápio</h2>
        ${Object.entries(NOMES_JOGO)
          .map(([id, n]) => `<button class="prato" data-jogo="${id}">${naipe(SELO[id])}<b>${n}</b><i></i><span>${GENTE[id]}</span></button>`)
          .join('')}
        <button class="prato especial" data-torneio><svg class="np" viewBox="0 0 32 32" aria-hidden="true"><path d="M8 4h16v3h5c0 7-3 11-8 11.500A8 8 0 0 1 18 21v4h5v3H9v-3h5v-4a8 8 0 0 1-3-2.500C6 18 3 14 3 7h5zm0 6H6.200c.3 2.500 1.300 4.200 2.700 5C8.300 13.500 8 12 8 10zm16 0c0 2-.3 3.500-.9 5 1.400-.8 2.400-2.500 2.700-5z"/></svg><b>Torneio</b><i></i><span>4</span></button>
        <p class="legenda">Os números são quantos jogam. Falta gente? Os bots completam.</p>
      </nav>
      <div class="porta">
        ${
          sala
            ? `<button class="botao principal grande" id="voltar-sala">Voltar à sala ${esc(sala.codigo)}</button>`
            : '<button class="botao principal grande" id="online">Jogar com amigos online</button>'
        }
        <div class="linha-botoes">
          <button class="botao" id="ranking">Ranking</button>
          <button class="botao" id="aparencia">Aparência</button>
        </div>
      </div>
    </div>
    <div id="camada"></div>
  </div>`;
  raiz.querySelector('.lousa').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.jogo) aoEscolher(b.dataset.jogo);
    else aoTorneio();
  });
  const ligar = (sel, f) => raiz.querySelector(sel)?.addEventListener('click', () => f());
  ligar('#online', aoOnline);
  ligar('#voltar-sala', aoVoltarSala);
  ligar('#ranking', aoRanking);
  ligar('#aparencia', aoAparencia);
}

// Quantos jogadores no total, conforme o jogo e as opções.
// h = quantas pessoas (no online, quem está na sala).
export function botsDaPartida(cfg, h = cfg.humanos.length) {
  if (MESA_LIVRE.includes(cfg.jogo)) return Math.max(h === 1 ? 1 : 0, Math.min(6 - h, cfg.nBots));
  const total = FORMATO[cfg.jogo] ? cfg[FORMATO[cfg.jogo]] : 4;
  return Math.max(0, total - h);
}

export function totalDeJogadores(cfg, h = cfg.humanos.length) {
  return h + botsDaPartida(cfg, h);
}

export function mostrarMenu(raiz, { config, statsDe, nomesBots, regrasDe, aoJogar, sala = null, aoOnline, aoVoltarSala, aoVoltar }) {
  desativarMesas();
  const cfg = JSON.parse(JSON.stringify(config));
  const seg = (grupo, valores, atual) =>
    `<div class="segmentos" data-grupo="${grupo}">${valores
      .map(([v, r]) => `<button data-v="${v}" class="${String(atual) === String(v) ? 'ativo' : ''}">${r}</button>`)
      .join('')}</div>`;
  const niveis = [
    [1, 'Fácil'],
    [2, 'Médio'],
    [3, 'Difícil'],
  ];
  const pct = (v, p) => (p ? Math.round((100 * v) / p) + '%' : '–');

  const formato = FORMATO[cfg.jogo];
  const maxHumanos = () => (formato ? cfg[formato] : 4);
  const ajustar = () => {
    if (cfg.humanos.length > maxHumanos()) cfg.humanos = cfg.humanos.slice(0, maxHumanos());
    if (MESA_LIVRE.includes(cfg.jogo) && !sala) {
      const h = cfg.humanos.length;
      cfg.nBots = Math.max(h === 1 ? 1 : 0, Math.min(6 - h, cfg.nBots));
    }
    if (cfg.humanos.length === 1 && cfg.humanos[0] === 'Jogador 1') cfg.humanos[0] = 'Você';
  };

  const desenhar = () => {
    ajustar();
    const h = cfg.humanos.length;
    const hEfetivo = sala ? 1 + sala.amigos : h;
    const nBots = botsDaPartida(cfg, hEfetivo);
    const nomes = cfg.humanos
      .map((n, i) => `<input class="campo" data-humano="${i}" maxlength="12" value="${esc(n)}" placeholder="Jogador ${i + 1}">`)
      .join('');
    let botsHtml;
    if (MESA_LIVRE.includes(cfg.jogo)) {
      const ops = [];
      for (let n = hEfetivo === 1 ? 1 : 0; n <= 6 - hEfetivo; n++) ops.push([n, n]);
      botsHtml = seg('nBots', ops, cfg.nBots);
    } else {
      botsHtml = `<div class="info-bots">${nBots ? nBots : 'Nenhum'}</div>`;
    }
    const listaNiveis = !nBots
      ? ''
      : cfg.mesmoNivel
        ? seg('nivelTodos', niveis, cfg.nivelTodos)
        : Array.from({ length: nBots }, (_, i) => `<div class="linha-bot"><span>${esc(nomesBots[i])}</span>${seg('nivel-' + i, niveis, cfg.niveis[i])}</div>`).join('');
    const stats = statsDe(cfg.jogo);
    const pessoas = [];
    for (let n = 1; n <= maxHumanos(); n++) pessoas.push([n, n]);

    raiz.innerHTML = `
    <div class="tela menu">
      <div class="menu-conteudo">
        <header class="cabeca"><button class="icone" id="voltar" aria-label="Voltar ao cardápio">‹</button><h1>${NOMES_JOGO[cfg.jogo]}</h1><button class="icone" id="regras" aria-label="Regras">?</button></header>
        <section class="cartao">
          ${formato ? `<h2>Formato</h2>${seg('formato', cfg.jogo === 'domino' ? FORMATOS_DOMINO : FORMATOS, cfg[formato])}` : ''}
          ${
            sala
              ? ''
              : `<h2>Pessoas</h2>
          ${seg('humanos', pessoas, h)}
          ${h > 1 ? `<div class="nomes">${nomes}</div>` : ''}`
          }
          ${formato && cfg[formato] === 4 && hEfetivo === 2 ? seg('juntos', [['sim', 'Na mesma dupla'], ['nao', 'Uma contra a outra']], cfg.juntos ? 'sim' : 'nao') : ''}
          <h2>Bots</h2>
          ${botsHtml}
          ${nBots > 1 ? `<label class="linha-check"><input type="checkbox" id="mesmo" ${cfg.mesmoNivel ? 'checked' : ''}> Mesmo nível para todos</label>` : ''}
          ${listaNiveis}
          ${cfg.jogo === 'cacheta' ? `<h2>Coringas</h2>${seg('coringas', [['sim', 'Com'], ['nao', 'Sem']], cfg.coringas ? 'sim' : 'nao')}` : ''}
          <h2>Tempo por jogada</h2>
          ${seg('tempo', [[30, '30 segundos'], [0, 'Sem limite']], cfg.tempo)}
          <h2>Velocidade</h2>
          ${seg('velocidade', [['normal', 'Normal'], ['rapida', 'Rápida']], cfg.velocidade)}
        </section>
        ${
          sala
            ? `<div class="aviso-sala"><span>Sala <b>${esc(sala.codigo)}</b> aberta, ${sala.amigos} ${sala.amigos === 1 ? 'amigo' : 'amigos'}</span><button class="botao principal" id="voltar-sala">Voltar à sala</button></div>`
            : `<button class="botao principal grande" id="jogar">Jogar</button>
        <button class="botao" id="online">Jogar online</button>`
        }
        ${
          h === 1 && nBots && !sala
            ? `<section class="cartao stats">
          <h2>Suas partidas contra bots</h2>
          <table class="tabela">
            <tr><th></th><th>Partidas</th><th>Vitórias</th></tr>
            <tr><td>Total</td><td>${stats.partidas}</td><td>${stats.vitorias} (${pct(stats.vitorias, stats.partidas)})</td></tr>
            ${[1, 2, 3]
              .map((n) => {
                const s = stats.porNivel[n] || { p: 0, v: 0 };
                return `<tr><td>${NOMES_NIVEL[n]}</td><td>${s.p}</td><td>${s.v} (${pct(s.v, s.p)})</td></tr>`;
              })
              .join('')}
          </table>
        </section>`
            : ''
        }
      </div>
      <div id="camada"></div>
    </div>`;

    raiz.querySelectorAll('.segmentos').forEach((el) => {
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        const g = el.dataset.grupo;
        const v = b.dataset.v;
        if (g === 'velocidade') cfg.velocidade = v;
        else if (g === 'tempo') cfg.tempo = Number(v);
        else if (g === 'coringas') cfg.coringas = v === 'sim';
        else if (g === 'juntos') cfg.juntos = v === 'sim';
        else if (g === 'formato') cfg[formato] = Number(v);
        else if (g === 'nBots') cfg.nBots = Number(v);
        else if (g === 'nivelTodos') cfg.nivelTodos = Number(v);
        else if (g.startsWith('nivel-')) cfg.niveis[Number(g.slice(6))] = Number(v);
        else if (g === 'humanos') {
          const n = Number(v);
          if (n === 1) cfg.humanos = [cfg.humanos[0] === 'Jogador 1' ? 'Você' : cfg.humanos[0] || 'Você'];
          else {
            const lista = cfg.humanos.slice(0, n);
            if (lista[0] === 'Você') lista[0] = 'Jogador 1';
            while (lista.length < n) lista.push(`Jogador ${lista.length + 1}`);
            cfg.humanos = lista;
          }
        }
        desenhar();
      });
    });
    raiz.querySelectorAll('[data-humano]').forEach((inp) => {
      inp.addEventListener('input', () => {
        cfg.humanos[Number(inp.dataset.humano)] = inp.value;
      });
    });
    const mesmo = raiz.querySelector('#mesmo');
    if (mesmo) {
      mesmo.addEventListener('change', (ev) => {
        cfg.mesmoNivel = ev.target.checked;
        desenhar();
      });
    }
    const ligar = (sel, f) => {
      const el = raiz.querySelector(sel);
      if (el) el.addEventListener('click', f);
    };
    ligar('#voltar', () => aoVoltar(cfg));
    ligar('#jogar', () => aoJogar(cfg));
    ligar('#online', () => aoOnline(cfg));
    ligar('#voltar-sala', () => aoVoltarSala(cfg));
    raiz.querySelector('#regras').addEventListener('click', () => mostrarRegras(raiz.querySelector('#camada'), regrasDe(cfg.jogo)));
  };
  desenhar();
}
