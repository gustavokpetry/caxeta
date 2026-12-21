// ui.js — mesa, animações e interação. Só mostra a mão do jogador humano que
// está "olhando" a tela (viewer); a mão dos bots e dos outros humanos fica oculta.
import { NOME_VALOR, SIMBOLO_NAIPE } from './engine.js';
import { NOMES_NIVEL, organizarMao, jogosFormados, ordenarGrupo } from './bots.js';

const esperar = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const vibrar = (p) => {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch {
    /* sem vibração */
  }
};
// Rotação "aleatória" estável para cada carta no lixo.
const giro = (id, max) => ((((id * 9301 + 49297) % 233280) / 233280) - 0.5) * 2 * max;

export class Cancelada extends Error {
  constructor() {
    super('Partida cancelada');
    this.name = 'Cancelada';
  }
}
export class FimDosHumanos extends Error {
  constructor() {
    super('Todos os humanos foram eliminados');
    this.name = 'FimDosHumanos';
  }
}

export function htmlCarta(c, classes = '', estilo = '') {
  const st = estilo ? ` style="${estilo}"` : '';
  if (c.coringa) {
    return `<div class="carta coringa ${classes}" data-id="${c.id}"${st}><span class="canto">★</span><span class="centro">★</span><span class="faixa">CORINGA</span></div>`;
  }
  const v = NOME_VALOR[c.valor] || c.valor;
  const s = SIMBOLO_NAIPE[c.naipe];
  const cor = c.naipe === 'C' || c.naipe === 'O' ? 'vermelha' : '';
  return `<div class="carta ${cor} ${classes}" data-id="${c.id}"${st}><span class="canto">${v}<br>${s}</span><span class="centro">${s}</span><span class="canto inv">${v}<br>${s}</span></div>`;
}
export const htmlVerso = (classes = '', estilo = '') =>
  `<div class="carta verso ${classes}"${estilo ? ` style="${estilo}"` : ''}></div>`;

const REGRAS = `
<h2>Regras</h2>
<h3>Baralho</h3>
<p>Dois baralhos misturados (cada carta existe em 2 cópias), com ou sem os 4 coringas.</p>
<h3>Objetivo</h3>
<p>Ter 9 cartas formando jogos, como 3 jogos de 3 ou uma sequência de 4 e outra de 5.</p>
<h3>Jogos</h3>
<ul>
<li><b>Trinca:</b> 3 ou 4 cartas do mesmo valor, de naipes diferentes.</li>
<li><b>Sequência:</b> 3 ou mais cartas seguidas do mesmo naipe. Ás baixo (A-2-3) ou alto (Q-K-A); K-A-2 não vale.</li>
<li><b>Coringa:</b> substitui qualquer carta. No máximo 1 por jogo.</li>
</ul>
<h3>Pontos</h3>
<p>Todos começam com 10. Depois de ver as cartas, cada um escolhe ao mesmo tempo:</p>
<ul>
<li><b>Correr:</b> −1 ponto, fica fora da rodada.</li>
<li><b>Jogar e perder:</b> −2 pontos.</li>
<li><b>Jogar e bater:</b> não perde nada.</li>
</ul>
<p>Se só um jogar, ele vence direto. Se todos correrem, todos perdem 1. Com 0 pontos, o jogador é eliminado. O último que sobrar vence.</p>
<h3>Na vez</h3>
<p>Compre do monte ou do lixo. Depois bata (9 cartas em jogos e a que sobra vai pro lixo) ou descarte uma carta.</p>
<h3>Furar a vez</h3>
<p>Se alguém descartar a carta que falta para você bater, aparece <b>Bater!</b> por alguns segundos. Quem tocar primeiro bate, mesmo fora da vez.</p>
<h3>Controles</h3>
<ul>
<li>Arraste as cartas da mão para qualquer posição.</li>
<li>Comprar: toque no monte/lixo ou arraste a carta para a sua mão.</li>
<li>Descartar: arraste a carta até o lixo ou toque duas vezes nela.</li>
<li><b>Organizar</b> junta os jogos (barra colorida embaixo) e os quase prontos.</li>
</ul>`;

