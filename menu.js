// menu.js — tela inicial: escolha do jogo e das opções.
import { NOMES_NIVEL } from './bots.js';
import { htmlCarta, esc, mostrarRegras, desativarMesas } from './comum.js';

const NOMES_JOGO = { cacheta: 'Cacheta', copas: 'Copas', canastra: 'Canastra' };

// Quantos jogadores no total, conforme o jogo e as opções.
// h = quantas pessoas (no online, quem está na sala).
export function botsDaPartida(cfg, h = cfg.humanos.length) {
  if (cfg.jogo === 'cacheta') return Math.max(h === 1 ? 1 : 0, Math.min(6 - h, cfg.nBots));
  const total = cfg.jogo === 'copas' ? 4 : cfg.canastraModo === 2 ? 2 : 4;
  return Math.max(0, total - h);
}

export function totalDeJogadores(cfg, h = cfg.humanos.length) {
  return h + botsDaPartida(cfg, h);
}

export function mostrarMenu(raiz, { config, statsDe, nomesBots, regrasDe, aoJogar, sala = null, aoOnline, aoVoltarSala }) {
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

  const maxHumanos = () => (cfg.jogo === 'canastra' ? (cfg.canastraModo === 2 ? 2 : 4) : 4);
  const ajustar = () => {
    if (cfg.humanos.length > maxHumanos()) cfg.humanos = cfg.humanos.slice(0, maxHumanos());
    if (cfg.jogo === 'cacheta' && !sala) {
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
    if (cfg.jogo === 'cacheta') {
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
        <div class="logo">
          <div class="logo-cartas">${htmlCarta({ id: -1, valor: 1, naipe: 'C' })}${htmlCarta({ id: -2, coringa: true })}${htmlCarta({ id: -3, valor: 13, naipe: 'E' })}</div>
          <h1>${NOMES_JOGO[cfg.jogo]}</h1>
        </div>
        ${seg('jogo', Object.entries(NOMES_JOGO), cfg.jogo)}
        <section class="cartao">
          ${cfg.jogo === 'canastra' ? `<h2>Formato</h2>${seg('canastraModo', [[2, '1 contra 1'], [4, 'Duplas']], cfg.canastraModo)}` : ''}
          ${
            sala
              ? ''
              : `<h2>Pessoas</h2>
          ${seg('humanos', pessoas, h)}
          ${h > 1 ? `<div class="nomes">${nomes}</div>` : ''}`
          }
          ${cfg.jogo === 'canastra' && cfg.canastraModo === 4 && hEfetivo === 2 ? seg('juntos', [['sim', 'Na mesma dupla'], ['nao', 'Uma contra a outra']], cfg.juntos ? 'sim' : 'nao') : ''}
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
            ? `<div class="aviso-sala"><span>Sala <b>${esc(sala.codigo)}</b> aberta · ${sala.amigos} ${sala.amigos === 1 ? 'amigo' : 'amigos'}</span><button class="botao principal" id="voltar-sala">Voltar à sala</button></div>`
            : `<button class="botao principal grande" id="jogar">Jogar</button>
        <button class="botao" id="online">Jogar online</button>`
        }
        <button class="botao" id="regras">Regras</button>
        ${
          h === 1 && nBots && !sala
            ? `<section class="cartao stats">
          <h2>Estatísticas · ${NOMES_JOGO[cfg.jogo]}</h2>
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
        if (g === 'jogo') cfg.jogo = v;
        else if (g === 'velocidade') cfg.velocidade = v;
        else if (g === 'tempo') cfg.tempo = Number(v);
        else if (g === 'coringas') cfg.coringas = v === 'sim';
        else if (g === 'juntos') cfg.juntos = v === 'sim';
        else if (g === 'canastraModo') cfg.canastraModo = Number(v);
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
    ligar('#jogar', () => aoJogar(cfg));
    ligar('#online', () => aoOnline(cfg));
    ligar('#voltar-sala', () => aoVoltarSala(cfg));
    raiz.querySelector('#regras').addEventListener('click', () => mostrarRegras(raiz.querySelector('#camada'), regrasDe(cfg.jogo)));
  };
  desenhar();
}
