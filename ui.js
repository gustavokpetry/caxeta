// ui.js — desenha a mesa e repassa as ações do jogador humano ao motor.
// A interface só lê a visão do jogador 0 (você); nunca a mão dos bots.
import { nomeCarta, NOME_VALOR, SIMBOLO_NAIPE } from './engine.js';
import { NOMES_NIVEL, organizarMao, jogosFormados, ordenarGrupo } from './bots.js';

const esperar = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const vibrar = (p) => {
  try {
    navigator.vibrate && navigator.vibrate(p);
  } catch {
    /* sem vibração */
  }
};

export class Cancelada extends Error {
  constructor() {
    super('Partida cancelada');
    this.name = 'Cancelada';
  }
}
export class HumanoEliminado extends Error {
  constructor() {
    super('Você foi eliminado');
    this.name = 'HumanoEliminado';
  }
}

export function htmlCarta(c, classes = '') {
  if (c.coringa) {
    return `<div class="carta coringa ${classes}" data-id="${c.id}"><span class="canto">★</span><span class="centro">★</span><span class="faixa">CORINGA</span></div>`;
  }
  const v = NOME_VALOR[c.valor] || c.valor;
  const s = SIMBOLO_NAIPE[c.naipe];
  const cor = c.naipe === 'C' || c.naipe === 'O' ? 'vermelha' : '';
  return `<div class="carta ${cor} ${classes}" data-id="${c.id}"><span class="canto">${v}<br>${s}</span><span class="centro">${s}</span><span class="canto inv">${v}<br>${s}</span></div>`;
}
const htmlVerso = (classes = '') => `<div class="carta verso ${classes}"></div>`;

const REGRAS = `
<h2>Regras da Cacheta</h2>
<h3>Baralho</h3>
<p>Dois baralhos misturados (cada carta existe em 2 cópias) mais 4 coringas: 108 cartas.</p>
<h3>Objetivo</h3>
<p>Formar jogos com 9 cartas da mão, por exemplo 3 jogos de 3, ou uma sequência de 4 com outra de 5.</p>
<h3>Jogos</h3>
<ul>
<li><b>Trinca:</b> 3 ou 4 cartas do mesmo valor, todas de naipes diferentes.</li>
<li><b>Sequência:</b> 3 ou mais cartas seguidas do mesmo naipe. O Ás pode ser baixo (A-2-3) ou alto (Q-K-A), mas a sequência não dá a volta (K-A-2 não vale).</li>
<li><b>Coringa:</b> substitui qualquer carta. No máximo 1 coringa por jogo.</li>
</ul>
<h3>Pontos</h3>
<p>Todos começam com 10 pontos. Depois de ver suas 9 cartas, cada jogador decide, sem saber a escolha dos outros:</p>
<ul>
<li><b>Correr:</b> perde 1 ponto e fica fora da rodada.</li>
<li><b>Jogar e perder:</b> perde 2 pontos.</li>
<li><b>Jogar e bater:</b> não perde nada.</li>
</ul>
<p>Se só um jogador decidir jogar, ele vence a rodada direto. Se todos correrem, todos perdem 1 ponto e as cartas são distribuídas de novo. Quem chega a 0 pontos é eliminado; o último que sobrar vence.</p>
<h3>Na sua vez</h3>
<ol>
<li>Compre uma carta do <b>monte</b> ou a do topo do <b>lixo</b>.</li>
<li><b>Bata</b>, se 9 das suas 10 cartas formarem jogos (a que sobra é descartada), ou <b>descarte</b> uma carta.</li>
</ol>
<p>Se o monte acabar, o lixo (menos a carta do topo) é embaralhado e vira o novo monte.</p>
<h3>Furar a vez</h3>
<p>Se alguém descartar a carta que falta para você bater, aparece o botão <b>Bater!</b> por alguns segundos. Quem tocar primeiro pega a carta e bate, mesmo fora da vez. Só vale para bater.</p>
<h3>Controles</h3>
<ul>
<li>Arraste as cartas para reordenar a mão.</li>
<li>Para descartar: toque na carta e depois em <b>Descartar</b>, toque duas vezes nela, ou arraste-a para cima.</li>
<li><b>Organizar</b> agrupa os jogos prontos (destacados por cores) e os quase prontos.</li>
</ul>`;