export class UI {
  constructor(raiz) {
    this.raiz = raiz;
    this.partida = null;
    this.gesto = null;
    this.reset();
    this.ajustarTamanhos();
    let pedido = 0;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(pedido);
      pedido = requestAnimationFrame(() => {
        this.ajustarTamanhos();
        if (this.partida && !this.gesto) this.render();
      });
    });
    window.addEventListener('pointermove', (ev) => this.aoMover(ev));
    window.addEventListener('pointerup', (ev) => this.aoSoltar(ev, false));
    window.addEventListener('pointercancel', (ev) => this.aoSoltar(ev, true));
  }

  reset() {
    this.modo = 'espera'; // espera | decisao | comprar | descartar
    this.fila = [];
    this.atual = null;
    this.batida = null;
    this.ordens = new Map();
    this.selecionada = null;
    this.nova = null;
    this.insercao = null;
    this.soltoEm = null;
    this.elSolto = null;
    this.furando = new Set();
    this.arrastando = false;
    this.distribuindo = false;
    this.lixoVisivel = [];
    this.historico = [];
  }

  $(s) {
    return this.raiz.querySelector(s);
  }

  // Tamanho das cartas conforme a tela: celular em pé ou deitado, computador ou TV.
  ajustarTamanhos() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const paisagem = W > H;
    const lateral = paisagem ? Math.min(420, Math.max(170, W * 0.2)) : 0;
    const porLargura = (W - lateral - 48) / (paisagem ? 7.4 : 6.7);
    const porAltura = H * (paisagem ? 0.15 : 0.105);
    this.cwBase = Math.round(Math.max(36, Math.min(porLargura, porAltura, 140)));
    document.documentElement.style.setProperty('--cw-base', this.cwBase + 'px');
  }

  // -------------------------------------------------------------------------
  // Menu
  // -------------------------------------------------------------------------
  mostrarMenu({ config, stats, nomesBots, aoJogar }) {
    this.partida = null;
    this.reset();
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
    const limitar = () => {
      const h = cfg.humanos.length;
      const min = h === 1 ? 1 : 0;
      cfg.nBots = Math.max(min, Math.min(6 - h, cfg.nBots));
    };

    const desenhar = () => {
      limitar();
      const h = cfg.humanos.length;
      const minBots = h === 1 ? 1 : 0;
      const maxBots = 6 - h;
      const botsOpcoes = [];
      for (let n = minBots; n <= maxBots; n++) botsOpcoes.push([n, n]);
      const nomes = cfg.humanos
        .map(
          (n, i) =>
            `<input class="campo" data-humano="${i}" maxlength="12" value="${esc(n)}" placeholder="Jogador ${i + 1}">`
        )
        .join('');
      const listaNiveis =
        cfg.nBots === 0
          ? ''
          : cfg.mesmoNivel
            ? seg('nivelTodos', niveis, cfg.nivelTodos)
            : Array.from(
                { length: cfg.nBots },
                (_, i) => `<div class="linha-bot"><span>${esc(nomesBots[i])}</span>${seg('nivel-' + i, niveis, cfg.niveis[i])}</div>`
              ).join('');
      const s1 = h === 1;
      this.raiz.innerHTML = `
      <div class="tela menu">
        <div class="menu-conteudo">
          <div class="logo">
            <div class="logo-cartas">${htmlCarta({ id: -1, valor: 1, naipe: 'C' })}${htmlCarta({ id: -2, coringa: true })}${htmlCarta({ id: -3, valor: 13, naipe: 'E' })}</div>
            <h1>Cacheta</h1>
          </div>
          <section class="cartao">
            <h2>Pessoas</h2>
            ${seg('humanos', [1, 2, 3, 4].map((n) => [n, n]), h)}
            ${h > 1 ? `<div class="nomes">${nomes}</div>` : ''}
            <h2>Bots</h2>
            ${seg('nBots', botsOpcoes, cfg.nBots)}
            ${cfg.nBots ? `<label class="linha-check"><input type="checkbox" id="mesmo" ${cfg.mesmoNivel ? 'checked' : ''}> Mesmo nível para todos</label>` : ''}
            ${listaNiveis}
            <h2>Coringas</h2>
            ${seg('coringas', [['sim', 'Com'], ['nao', 'Sem']], cfg.coringas ? 'sim' : 'nao')}
            <h2>Velocidade</h2>
            ${seg('velocidade', [['normal', 'Normal'], ['rapida', 'Rápida']], cfg.velocidade)}
          </section>
          <button class="botao principal grande" id="jogar">Jogar</button>
          <button class="botao" id="regras">Regras</button>
          ${
            s1
              ? `<section class="cartao stats">
            <h2>Estatísticas</h2>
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

      this.raiz.querySelectorAll('.segmentos').forEach((el) => {
        el.addEventListener('click', (ev) => {
          const b = ev.target.closest('button');
          if (!b) return;
          const g = el.dataset.grupo;
          const v = b.dataset.v;
          if (g === 'velocidade') cfg.velocidade = v;
          else if (g === 'coringas') cfg.coringas = v === 'sim';
          else if (g === 'nBots') cfg.nBots = Number(v);
          else if (g === 'nivelTodos') cfg.nivelTodos = Number(v);
          else if (g.startsWith('nivel-')) cfg.niveis[Number(g.slice(6))] = Number(v);
          else if (g === 'humanos') {
            const n = Number(v);
            if (n === 1) cfg.humanos = [cfg.humanos[0] || 'Você'];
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
      this.raiz.querySelectorAll('[data-humano]').forEach((inp) => {
        inp.addEventListener('input', () => {
          cfg.humanos[Number(inp.dataset.humano)] = inp.value;
        });
      });
      const mesmo = this.$('#mesmo');
      if (mesmo) {
        mesmo.addEventListener('change', (ev) => {
          cfg.mesmoNivel = ev.target.checked;
          desenhar();
        });
      }
      this.$('#jogar').addEventListener('click', () => aoJogar(cfg));
      this.$('#regras').addEventListener('click', () => this.mostrarRegras());
    };
    desenhar();
  }

  mostrarRegras() {
    const camada = this.$('#camada');
    camada.innerHTML = `<div class="modal"><div class="caixa regras">${REGRAS}<button class="botao principal" id="fechar-regras">Fechar</button></div></div>`;
    camada.querySelector('#fechar-regras').addEventListener('click', () => (camada.innerHTML = ''));
  }

  // -------------------------------------------------------------------------
  // Mesa
  // -------------------------------------------------------------------------
  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.reset();
    this.partida = partida;
    this.humanos = humanos;
    this.multi = humanos.length > 1;
    this.viewer = humanos[0];
    this.maoVisivel = !this.multi;
    this.niveis = niveis;
    this.escala = escala;
    this.escalaAnim = Math.max(0.6, escala);
    this.comCoringas = partida.opcoes.coringas !== false;
    this.historico = partida.jogadores.map((p) => [p.pontos]);
    this.raiz.innerHTML = `
    <div class="tela jogo">
      <div class="area" id="area">
        <div class="cantos">
          <button class="icone" id="sair" aria-label="Sair">✕</button>
          <div class="cantos-dir">
            <button class="icone so-retrato" id="abrir-placar" aria-label="Placar">📝</button>
            <button class="icone" id="ver-regras" aria-label="Regras">?</button>
          </div>
        </div>
        <div class="mesa" id="mesa">
          <div class="feltro"></div>
          <div id="assentos"></div>
          <div class="pilhas" id="pilhas"></div>
          <div id="painel" class="painel"></div>
          <div id="toast" class="toast"></div>
        </div>
        <div class="zona-mao" id="zona-mao">
          <div class="eu-nome" id="eu-nome"></div>
          <div class="mao" id="mao"></div>
          <div class="acoes" id="acoes"></div>
        </div>
      </div>
      <aside class="placar" id="placar"></aside>
      <div id="furar" class="furar"></div>
      <div id="voo"></div>
      <div id="capa"></div>
      <div id="camada"></div>
    </div>`;
    this.$('#sair').addEventListener('click', () => {
      if (confirm('Sair da partida?')) {
        this.cancelar();
        aoSair();
      }
    });
    this.$('#ver-regras').addEventListener('click', () => this.mostrarRegras());
    this.$('#abrir-placar').addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.$('#placar').classList.toggle('aberto');
    });
    this.$('#area').addEventListener('click', () => this.$('#placar').classList.remove('aberto'));
    this.$('#area').addEventListener('pointerdown', (ev) => this.aoPressionar(ev));
    this.$('#painel').addEventListener('click', (ev) => {
      const d = ev.target.closest('[data-decisao]');
      if (d && this.modo === 'decisao') this.responder(d.dataset.decisao);
    });
    this.$('#acoes').addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.acao === 'organizar') this.organizar();
      else if (b.dataset.acao === 'descartar' && this.selecionada !== null) this.descartar(this.selecionada);
      else if (b.dataset.acao === 'bater' && this.modo === 'descartar' && this.batida) this.responder({ tipo: 'bater' });
    });
    this.ajustarTamanhos();
    this.render();
  }

  nome(i) {
    return this.partida ? this.partida.jogadores[i].nome : '';
  }

  ehHumano(i) {
    return this.humanos.includes(i);
  }

  visao() {
    const v = this.partida.visaoDe(this.viewer);
    // Mantém a ordem escolhida pelo jogador; carta nova entra onde ele soltou (ou à direita).
    let ordem = this.ordens.get(this.viewer) || [];
    const ids = new Set(v.mao.map((c) => c.id));
    const tinha = ordem.length > 0;
    ordem = ordem.filter((id) => ids.has(id));
    const conhecidas = new Set(ordem);
    for (const c of v.mao) {
      if (conhecidas.has(c.id)) continue;
      if (tinha) {
        const pos = this.insercao !== null ? Math.min(this.insercao, ordem.length) : ordem.length;
        ordem.splice(pos, 0, c.id);
        this.insercao = null;
        this.nova = c.id;
      } else {
        ordem.push(c.id);
      }
    }
    this.ordens.set(this.viewer, ordem);
    if (this.nova !== null && !ids.has(this.nova)) this.nova = null;
    if (this.selecionada !== null && !ids.has(this.selecionada)) this.selecionada = null;
    // O lixo desenhado acompanha os eventos públicos; se divergir, volta ao topo real.
    const topo = this.lixoVisivel[this.lixoVisivel.length - 1];
    if ((topo && topo !== v.lixoTopo) || (!topo && v.lixoTopo)) this.lixoVisivel = v.lixoTopo ? [v.lixoTopo] : [];
    return v;
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.visao();
    this.renderAssentos(v);
    this.renderPilhas(v);
    this.renderPainel(v);
    this.renderZonaMao(v);
    this.renderPlacar(v);
  }

  // Adversários em volta da mesa, em ordem de jogo a partir de quem está olhando.
  renderAssentos(v) {
    const mesa = this.$('#mesa');
    const W = mesa.clientWidth;
    const H = mesa.clientHeight;
    const n = v.jogadores.length;
    const outros = [];
    for (let k = 1; k < n; k++) outros.push((this.viewer + k) % n);
    const cwm = this.cwBase * 0.42;
    const sw = Math.max(this.cwBase * 1.6, 96);
    const sh = cwm * 1.42 + this.cwBase * 0.55;
    const rx = Math.max(10, W / 2 - sw / 2 - 4);
    const ry = Math.max(10, H / 2 - sh / 2 - 4);
    // Arco de lugares a partir do topo da mesa. Em pé (mesa alta), com muita
    // gente, os lugares descem pelas laterais.
    const m = outros.length;
    const emPe = H > W * 1.2;
    const meio = (emPe ? [0, 0, 60, 110, 125, 145] : [0, 0, 70, 110, 110, 110])[m] || 110;
    const angulos = m === 1 ? [90] : outros.map((_, k) => 90 + meio - (k * 2 * meio) / (m - 1));
    this.$('#assentos').innerHTML = outros
      .map((i, k) => {
        const p = v.jogadores[i];
        const a = (angulos[k] * Math.PI) / 180;
        const x = W / 2 + rx * Math.cos(a);
        const y = H / 2 - ry * Math.sin(a);
        const qtd = this.distribuindo ? 0 : p.nCartas;
        const leque = Array.from({ length: qtd }, (_, j) => {
          const m = j - (qtd - 1) / 2;
          return htmlVerso('', `transform: translateX(${m * cwm * 0.2}px) rotate(${m * 5}deg)`);
        }).join('');
        const fora = p.eliminado || p.decisao === 'correr';
        const nivel = this.niveis[i];
        const cls = [fora ? 'fora' : '', v.vez === i && v.fase === 'jogo' ? 'vez' : ''].join(' ');
        return `<div class="assento ${cls}" data-i="${i}" style="left:${x}px;top:${y}px">
          <div class="leque">${leque}</div>
          <div class="placa">${v.dealer === i ? '<span class="dealer">D</span>' : ''}<span class="nome">${esc(p.nome)}</span>${nivel ? `<span class="nivel n${nivel}">${NOMES_NIVEL[nivel]}</span>` : ''}</div>
        </div>`;
      })
      .join('');
  }

  renderPilhas(v) {
    const comprar = this.modo === 'comprar' && this.maoVisivel;
    const tam = v.tamanhoMonte;
    const camadas = tam === 0 ? 0 : Math.min(4, Math.ceil(tam / 15));
    const monte = camadas
      ? Array.from({ length: camadas }, (_, k) => htmlVerso('', `transform: translate(${-k * 1.5}px, ${-k * 1.5}px)`)).join('')
      : '<div class="carta vazia"></div>';
    const lixo = this.lixoVisivel.length
      ? this.lixoVisivel
          .slice(-3)
          .map((c) => htmlCarta(c, '', `transform: rotate(${giro(c.id, 9)}deg)`))
          .join('')
      : '<div class="carta vazia"></div>';
    this.$('#pilhas').innerHTML = `
      <div class="pilha ${comprar ? 'ativa' : ''}" data-pilha="monte"><div class="pilha-cartas">${monte}</div><span class="contador">${tam}</span></div>
      <div class="pilha ${comprar && v.lixoTopo ? 'ativa' : ''} ${this.modo === 'descartar' ? 'destino' : ''}" data-pilha="lixo"><div class="pilha-cartas">${lixo}</div></div>`;
  }

  renderPainel(v) {
    const painel = this.$('#painel');
    if (this.modo !== 'decisao' || !this.maoVisivel) {
      painel.innerHTML = '';
      return;
    }
    const eu = v.jogadores[this.viewer];
    painel.innerHTML = `<div class="painel-decisao">
      <div class="linha-botoes">
        <button class="botao principal grande" data-decisao="jogar">Jogar</button>
        <button class="botao grande" data-decisao="correr">Correr −1</button>
      </div>
      ${eu.pontos <= 1 ? '<small class="aviso">Correr elimina você</small>' : ''}
    </div>`;
  }

  renderZonaMao(v) {
    this.$('#eu-nome').textContent = this.multi && this.maoVisivel ? this.nome(this.viewer) : '';
    const eu = v.jogadores[this.viewer];
    this.$('#zona-mao').classList.toggle('vez', v.vez === this.viewer && v.fase === 'jogo' && this.maoVisivel);
    this.$('#zona-mao').classList.toggle('fora', eu.eliminado || eu.decisao === 'correr');
    const botoes = [];
    if (this.maoVisivel && v.mao.length && !this.distribuindo) {
      botoes.push('<button class="botao pequeno" data-acao="organizar">Organizar</button>');
    }
    if (this.modo === 'descartar' && this.selecionada !== null) {
      botoes.push('<button class="botao pequeno" data-acao="descartar">Descartar</button>');
    }
    if (this.modo === 'descartar' && this.batida) botoes.push('<button class="botao bater" data-acao="bater">Bater!</button>');
    this.$('#acoes').innerHTML = botoes.join('');
    this.renderMao(v);
  }

  renderMao(v = null) {
    if (!this.partida) return;
    if (this.arrastando) return; // redesenha quando o arrasto terminar
    v = v || this.visao();
    const mao = this.$('#mao');
    let html;
    let n;
    if (this.distribuindo) {
      html = '';
      n = 0;
    } else if (!this.maoVisivel) {
      n = v.mao.length;
      html = Array.from({ length: n }, () => htmlVerso()).join('');
    } else {
      const porId = new Map(v.mao.map((c) => [c.id, c]));
      const grupoDe = new Map();
      jogosFormados(v.mao, this.comCoringas).forEach((g, k) => g.forEach((c) => grupoDe.set(c.id, k % 3)));
      const ordem = this.ordens.get(this.viewer) || [];
      n = ordem.length;
      html = ordem
        .map((id) => {
          const cls = [
            grupoDe.has(id) ? `jogo-${grupoDe.get(id)}` : '',
            this.selecionada === id ? 'selecionada' : '',
            this.nova === id ? 'nova' : '',
          ].join(' ');
          return htmlCarta(porId.get(id), cls);
        })
        .join('');
    }
    this.ajustarSobreposicao(mao, n);
    mao.innerHTML = html;
  }

  ajustarSobreposicao(mao, n) {
    const cw = this.cwBase;
    const largura = mao.clientWidth - 8;
    let f = n > 1 ? (largura / cw - 1) / (n - 1) : 1;
    f = Math.max(0.28, Math.min(0.8, f));
    mao.style.setProperty('--sobre', `${(f - 1) * cw}px`);
  }

  // Placar escrito à mão: os valores antigos ficam riscados.
  renderPlacar(v) {
    const linhas = v.jogadores
      .map((p) => {
        const hist = this.historico[p.indice] || [p.pontos];
        const vis = hist.slice(-5);
        const nums = vis
          .map((x, k) => (k < vis.length - 1 ? `<s>${Math.max(0, x)}</s>` : `<b>${Math.max(0, x)}</b>`))
          .join(' ');
        const cls = [
          p.eliminado ? 'eliminado' : '',
          p.decisao === 'correr' ? 'correu' : '',
          v.vez === p.indice && v.fase === 'jogo' ? 'vez' : '',
        ].join(' ');
        const inclina = giro(p.indice * 7 + 3, 1.2);
        return `<div class="linha-placar ${cls}" style="transform: rotate(${inclina}deg)"><span class="nome">${esc(p.nome)}</span><span class="pts">${nums}</span></div>`;
      })
      .join('');
    this.$('#placar').innerHTML = `<div class="papel"><div class="papel-titulo">Placar${v.rodada ? ` <small>rodada ${v.rodada}</small>` : ''}</div>${linhas}</div>`;
  }

  // -------------------------------------------------------------------------
  // Posições na tela (para animações)
  // -------------------------------------------------------------------------
  rectDe(el) {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  rectCentrado(cx, cy, w) {
    return { left: cx - w / 2, top: cy - w * 0.71, width: w, height: w * 1.42 };
  }

  rectPilha(nome) {
    const p = this.$(`[data-pilha="${nome}"]`);
    return p ? this.rectDe(p) : null;
  }

  rectJogador(i) {
    if (i === this.viewer) {
      const r = this.$('#mao').getBoundingClientRect();
      return this.rectCentrado(r.left + r.width / 2, r.bottom - this.cwBase * 0.71 - 4, this.cwBase);
    }
    const l = this.$(`.assento[data-i="${i}"] .leque`);
    if (!l) return null;
    const r = l.getBoundingClientRect();
    return this.rectCentrado(r.left + r.width / 2, r.top + r.height / 2, this.cwBase * 0.42);
  }

  // Uma carta voando de um ponto a outro da mesa.
  voar({ carta = null, de, para, duracao = 420, atraso = 0, giroDe = 0, giroPara = 0 }) {
    const camada = this.$('#voo');
    if (!camada || !de || !para) return Promise.resolve();
    const tmp = document.createElement('div');
    tmp.innerHTML = carta ? htmlCarta(carta, 'voando') : htmlVerso('voando');
    const el = tmp.firstElementChild;
    el.style.setProperty('--cw', de.width + 'px');
    el.style.left = de.left + 'px';
    el.style.top = de.top + 'px';
    camada.appendChild(el);
    const dx = para.left + para.width / 2 - (de.left + de.width / 2);
    const dy = para.top + para.height / 2 - (de.top + de.height / 2);
    const s = para.width / de.width;
    const anim = el.animate(
      [
        { transform: `translate(0px, 0px) rotate(${giroDe}deg) scale(1)` },
        { transform: `translate(${dx}px, ${dy}px) rotate(${giroPara}deg) scale(${s})` },
      ],
      { duration: duracao * this.escalaAnim, delay: atraso, easing: 'cubic-bezier(.25,.8,.35,1)', fill: 'both' }
    );
    return anim.finished.then(
      () => el.remove(),
      () => el.remove()
    );
  }

  toast(texto, ms = 1600) {
    const t = this.$('#toast');
    if (!t) return;
    t.textContent = texto;
    t.classList.remove('mostrar');
    void t.offsetWidth;
    t.classList.add('mostrar');
    clearTimeout(this.tToast);
    this.tToast = setTimeout(() => t.classList.remove('mostrar'), ms);
  }

  // -------------------------------------------------------------------------
  // Arrastar e tocar
  // -------------------------------------------------------------------------
  aoPressionar(ev) {
    if (ev.button > 0 || this.gesto) return;
    const carta = ev.target.closest('#mao .carta:not(.verso)');
    if (carta && this.maoVisivel) {
      this.gesto = { tipo: 'mao', id: Number(carta.dataset.id), el: carta, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, ativo: false };
      return;
    }
    const pilha = ev.target.closest('[data-pilha]');
    if (pilha && this.modo === 'comprar' && this.maoVisivel) {
      const origem = pilha.dataset.pilha;
      if (origem === 'lixo' && !this.lixoVisivel.length) return;
      this.gesto = { tipo: 'pilha', origem, pilha, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, ativo: false };
    }
  }

  aoMover(ev) {
    const g = this.gesto;
    if (!g || ev.pointerId !== g.pid) return;
    const dx = ev.clientX - g.x;
    const dy = ev.clientY - g.y;
    if (!g.ativo) {
      if (Math.hypot(dx, dy) < 7) return;
      if (!this.iniciarArrasto(g)) {
        this.gesto = null;
        return;
      }
    }
    ev.preventDefault();
    g.el.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-12, Math.min(12, dx * 0.04))}deg) scale(1.06)`;
    const sobreLixo = g.tipo === 'mao' && this.modo === 'descartar' && this.dentro(ev, this.rectPilha('lixo'), 24);
    this.$('[data-pilha="lixo"]').classList.toggle('alvo', sobreLixo);
    const zona = this.$('#zona-mao').getBoundingClientRect();
    const sobreMao = ev.clientY > zona.top - this.cwBase * 0.6 && !sobreLixo;
    if (sobreMao) this.posicionarVaga(ev.clientX);
    else if (g.tipo === 'pilha') this.removerVaga();
    g.sobreLixo = sobreLixo;
    g.sobreMao = sobreMao;
  }

  dentro(ev, r, margem = 0) {
    return (
      r &&
      ev.clientX >= r.left - margem &&
      ev.clientX <= r.left + r.width + margem &&
      ev.clientY >= r.top - margem &&
      ev.clientY <= r.top + r.height + margem
    );
  }

  iniciarArrasto(g) {
    const voo = this.$('#voo');
    if (g.tipo === 'mao') {
      const r = g.el.getBoundingClientRect();
      const vaga = document.createElement('div');
      vaga.className = 'vaga';
      g.el.parentNode.insertBefore(vaga, g.el);
      g.el.classList.remove('selecionada');
      g.el.classList.add('arrastada');
      g.el.style.left = r.left + 'px';
      g.el.style.top = r.top + 'px';
      voo.appendChild(g.el);
    } else {
      const v = this.partida.visaoDe(this.viewer);
      const topo = g.pilha.querySelector('.pilha-cartas .carta:last-child');
      if (!topo) return false;
      const r = topo.getBoundingClientRect();
      const tmp = document.createElement('div');
      tmp.innerHTML = g.origem === 'lixo' && v.lixoTopo ? htmlCarta(v.lixoTopo, 'arrastada') : htmlVerso('arrastada');
      g.el = tmp.firstElementChild;
      g.el.style.setProperty('--cw', r.width + 'px');
      g.el.style.left = r.left + 'px';
      g.el.style.top = r.top + 'px';
      voo.appendChild(g.el);
      if (g.origem === 'lixo') topo.style.visibility = 'hidden';
    }
    g.ativo = true;
    this.arrastando = true;
    return true;
  }

  // Contorno pontilhado mostrando onde a carta vai entrar na mão.
  posicionarVaga(x) {
    const mao = this.$('#mao');
    let vaga = mao.querySelector('.vaga');
    const cartas = [...mao.children].filter((k) => !k.classList.contains('vaga'));
    let antes = null;
    for (const c of cartas) {
      const r = c.getBoundingClientRect();
      if (x < r.left + r.width / 2) {
        antes = c;
        break;
      }
    }
    if (vaga && (vaga.nextElementSibling === antes || (!antes && vaga === mao.lastElementChild))) return;
    this.flip(mao, () => {
      if (!vaga) {
        vaga = document.createElement('div');
        vaga.className = 'vaga';
        this.ajustarSobreposicao(mao, cartas.length + 1);
      }
      mao.insertBefore(vaga, antes);
    });
  }

  removerVaga() {
    const mao = this.$('#mao');
    const vaga = mao.querySelector('.vaga');
    if (!vaga) return;
    this.flip(mao, () => {
      vaga.remove();
      this.ajustarSobreposicao(mao, mao.children.length);
    });
  }

  indiceDaVaga() {
    const mao = this.$('#mao');
    const filhos = [...mao.children];
    const i = filhos.findIndex((k) => k.classList.contains('vaga'));
    return i < 0 ? null : i;
  }

  // Anima os irmãos para as novas posições (FLIP).
  flip(container, mudar, duracao = 170) {
    const antes = new Map();
    for (const k of container.children) antes.set(k, k.getBoundingClientRect().left);
    mudar();
    for (const k of container.children) {
      const a = antes.get(k);
      if (a === undefined) continue;
      const d = a - k.getBoundingClientRect().left;
      if (Math.abs(d) > 0.5) k.animate([{ translate: `${d}px 0` }, { translate: '0 0' }], { duration: duracao, easing: 'ease-out' });
    }
  }

  aoSoltar(ev, cancelado) {
    const g = this.gesto;
    if (!g || ev.pointerId !== g.pid) return;
    this.gesto = null;
    if (!g.ativo) {
      if (cancelado) return;
      if (g.tipo === 'mao') this.tocarCarta(g.id);
      else this.comprar(g.origem);
      return;
    }
    this.arrastando = false;
    const lixo = this.$('[data-pilha="lixo"]');
    if (lixo) lixo.classList.remove('alvo');

    if (g.tipo === 'mao') {
      if (!cancelado && g.sobreLixo && this.modo === 'descartar') {
        this.elSolto = g.el;
        this.removerVaga();
        this.descartar(g.id);
        return;
      }
      const idx = this.indiceDaVaga();
      const de = this.rectDe(g.el);
      g.el.remove();
      const ordem = (this.ordens.get(this.viewer) || []).filter((x) => x !== g.id);
      ordem.splice(idx === null ? ordem.length : idx, 0, g.id);
      this.ordens.set(this.viewer, ordem);
      this.render();
      const novo = this.$(`#mao .carta[data-id="${g.id}"]`);
      if (novo) {
        const r = novo.getBoundingClientRect();
        novo.animate(
          [{ translate: `${de.left - r.left}px ${de.top - r.top}px` }, { translate: '0 0' }],
          { duration: 180, easing: 'ease-out' }
        );
      }
      return;
    }

    // Arrastou do monte/lixo
    if (!cancelado && g.sobreMao && this.modo === 'comprar') {
      this.insercao = this.indiceDaVaga();
      this.elSolto = g.el;
      this.removerVagaSemAnimar();
      this.comprar(g.origem);
      return;
    }
    const volta = this.rectPilha(g.origem);
    const de = this.rectDe(g.el);
    g.el.remove();
    this.removerVaga();
    this.voar({ carta: g.origem === 'lixo' ? this.partida.visaoDe(this.viewer).lixoTopo : null, de, para: volta, duracao: 200 }).then(
      () => this.render()
    );
  }

  removerVagaSemAnimar() {
    const vaga = this.$('#mao .vaga');
    if (vaga) vaga.remove();
  }

  tocarCarta(id) {
    if (this.modo === 'descartar' && this.selecionada === id) {
      this.descartar(id);
      return;
    }
    this.selecionada = this.selecionada === id ? null : id;
    this.renderZonaMao(this.visao());
  }

  organizar() {
    const mao = this.$('#mao');
    const antes = new Map([...mao.querySelectorAll('.carta')].map((el) => [el.dataset.id, el.getBoundingClientRect()]));
    this.ordens.set(this.viewer, organizarMao(this.visao().mao, this.comCoringas).map((c) => c.id));
    this.renderZonaMao(this.visao());
    for (const el of mao.querySelectorAll('.carta')) {
      const a = antes.get(el.dataset.id);
      if (!a) continue;
      const r = el.getBoundingClientRect();
      el.animate([{ translate: `${a.left - r.left}px ${a.top - r.top}px` }, { translate: '0 0' }], {
        duration: 260,
        easing: 'cubic-bezier(.3,.8,.3,1)',
      });
    }
  }

  comprar(origem) {
    if (this.modo !== 'comprar') return;
    if (origem === 'lixo' && !this.partida.visaoDe(this.viewer).lixoTopo) return;
    this.responder(origem);
  }

  descartar(id) {
    if (this.modo !== 'descartar') {
      if (this.elSolto) {
        this.elSolto.remove();
        this.elSolto = null;
      }
      this.render();
      return;
    }
    this.nova = null;
    this.responder({ tipo: 'descartar', cartaId: id });
  }

  // -------------------------------------------------------------------------
  // Jogadores humanos (mesma interface dos bots). Vários humanos no mesmo
  // aparelho: cada um vê a própria mão só depois de tocar em "Ver cartas".
  // -------------------------------------------------------------------------
  criarAgenteHumano(indice) {
    return {
      decidirJogarOuCorrer: () => this.pedir(indice, 'decisao'),
      escolherCompra: () => this.pedir(indice, 'comprar'),
      escolherDescarte: (v) => this.pedir(indice, 'descartar', v.batida),
      quererFurar: (v, sinal) => this.pedirFurar(indice, v, sinal),
    };
  }

  pedir(jogador, modo, batida = null) {
    return new Promise((resolve, reject) => {
      this.fila.push({ jogador, modo, batida, resolve, reject });
      this.proximoPedido();
    });
  }

  proximoPedido() {
    if (this.atual || !this.fila.length || !this.partida) return;
    const r = this.fila.shift();
    this.atual = r;
    if (this.multi && (this.viewer !== r.jogador || !this.maoVisivel)) {
      if (this.viewer !== r.jogador) {
        this.viewer = r.jogador;
        this.selecionada = null;
        this.nova = null;
      }
      this.maoVisivel = false;
      this.render();
      this.mostrarCapa(r.jogador).then(() => {
        if (this.atual !== r) return;
        this.maoVisivel = true;
        this.iniciarPedido(r);
      });
    } else {
      this.iniciarPedido(r);
    }
  }

  iniciarPedido(r) {
    this.modo = r.modo;
    this.batida = r.batida;
    this.selecionada = null;
    if (r.batida) vibrar(80);
    this.render();
  }

  responder(valor) {
    const r = this.atual;
    if (!r) return;
    this.atual = null;
    this.modo = 'espera';
    this.batida = null;
    this.selecionada = null;
    if (this.multi && r.modo !== 'comprar') this.maoVisivel = false;
    r.resolve(valor);
    this.render();
    this.proximoPedido();
  }

  mostrarCapa(jogador) {
    const capa = this.$('#capa');
    capa.innerHTML = `<div class="capa"><div class="capa-nome">${esc(this.nome(jogador))}</div><button class="botao principal grande">Ver cartas</button></div>`;
    return new Promise((resolve) => {
      capa.querySelector('button').addEventListener('click', () => {
        capa.innerHTML = '';
        resolve();
      });
    });
  }

  pedirFurar(jogador, v, sinal) {
    return new Promise((resolve) => {
      const area = this.$('#furar');
      if (!area) {
        resolve(false);
        return;
      }
      const caixa = document.createElement('div');
      caixa.className = 'furar-caixa';
      caixa.innerHTML = `
        ${this.multi ? `<div class="furar-nome">${esc(this.nome(jogador))}</div>` : ''}
        ${htmlCarta(v.cartaFurar)}
        <button class="botao bater grande">Bater!</button>
        <div class="barra"><div class="barra-fill" style="animation-duration:${v.janelaMs}ms"></div></div>`;
      area.appendChild(caixa);
      let feito = false;
      const terminar = (valor) => {
        if (feito) return;
        feito = true;
        caixa.remove();
        this.furando.delete(terminar);
        resolve(valor);
      };
      this.furando.add(terminar);
      caixa.querySelector('button').addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        terminar(true);
      });
      if (sinal) sinal.addEventListener('abort', () => terminar(false), { once: true });
      vibrar([60, 40, 60]);
    });
  }

  cancelar() {
    const pendentes = [this.atual, ...this.fila].filter(Boolean);
    this.atual = null;
    this.fila = [];
    for (const t of [...this.furando]) t(false);
    this.partida = null;
    for (const p of pendentes) p.reject(new Cancelada());
  }

  // -------------------------------------------------------------------------
  // Eventos do motor (com animações)
  // -------------------------------------------------------------------------
  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    switch (e.tipo) {
      case 'rodadaInicio':
        this.ordens = new Map();
        this.nova = null;
        this.selecionada = null;
        this.insercao = null;
        this.lixoVisivel = [];
        await this.animarDistribuicao(e);
        break;
      case 'decisoes': {
        this.render();
        const jogam = Object.keys(e.decisoes).filter((i) => e.decisoes[i] === 'jogar').map(Number);
        if (jogam.length === 0) this.toast('Todos correram');
        else if (jogam.length === 1) this.toast(`Só ${this.nome(jogam[0])} jogou`);
        await t(900);
        break;
      }
      case 'compra':
        await this.animarCompra(e);
        break;
      case 'descarte':
        await this.animarDescarte(e);
        if (!this.ehHumano(e.jogador)) await t(250);
        break;
      case 'monteReembaralhado':
        await this.animarReembaralho();
        break;
      case 'bateu':
        await this.animarBatida(e);
        break;
      case 'rodadaFim':
        for (const p of partida.jogadores) {
          const h = this.historico[p.indice];
          if (h[h.length - 1] !== p.pontos) h.push(p.pontos);
        }
        this.modo = 'espera';
        this.render();
        await this.mostrarResumo(e, partida);
        if (this.humanos.every((i) => partida.jogadores[i].eliminado) && partida.ativos().length > 1) {
          throw new FimDosHumanos();
        }
        break;
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
  }

  async animarDistribuicao(e) {
    this.distribuindo = true;
    this.render();
    const n = this.partida.jogadores.length;
    const ordem = [];
    for (let k = 1; k <= n; k++) {
      const i = (e.dealer + k) % n;
      if (e.participantes.includes(i)) ordem.push(i);
    }
    const origem = this.rectPilha('monte');
    const destinos = new Map(ordem.map((i) => [i, this.rectJogador(i)]));
    const voos = [];
    let atraso = 0;
    const passo = 32 * this.escalaAnim;
    for (let k = 0; k < this.partida.opcoes.cartasPorJogador; k++) {
      for (const i of ordem) {
        voos.push(this.voar({ de: origem, para: destinos.get(i), duracao: 300, atraso }));
        atraso += passo;
      }
    }
    await Promise.all(voos);
    this.distribuindo = false;
    this.render();
    const mao = this.$('#mao');
    if (mao) {
      [...mao.children].forEach((el, k) =>
        el.animate([{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], {
          duration: 220,
          delay: k * 25,
          fill: 'backwards',
        })
      );
    }
  }

  async animarCompra(e) {
    const i = e.jogador;
    const deLixo = e.origem === 'lixo';
    if (i === this.viewer && this.maoVisivel) {
      const origem = this.elSolto ? this.rectDe(this.elSolto) : this.rectPilha(e.origem);
      if (this.elSolto) {
        this.elSolto.remove();
        this.elSolto = null;
      }
      if (deLixo) this.lixoVisivel.pop();
      this.render();
      const el = this.$(`#mao .carta[data-id="${this.nova}"]`);
      if (el) {
        const carta = this.partida.visaoDe(this.viewer).mao.find((c) => c.id === this.nova);
        el.style.visibility = 'hidden';
        await this.voar({ carta, de: origem, para: this.rectDe(el), duracao: 360 });
        el.style.visibility = '';
      }
      return;
    }
    const origem = this.rectPilha(e.origem);
    if (deLixo) this.lixoVisivel.pop();
    this.renderPilhas(this.partida.visaoDe(this.viewer));
    await this.voar({ carta: deLixo ? e.carta : null, de: origem, para: this.rectJogador(i), duracao: 520 });
    this.render();
  }

  async animarDescarte(e) {
    const i = e.jogador;
    let de = null;
    if (i === this.viewer) {
      if (this.elSolto) {
        de = this.rectDe(this.elSolto);
        this.elSolto.remove();
        this.elSolto = null;
      } else {
        const el = this.$(`#mao .carta[data-id="${e.carta.id}"]`);
        if (el) {
          de = this.rectDe(el);
          el.style.visibility = 'hidden';
        }
      }
    }
    if (!de) de = this.rectJogador(i);
    if (i !== this.viewer) this.renderAssentosApos();
    await this.voar({ carta: e.carta, de, para: this.rectPilha('lixo'), duracao: 460, giroPara: giro(e.carta.id, 9) });
    this.lixoVisivel.push(e.carta);
    this.render();
  }

  // Atualiza só a quantidade de cartas no leque de quem descartou.
  renderAssentosApos() {
    this.renderAssentos(this.partida.visaoDe(this.viewer));
  }

  async animarReembaralho() {
    const de = this.rectPilha('lixo');
    const para = this.rectPilha('monte');
    this.lixoVisivel = this.lixoVisivel.slice(-1);
    const voos = [];
    for (let k = 0; k < 5; k++) voos.push(this.voar({ de, para, duracao: 380, atraso: k * 70 }));
    this.toast('Lixo embaralhado no monte');
    await Promise.all(voos);
    this.render();
  }

  async animarBatida(e) {
    if (e.furou) {
      const de = this.rectPilha('lixo');
      this.lixoVisivel.pop();
      this.renderPilhas(this.partida.visaoDe(this.viewer));
      await this.voar({ carta: e.carta, de, para: this.rectJogador(e.jogador), duracao: 260 });
    }
    for (const fim of [...this.furando]) fim(false);
    this.render();
    const assento = this.$(`.assento[data-i="${e.jogador}"]`);
    if (assento) assento.classList.add('bateu');
    this.toast(e.furou ? `${this.nome(e.jogador)} furou e bateu!` : `${this.nome(e.jogador)} bateu!`, 1400);
    await esperar(1200);
  }

  mostrarResumo(e, partida) {
    const nomeV = e.vencedor !== null ? this.nome(e.vencedor) : '';
    let titulo;
    if (e.motivo === 'bateu') titulo = `${nomeV} bateu`;
    else if (e.motivo === 'furou') titulo = `${nomeV} furou a vez e bateu`;
    else if (e.motivo === 'unicoJogando') titulo = `Só ${nomeV} jogou`;
    else if (e.motivo === 'todosCorreram') titulo = 'Todos correram';
    else titulo = 'As cartas acabaram';
    const jogos = e.jogos
      ? `<div class="jogos-batida">${e.jogos
          .map((j) => `<div class="jogo-mini">${ordenarGrupo(j).map((c) => htmlCarta(c, 'mini')).join('')}</div>`)
          .join('')}</div>`
      : '';
    const linhas = Object.keys(e.perdas)
      .map(Number)
      .map((i) => {
        const perda = e.perdas[i];
        const elim = e.eliminados.includes(i);
        return `<tr class="${this.ehHumano(i) ? 'voce' : ''}"><td>${esc(this.nome(i))}</td><td class="${perda ? 'perda' : ''}">${perda ? '−' + perda : '—'}</td><td><b>${Math.max(0, e.pontos[i])}</b>${elim ? ' <span class="tag-elim">fora</span>' : ''}</td></tr>`;
      })
      .join('');
    const acabou =
      partida.ativos().length <= 1 || this.humanos.every((i) => partida.jogadores[i].eliminado);
    const camada = this.$('#camada');
    camada.innerHTML = `<div class="modal"><div class="caixa resumo">
      <h2>${esc(titulo)}</h2>
      ${jogos}
      <table class="tabela">${linhas}</table>
      <button class="botao principal grande" id="continuar">${acabou ? 'Resultado' : 'Próxima rodada'}</button>
    </div></div>`;
    return new Promise((resolve) => {
      camada.querySelector('#continuar').addEventListener('click', () => {
        camada.innerHTML = '';
        resolve();
      });
    });
  }

  mostrarFim({ partida, vencedores, stats }) {
    const nomes = (lista) => lista.map((i) => esc(partida.jogadores[i].nome)).join(' e ');
    let titulo;
    let classe = '';
    if (!this.multi) {
      const h = this.humanos[0];
      if (vencedores && vencedores.includes(h)) {
        titulo = vencedores.length === 1 ? '🏆 Você venceu!' : 'Empate!';
        classe = 'vitoria';
      } else titulo = 'Você foi eliminado';
    } else if (vencedores && vencedores.length) {
      titulo = vencedores.length === 1 ? `🏆 ${nomes(vencedores)} venceu!` : `Empate: ${nomes(vencedores)}`;
      classe = vencedores.some((i) => this.ehHumano(i)) ? 'vitoria' : '';
    } else {
      titulo = 'Os bots venceram';
    }
    const placar = partida.jogadores
      .slice()
      .sort((a, b) => b.pontos - a.pontos)
      .map(
        (p) =>
          `<tr class="${this.ehHumano(p.indice) ? 'voce' : ''}"><td>${esc(p.nome)}</td><td>${p.pontos <= 0 ? 'eliminado' : p.pontos + ' pts'}</td></tr>`
      )
      .join('');
    const camada = this.$('#camada');
    camada.innerHTML = `<div class="modal"><div class="caixa fim ${classe}">
      <h2>${titulo}</h2>
      <table class="tabela">${placar}</table>
      ${stats ? `<p class="pequeno">Partidas: ${stats.partidas} · Vitórias: ${stats.vitorias}</p>` : ''}
      <div class="linha-botoes">
        <button class="botao principal" id="novamente">Jogar de novo</button>
        <button class="botao" id="menu">Menu</button>
      </div>
    </div></div>`;
    this.partida = null;
    return new Promise((resolve) => {
      camada.querySelector('#novamente').addEventListener('click', () => resolve('novamente'));
      camada.querySelector('#menu').addEventListener('click', () => resolve('menu'));
    });
  }
}