export class UI {
  constructor(raiz) {
    this.raiz = raiz;
    this.partida = null;
    this.reset();
  }

  reset() {
    this.modo = 'espera'; // espera | decisao | comprar | descartar
    this.pendente = null;
    this.batida = null;
    this.ordem = [];
    this.selecionada = null;
    this.nova = null;
    this.msg = '';
    this.flash = null;
    this.furar = null;
    this.arrastando = false;
    this.maoSuja = false;
  }

  // -------------------------------------------------------------------------
  // Menu
  // -------------------------------------------------------------------------
  mostrarMenu({ config, stats, aoJogar }) {
    this.partida = null;
    this.reset();
    const cfg = JSON.parse(JSON.stringify(config));
    const segmento = (grupo, valores, atual) =>
      `<div class="segmentos" data-grupo="${grupo}">${valores
        .map(([v, rotulo]) => `<button data-v="${v}" class="${String(atual) === String(v) ? 'ativo' : ''}">${rotulo}</button>`)
        .join('')}</div>`;
    const niveis = [
      [1, 'Fácil'],
      [2, 'Médio'],
      [3, 'Difícil'],
    ];
    const pct = (v, p) => (p ? Math.round((100 * v) / p) + '%' : '–');

    const desenhar = () => {
      const listaNiveis = cfg.mesmoNivel
        ? segmento('nivelTodos', niveis, cfg.nivelTodos)
        : Array.from(
            { length: cfg.nBots },
            (_, i) => `<div class="linha-bot"><span>Bot ${i + 1}</span>${segmento('nivel-' + i, niveis, cfg.niveis[i])}</div>`
          ).join('');
      this.raiz.innerHTML = `
      <div class="tela menu">
        <div class="logo">
          <div class="logo-cartas">${htmlCarta({ id: -1, valor: 1, naipe: 'C' })}${htmlCarta({ id: -2, coringa: true })}${htmlCarta({ id: -3, valor: 13, naipe: 'E' })}</div>
          <h1>Cacheta</h1>
        </div>
        <section class="cartao">
          <h2>Quantidade de bots</h2>
          ${segmento('nBots', [1, 2, 3, 4, 5].map((n) => [n, n]), cfg.nBots)}
          <h2>Nível</h2>
          <label class="linha-check"><input type="checkbox" id="mesmo" ${cfg.mesmoNivel ? 'checked' : ''}> Mesmo nível para todos</label>
          ${listaNiveis}
          <h2>Velocidade dos bots</h2>
          ${segmento('velocidade', [['normal', 'Normal'], ['rapida', 'Rápida']], cfg.velocidade)}
        </section>
        <button class="botao principal grande" id="jogar">Jogar</button>
        <button class="botao" id="regras">Regras</button>
        <section class="cartao stats">
          <h2>Estatísticas</h2>
          <p>Partidas: <b>${stats.partidas}</b> · Vitórias: <b>${stats.vitorias}</b> (${pct(stats.vitorias, stats.partidas)})${stats.empates ? ` · Empates: ${stats.empates}` : ''}</p>
          <table class="tabela">
            <tr><th>Bot mais forte</th><th>Partidas</th><th>Vitórias</th></tr>
            ${[1, 2, 3]
              .map((n) => {
                const s = stats.porNivel[n] || { p: 0, v: 0 };
                return `<tr><td>${NOMES_NIVEL[n]}</td><td>${s.p}</td><td>${s.v} (${pct(s.v, s.p)})</td></tr>`;
              })
              .join('')}
          </table>
        </section>
        <div id="camada"></div>
      </div>`;

      this.raiz.querySelectorAll('.segmentos').forEach((seg) => {
        seg.addEventListener('click', (ev) => {
          const b = ev.target.closest('button');
          if (!b) return;
          const g = seg.dataset.grupo;
          const v = b.dataset.v;
          if (g === 'velocidade') cfg.velocidade = v;
          else if (g === 'nBots') cfg.nBots = Number(v);
          else if (g === 'nivelTodos') cfg.nivelTodos = Number(v);
          else if (g.startsWith('nivel-')) cfg.niveis[Number(g.slice(6))] = Number(v);
          desenhar();
        });
      });
      this.raiz.querySelector('#mesmo').addEventListener('change', (ev) => {
        cfg.mesmoNivel = ev.target.checked;
        desenhar();
      });
      this.raiz.querySelector('#jogar').addEventListener('click', () => aoJogar(cfg));
      this.raiz.querySelector('#regras').addEventListener('click', () => this.mostrarRegras());
    };
    desenhar();
  }

  mostrarRegras() {
    const camada = this.raiz.querySelector('#camada');
    camada.innerHTML = `<div class="modal"><div class="caixa regras">${REGRAS}<button class="botao principal" id="fechar-regras">Fechar</button></div></div>`;
    camada.querySelector('#fechar-regras').addEventListener('click', () => (camada.innerHTML = ''));
  }

  // -------------------------------------------------------------------------
  // Mesa
  // -------------------------------------------------------------------------
  iniciarMesa(partida, { niveis, escala, aoSair }) {
    this.reset();
    this.partida = partida;
    this.niveis = niveis;
    this.escala = escala;
    this.msg = 'Embaralhando…';
    this.raiz.innerHTML = `
    <div class="tela mesa">
      <header class="topo">
        <button class="icone" id="sair" aria-label="Sair da partida">✕</button>
        <span id="titulo"></span>
        <button class="icone" id="ver-regras" aria-label="Regras">?</button>
      </header>
      <section id="bots" class="bots"></section>
      <section id="centro" class="centro"></section>
      <div id="mensagem" class="mensagem"></div>
      <section id="eu" class="eu">
        <div id="eu-info" class="eu-info"></div>
        <div id="acoes" class="acoes"></div>
        <div id="mao" class="mao"></div>
      </section>
      <div id="furar"></div>
      <div id="camada"></div>
    </div>`;
    const $ = (s) => this.raiz.querySelector(s);
    $('#sair').addEventListener('click', () => {
      if (confirm('Sair da partida? Ela não conta nas estatísticas.')) {
        this.cancelar();
        aoSair();
      }
    });
    $('#ver-regras').addEventListener('click', () => this.mostrarRegras());
    $('#centro').addEventListener('click', (ev) => {
      const d = ev.target.closest('[data-decisao]');
      if (d && this.modo === 'decisao') {
        this.msg = 'Aguardando os outros jogadores…';
        this.responder(d.dataset.decisao);
        return;
      }
      const a = ev.target.closest('[data-acao]');
      if (!a || this.modo !== 'comprar') return;
      if (a.dataset.acao === 'monte') this.responder('monte');
      if (a.dataset.acao === 'lixo' && this.visao().lixoTopo) this.responder('lixo');
    });
    $('#acoes').addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.acao === 'organizar') {
        this.ordem = organizarMao(this.visao().mao).map((c) => c.id);
        this.renderMao();
      } else if (b.dataset.acao === 'descartar' && this.selecionada !== null) {
        this.descartar(this.selecionada);
      } else if (b.dataset.acao === 'bater' && this.modo === 'descartar' && this.batida) {
        this.responder({ tipo: 'bater' });
      }
    });
    this.ligarMao($('#mao'));
    this.render();
  }

  visao() {
    const v = this.partida.visaoDe(0);
    // Mantém a ordem escolhida pelo jogador; cartas novas entram à direita.
    const ids = new Set(v.mao.map((c) => c.id));
    const tinha = this.ordem.length > 0;
    this.ordem = this.ordem.filter((id) => ids.has(id));
    const conhecidas = new Set(this.ordem);
    for (const c of v.mao) {
      if (!conhecidas.has(c.id)) {
        this.ordem.push(c.id);
        if (tinha) this.nova = c.id;
      }
    }
    if (this.nova !== null && !ids.has(this.nova)) this.nova = null;
    if (this.selecionada !== null && !ids.has(this.selecionada)) this.selecionada = null;
    return v;
  }

  nome(i) {
    return i === 0 ? 'Você' : this.partida.jogadores[i].nome;
  }

  render() {
    if (!this.partida) return;
    const v = this.visao();
    const $ = (s) => this.raiz.querySelector(s);
    if (!$('#bots')) return;
    $('#titulo').textContent = v.rodada ? `Rodada ${v.rodada}` : '';
    this.renderBots(v);
    this.renderCentro(v);
    $('#mensagem').textContent = this.msg;
    this.renderEu(v);
    this.renderMao(v);
  }

  statusDe(p, v) {
    if (p.eliminado) return 'Eliminado';
    if (v.fase === 'decisao') return 'Decidindo…';
    if (p.decisao === 'correr') return 'Correu';
    if (p.decisao === 'jogar') return v.vez === p.indice ? 'Jogando…' : 'Na rodada';
    return '';
  }

  renderBots(v) {
    this.raiz.querySelector('#bots').innerHTML = v.jogadores
      .filter((p) => p.indice !== 0)
      .map((p) => {
        const nivel = this.niveis[p.indice];
        const cls = [
          v.vez === p.indice && v.fase === 'jogo' ? 'vez' : '',
          p.eliminado ? 'eliminado' : '',
          p.decisao === 'correr' ? 'correu' : '',
          this.flash === p.indice ? 'flash' : '',
        ].join(' ');
        return `<div class="bot ${cls}">
          ${v.dealer === p.indice ? '<span class="dealer" title="Dá as cartas">D</span>' : ''}
          <div class="bot-nome">${esc(p.nome)}</div>
          <span class="bot-nivel n${nivel}">${NOMES_NIVEL[nivel]}</span>
          <div class="bot-dados"><span>${Math.max(0, p.pontos)} pts</span><span><i class="mini-verso"></i>${p.nCartas}</span></div>
          <div class="bot-status">${this.statusDe(p, v)}</div>
        </div>`;
      })
      .join('');
  }

  renderCentro(v) {
    const centro = this.raiz.querySelector('#centro');
    if (this.modo === 'decisao') {
      const eu = v.jogadores[0];
      centro.innerHTML = `<div class="painel-decisao">
        <p><b>Você joga ou corre?</b></p>
        <div class="linha-botoes">
          <button class="botao principal" data-decisao="jogar">Jogar</button>
          <button class="botao" data-decisao="correr">Correr (−1)</button>
        </div>
        <small>Jogar e perder custa 2 pontos. Bater não custa nada.</small>
        ${eu.pontos <= 1 ? '<small class="aviso">Com 1 ponto, correr elimina você.</small>' : ''}
      </div>`;
      return;
    }
    const comprar = this.modo === 'comprar';
    centro.innerHTML = `
      <div class="pilha ${comprar ? 'clicavel' : ''}" data-acao="monte">
        ${v.tamanhoMonte > 0 ? htmlVerso() : '<div class="carta vazia"></div>'}
        <span class="contador">${v.tamanhoMonte}</span>
        <span class="rotulo">Monte</span>
      </div>
      <div class="pilha ${comprar && v.lixoTopo ? 'clicavel' : ''}" data-acao="lixo">
        ${v.lixoTopo ? htmlCarta(v.lixoTopo) : '<div class="carta vazia"></div>'}
        <span class="rotulo">Lixo</span>
      </div>`;
  }

  renderEu(v) {
    const eu = v.jogadores[0];
    const secao = this.raiz.querySelector('#eu');
    secao.classList.toggle('vez', v.vez === 0 && v.fase === 'jogo' && eu.decisao === 'jogar');
    const status = this.statusDe(eu, v);
    this.raiz.querySelector('#eu-info').innerHTML = `<span><b>Você</b> · ${eu.pontos} pts${v.dealer === 0 ? ' · <span class="chip">D</span>' : ''}</span><span>${status === 'Jogando…' ? 'Sua vez' : status}</span>`;
    const botoes = [];
    if (v.mao.length) botoes.push('<button class="botao pequeno" data-acao="organizar">Organizar</button>');
    if (this.modo === 'descartar') {
      botoes.push(`<button class="botao pequeno" data-acao="descartar" ${this.selecionada === null ? 'disabled' : ''}>Descartar</button>`);
      if (this.batida) botoes.push('<button class="botao bater" data-acao="bater">Bater!</button>');
    }
    this.raiz.querySelector('#acoes').innerHTML = botoes.join('');
  }

  renderMao(v = null) {
    if (!this.partida) return;
    if (this.arrastando) {
      this.maoSuja = true;
      return;
    }
    v = v || this.visao();
    const porId = new Map(v.mao.map((c) => [c.id, c]));
    const grupoDe = new Map();
    jogosFormados(v.mao).forEach((g, k) => g.forEach((c) => grupoDe.set(c.id, k % 3)));
    this.raiz.querySelector('#mao').innerHTML = this.ordem
      .map((id) => {
        const c = porId.get(id);
        const cls = [
          grupoDe.has(id) ? `jogo-${grupoDe.get(id)}` : '',
          this.selecionada === id ? 'selecionada' : '',
          this.nova === id ? 'nova' : '',
        ].join(' ');
        return htmlCarta(c, cls);
      })
      .join('');
    this.renderEu(v);
  }

  // Arrastar para reordenar; arrastar para cima descarta; toque seleciona.
  ligarMao(mao) {
    let ini = null;
    mao.addEventListener('pointerdown', (ev) => {
      const el = ev.target.closest('.carta');
      if (!el || ini) return;
      ini = { id: Number(el.dataset.id), el, x: ev.clientX, y: ev.clientY, mexeu: false, pid: ev.pointerId };
      try {
        el.setPointerCapture(ev.pointerId);
      } catch {
        /* ignora */
      }
    });
    mao.addEventListener('pointermove', (ev) => {
      if (!ini || ev.pointerId !== ini.pid) return;
      const dx = ev.clientX - ini.x;
      const dy = ev.clientY - ini.y;
      if (!ini.mexeu && Math.hypot(dx, dy) > 8) {
        ini.mexeu = true;
        this.arrastando = true;
        ini.el.classList.add('arrastando');
      }
      if (ini.mexeu) {
        ini.el.style.transform = `translate(${dx}px, ${dy}px)`;
        ini.el.classList.toggle('vai-descartar', this.modo === 'descartar' && dy < -90);
      }
    });
    const soltar = (ev, cancelado) => {
      if (!ini || ev.pointerId !== ini.pid) return;
      const { id, el, mexeu } = ini;
      const dy = ev.clientY - ini.y;
      ini = null;
      this.arrastando = false;
      if (cancelado) {
        this.renderMao();
        return;
      }
      if (!mexeu) {
        this.tocarCarta(id);
        return;
      }
      if (this.modo === 'descartar' && dy < -90) {
        this.descartar(id);
        return;
      }
      const outras = [...mao.querySelectorAll('.carta')].filter((x) => x !== el);
      let pos = outras.length;
      for (let k = 0; k < outras.length; k++) {
        const r = outras[k].getBoundingClientRect();
        if (ev.clientX < r.left + r.width / 2) {
          pos = k;
          break;
        }
      }
      const ordem = this.ordem.filter((x) => x !== id);
      ordem.splice(pos, 0, id);
      this.ordem = ordem;
      this.maoSuja = false;
      this.render();
    };
    mao.addEventListener('pointerup', (ev) => soltar(ev, false));
    mao.addEventListener('pointercancel', (ev) => soltar(ev, true));
  }

  tocarCarta(id) {
    if (this.modo === 'descartar' && this.selecionada === id) {
      this.descartar(id);
      return;
    }
    this.selecionada = this.selecionada === id ? null : id;
    this.renderMao();
  }

  descartar(id) {
    if (this.modo !== 'descartar') {
      this.renderMao();
      return;
    }
    this.nova = null;
    this.responder({ tipo: 'descartar', cartaId: id });
  }

  // -------------------------------------------------------------------------
  // Jogador humano (mesma interface dos bots)
  // -------------------------------------------------------------------------
  criarAgenteHumano() {
    return {
      decidirJogarOuCorrer: () => this.pedir('decisao'),
      escolherCompra: () => this.pedir('comprar'),
      escolherDescarte: (v) => this.pedir('descartar', v.batida),
      quererFurar: (v, sinal) => this.pedirFurar(v, sinal),
    };
  }

  pedir(modo, batida = null) {
    return new Promise((resolve, reject) => {
      this.pendente = { resolve, reject };
      this.modo = modo;
      this.batida = batida;
      this.selecionada = null;
      if (modo === 'decisao') this.msg = 'Veja suas cartas e decida.';
      if (modo === 'comprar') this.msg = 'Sua vez: toque no monte ou no lixo para comprar.';
      if (modo === 'descartar') {
        this.msg = batida
          ? 'Você pode bater! Toque em Bater!'
          : 'Escolha a carta para descartar: toque duas vezes ou arraste para cima.';
        if (batida) vibrar(80);
      }
      this.render();
    });
  }

  responder(valor) {
    const p = this.pendente;
    if (!p) return;
    this.pendente = null;
    this.modo = 'espera';
    this.batida = null;
    this.selecionada = null;
    p.resolve(valor);
    this.render();
  }

  pedirFurar(v, sinal) {
    return new Promise((resolve) => {
      const area = this.raiz.querySelector('#furar');
      if (!area) {
        resolve(false);
        return;
      }
      const terminar = (valor) => {
        if (this.furar !== terminar) return;
        this.furar = null;
        area.innerHTML = '';
        resolve(valor);
      };
      this.furar = terminar;
      area.innerHTML = `<div class="furar"><div class="furar-caixa">
        <p>Furar a vez com</p>
        ${htmlCarta(v.cartaFurar)}
        <button class="botao bater grande" id="btn-furar">Bater!</button>
        <div class="barra"><div class="barra-fill" style="animation-duration:${v.janelaMs}ms"></div></div>
      </div></div>`;
      area.querySelector('#btn-furar').addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        terminar(true);
      });
      if (sinal) sinal.addEventListener('abort', () => terminar(false), { once: true });
      vibrar([60, 40, 60]);
    });
  }

  cancelar() {
    const p = this.pendente;
    this.pendente = null;
    if (this.furar) this.furar(false);
    this.partida = null;
    if (p) p.reject(new Cancelada());
  }

  // -------------------------------------------------------------------------
  // Eventos do motor
  // -------------------------------------------------------------------------
  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    const bot = e.jogador !== undefined && e.jogador !== 0;
    switch (e.tipo) {
      case 'rodadaInicio':
        this.ordem = [];
        this.nova = null;
        this.selecionada = null;
        this.flash = null;
        this.msg = `Rodada ${e.rodada}: ${this.nome(e.dealer)} dá as cartas.`;
        if (!e.participantes.includes(0)) this.msg = 'Você foi eliminado.';
        this.render();
        await t(500);
        break;
      case 'decisoes': {
        const jogam = Object.keys(e.decisoes).filter((i) => e.decisoes[i] === 'jogar').map(Number);
        if (jogam.length === 0) this.msg = 'Todos correram!';
        else if (jogam.length === 1) this.msg = `Só ${this.nome(jogam[0])} decidiu jogar.`;
        else if (e.decisoes[0] === 'correr') this.msg = 'Você correu. Acompanhe a rodada.';
        else this.msg = `Jogam: ${jogam.map((i) => this.nome(i)).join(', ')}.`;
        this.render();
        await t(1500);
        break;
      }
      case 'vez':
        this.flash = null;
        if (bot) this.msg = `Vez de ${this.nome(e.jogador)}…`;
        this.render();
        break;
      case 'compra':
        if (bot) {
          this.flash = e.jogador;
          this.msg =
            e.origem === 'lixo'
              ? `${this.nome(e.jogador)} pegou ${nomeCarta(e.carta)} do lixo.`
              : `${this.nome(e.jogador)} comprou do monte.`;
        } else {
          this.msg = e.origem === 'lixo' ? `Você pegou ${nomeCarta(e.carta)} do lixo.` : 'Você comprou do monte.';
        }
        this.render();
        if (bot) await t(350);
        break;
      case 'descarte':
        this.msg = `${this.nome(e.jogador)} descartou ${nomeCarta(e.carta)}.`;
        this.render();
        if (bot) await t(450);
        break;
      case 'monteReembaralhado':
        this.msg = 'O monte acabou: o lixo foi embaralhado e virou monte.';
        this.render();
        await t(900);
        break;
      case 'bateu':
        this.flash = e.jogador;
        this.msg = e.furou ? `${this.nome(e.jogador)} furou a vez e bateu!` : `${this.nome(e.jogador)} bateu!`;
        if (this.furar) this.furar(false);
        this.render();
        await esperar(700);
        break;
      case 'rodadaFim':
        this.modo = 'espera';
        this.render();
        await this.mostrarResumo(e, partida);
        if (partida.jogadores[0].eliminado && partida.ativos().length > 1) throw new HumanoEliminado();
        break;
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
  }

  mostrarResumo(e, partida) {
    const nomeV = e.vencedor !== null ? this.nome(e.vencedor) : '';
    let titulo;
    if (e.motivo === 'bateu') titulo = `${nomeV} bateu!`;
    else if (e.motivo === 'furou') titulo = `${nomeV} furou a vez e bateu!`;
    else if (e.motivo === 'unicoJogando') titulo = `Só ${nomeV} jogou e venceu a rodada`;
    else if (e.motivo === 'todosCorreram') titulo = 'Todos correram';
    else titulo = 'As cartas acabaram';
    const jogos = e.jogos
      ? `<div class="jogos-batida">${e.jogos
          .map((j) => `<div class="jogo">${ordenarGrupo(j).map((c) => htmlCarta(c, 'mini')).join('')}</div>`)
          .join('')}</div>`
      : '';
    const decisoes = partida.historico.find((h) => h.tipo === 'decisoes');
    const linhas = Object.keys(e.perdas)
      .map(Number)
      .map((i) => {
        const d = decisoes ? decisoes.decisoes[i] : null;
        const perda = e.perdas[i];
        const elim = e.eliminados.includes(i);
        return `<tr class="${i === 0 ? 'voce' : ''}"><td>${esc(this.nome(i))}</td><td>${d === 'correr' ? 'Correu' : 'Jogou'}</td><td class="${perda ? 'perda' : ''}">${perda ? '−' + perda : '0'}</td><td><b>${Math.max(0, e.pontos[i])}</b>${elim ? ' <span class="tag-elim">eliminado</span>' : ''}</td></tr>`;
      })
      .join('');
    const acabou = partida.ativos().length <= 1 || partida.jogadores[0].eliminado;
    const camada = this.raiz.querySelector('#camada');
    camada.innerHTML = `<div class="modal"><div class="caixa resumo">
      <h2>${esc(titulo)}</h2>
      ${jogos}
      <table class="tabela"><tr><th>Jogador</th><th>Rodada</th><th>Perdeu</th><th>Pontos</th></tr>${linhas}</table>
      <button class="botao principal grande" id="continuar">${acabou ? 'Ver resultado' : 'Próxima rodada'}</button>
    </div></div>`;
    return new Promise((resolve) => {
      camada.querySelector('#continuar').addEventListener('click', () => {
        camada.innerHTML = '';
        resolve();
      });
    });
  }

  mostrarFim({ resultado, partida, stats }) {
    this.partida = partida; // para os nomes; nenhum evento chega mais desta partida
    const vencedores = partida.vencedores || partida.ativos().map((p) => p.indice);
    const titulos = {
      vitoria: '🏆 Você venceu!',
      empate: 'Empate!',
      derrota: partida.jogadores[0].eliminado ? 'Você foi eliminado' : 'Você perdeu',
    };
    const sub =
      resultado === 'derrota' && vencedores.length && partida.ativos().length <= 1
        ? `<p>Vencedor: <b>${vencedores.map((i) => esc(this.nome(i))).join(', ')}</b></p>`
        : '';
    const placar = partida.jogadores
      .slice()
      .sort((a, b) => b.pontos - a.pontos)
      .map((p) => `<tr class="${p.indice === 0 ? 'voce' : ''}"><td>${esc(p.indice === 0 ? 'Você' : p.nome)}</td><td>${p.pontos <= 0 ? 'eliminado' : p.pontos + ' pts'}</td></tr>`)
      .join('');
    const camada = this.raiz.querySelector('#camada');
    camada.innerHTML = `<div class="modal"><div class="caixa fim ${resultado}">
      <h2>${titulos[resultado]}</h2>
      ${sub}
      <table class="tabela">${placar}</table>
      <p class="pequeno">Partidas: ${stats.partidas} · Vitórias: ${stats.vitorias}</p>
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
