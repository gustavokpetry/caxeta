// ui-domino.js — interface do Dominó (estende a mesa comum).
import { MesaBase, esc, esperar, vibrar, Cancelada } from './comum.js';
import { FORMAS, dispor, limites, melhorLargura, pontosDaPedra, somaDaMao } from './domino.js';

export const REGRAS_DOMINO = `
<h2>Dominó</h2>
<h3>Começo</h3>
<p>Para 2 ou 3 pessoas, cada uma por si, ou 4 em duplas (parceiros de frente). São 28 pedras, 7 para cada um. Com 2 ou 3 jogadores, as que sobram formam o monte.</p>
<p>Na primeira mão sai quem tem a maior dupla, e é ela que abre a mesa. Depois, sai quem ganhou a mão anterior, com a pedra que quiser.</p>
<h3>A sua vez</h3>
<ul>
<li>Encaixe uma pedra em uma das duas pontas: os números têm de ser iguais.</li>
<li>Sem pedra que sirva, o jogo compra do monte por você até sair uma que sirva. Sem monte, você passa.</li>
</ul>
<h3>Quanto vale a batida</h3>
<ul>
<li><b>Simples:</b> 1 ponto.</li>
<li><b>Carroça:</b> bater com uma dupla. 2 pontos.</li>
<li><b>Lá e lô:</b> a última pedra servia nas duas pontas. 3 pontos.</li>
<li><b>Cruzada:</b> bater com uma dupla que servia nas duas pontas. 4 pontos.</li>
</ul>
<h3>Jogo fechado</h3>
<p>Quando nenhuma pedra serve mais, ganha 1 ponto quem tiver a menor soma na mão. Nas duplas, somam as mãos dos dois. Se empatar, ninguém pontua.</p>
<h3>Fim</h3>
<p>Vence quem chegar a 6 pontos. No torneio, a 4.</p>
<h3>Tempo</h3>
<p>Cada jogada tem 30 segundos (dá para desligar no menu). Se acabar, o jogo solta a pedra mais pesada que servir.</p>
<h3>Controles</h3>
<p>Arraste a pedra até a ponta, ou toque nela e depois no lugar marcado na mesa.</p>`;

// Bolinhas de cada número numa metade 20 x 20.
const PINTAS = {
  0: [],
  1: [[10, 10]],
  2: [[5, 5], [15, 15]],
  3: [[5, 5], [10, 10], [15, 15]],
  4: [[5, 5], [15, 5], [5, 15], [15, 15]],
  5: [[5, 5], [15, 5], [10, 10], [5, 15], [15, 15]],
  6: [[5, 4.6], [15, 4.6], [5, 10], [15, 10], [5, 15.4], [15, 15.4]],
};

// a = metade de cima (ou da esquerda, se deitada).
export function htmlPedra(p, { classes = '', estilo = '', deitada = false } = {}) {
  const pintas = [p.a, p.b]
    .flatMap((n, k) => PINTAS[n].map(([x, y]) => [x, y + k * 20]))
    .map(([x, y]) => (deitada ? [y, 20 - x] : [x, y]))
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.05"/>`)
    .join('');
  const meio = deitada ? '<path d="M20 2.500v15"/><circle class="pino" cx="20" cy="10" r="1.500"/>' : '<path d="M2.500 20h15"/><circle class="pino" cx="10" cy="20" r="1.500"/>';
  return `<div class="pedra ${deitada ? 'deitada' : ''} ${classes}"${p.id === undefined ? '' : ` data-id="${p.id}"`} role="img" aria-label="${p.a} e ${p.b}"${estilo ? ` style="${estilo}"` : ''}><svg viewBox="0 0 ${deitada ? '40 20' : '20 40'}" aria-hidden="true">${meio}${pintas}</svg></div>`;
}
export const versoPedra = (classes = '') => `<div class="pedra verso ${classes}"></div>`;

const U = 40; // tamanho de meia pedra no desenho, antes da escala

export class UIDomino extends MesaBase {
  get divisores() {
    return [6.7, 8];
  }
  get alturas() {
    return [0.1, 0.15];
  }
  get assentosEmLinha() {
    return true;
  }

  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.modo = 'espera';
    this.selecionada = null;
    this.distribuindo = false;
    this.arrastando = false;
    this.elSolto = null;
    this.escondida = null; // pedra ainda voando para a mesa
    this.historico = partida.times.map((t) => [t.pontos]);
    this.montarMesa({
      partida,
      humanos,
      niveis,
      escala,
      aoSair,
      regras: REGRAS_DOMINO,
      classeMesa: 'linha mesa-domino',
      centro: '<div class="monte-domino" id="monte" data-pilha="monte"></div><div class="tabuleiro" id="tabuleiro"><div class="fila-domino" id="fila"></div></div>',
    });
    this.$('#acoes').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-lado]');
      if (b) this.jogarPedra(this.selecionada, b.dataset.lado);
    });
    this.$('#tabuleiro').addEventListener('click', (ev) => {
      if (this.modo !== 'jogar' || this.selecionada === null) return;
      const lado = this.ladoPerto(ev);
      if (lado) this.jogarPedra(this.selecionada, lado);
    });
    this.render();
  }

  aoTrocarVisao() {
    this.selecionada = null;
  }

  deveEsconder() {
    return true;
  }

  iniciarPedido(r) {
    this.selecionada = null;
    super.iniciarPedido(r);
  }

  responder(valor) {
    this.selecionada = null;
    super.responder(valor);
  }

  jogadaAutomatica() {
    const v = this.partida.visaoDe(this.viewer);
    const peso = (l) => pontosDaPedra(v.mao.find((p) => p.id === l.id));
    return v.legais.slice().sort((a, b) => peso(b) - peso(a))[0];
  }

  // Lados em que a pedra cabe agora.
  lados(id) {
    if (this.modo !== 'jogar' || !this.maoVisivel || id === null) return [];
    return this.partida.visaoDe(this.viewer).legais.filter((l) => l.id === id).map((l) => l.lado);
  }

  htmlVoo() {
    return versoPedra('voando');
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.partida.visaoDe(this.viewer);
    if (!v) return;
    this.renderAssentos(v, (p) => {
      const mostra = p.abertas && v.resultado;
      return {
        cartas: 0,
        leque: `<div class="pedras-mini">${mostra ? p.abertas.map((x) => htmlPedra(x)).join('') : versoPedra().repeat(this.distribuindo ? 0 : p.nCartas)}</div>`,
        fora: false,
        vez: v.vez === p.indice,
        classe: v.jogadores.length === 4 && p.time === v.jogadores[this.viewer].time ? 'parceiro' : '',
        extra: mostra && p.abertas.length ? `<b class="soma">${somaDaMao(p.abertas)}</b>` : '',
      };
    });
    this.$('#monte').className = `monte-domino ${v.jogadores.length === 3 ? 'no-meio' : ''}`;
    this.$('#monte').innerHTML = v.jogadores.length === 4 ? '' : v.nMonte ? `${versoPedra()}<b>${v.nMonte}</b>` : '<small>sem monte</small>';
    this.renderZonaMao(v);
    this.renderMesa(v);
    this.renderPlacar(v);
  }

  renderMesa(v) {
    const tab = this.$('#tabuleiro');
    const W = tab.clientWidth - 12;
    const H = tab.clientHeight - 12;
    if (W < 40 || H < 40) return;
    const chave = `${W}x${H}`;
    // A largura da fila só muda se a tela mudar de verdade, para as pedras não pularem de lugar.
    if (!this.tab || Math.abs(this.tab.W - W) > 60 || Math.abs(this.tab.H - H) > 60 || !v.mesa.length) {
      if (!this.tab || this.tab.chave !== chave) this.tab = { chave, W, H, L: melhorLargura(W, H) };
    }
    const { L } = this.tab;
    const sel = this.selecionada === null ? null : v.mao.find((p) => p.id === this.selecionada);
    const lados = sel ? this.lados(sel.id) : [];
    const base = dispor(v.mesa, v.centro, L);
    const { vagas } = sel ? dispor(v.mesa, v.centro, L, sel.a === sel.b) : base;
    // As vagas entram na conta mesmo invisíveis: escolher uma pedra não muda o zoom.
    const b = limites([...base.pedras, ...Object.values(base.vagas)]);
    const u = Math.min(W / (b.x1 - b.x0), H / (b.y1 - b.y0), this.cwBase * 0.62);
    this.vista = { u, x: (tab.clientWidth - (b.x0 + b.x1) * u) / 2, y: (tab.clientHeight - (b.y0 + b.y1) * u) / 2 };
    this.pos = new Map(base.pedras.map((p) => [p.id, p]));
    this.vagas = Object.fromEntries(lados.map((l) => [l, vagas[l] || vagas.D]));
    const caixa = (p) => `left:${(p.x - p.w / 2) * U}px;top:${(p.y - p.h / 2) * U}px;`;
    const fila = this.$('#fila');
    fila.style.transform = `translate(${this.vista.x}px, ${this.vista.y}px) scale(${u / U})`;
    fila.innerHTML =
      base.pedras
        .map((p) => htmlPedra(p, { deitada: p.w > p.h, classes: p.id === this.ultima ? 'ultima' : '', estilo: `${caixa(p)}${p.id === this.escondida ? 'visibility:hidden' : ''}` }))
        .join('') +
      Object.entries(this.vagas)
        .map(([l, p]) => `<div class="vaga-domino" data-vaga="${l}" style="${caixa(p)}width:${p.w * U}px;height:${p.h * U}px"></div>`)
        .join('');
  }

  // Onde uma posição da fila aparece na tela.
  rectNaMesa(p) {
    const t = this.$('#tabuleiro').getBoundingClientRect();
    const { u, x, y } = this.vista;
    return { left: t.left + x + (p.x - p.w / 2) * u, top: t.top + y + (p.y - p.h / 2) * u, width: p.w * u, height: p.h * u };
  }

  // Vaga mais perto do dedo. Com uma só, a mesa inteira serve.
  ladoPerto(ev, livre = false) {
    let melhor = null;
    for (const [lado, p] of Object.entries(this.vagas || {})) {
      const r = this.rectNaMesa(p);
      const d = Math.hypot(ev.clientX - r.left - r.width / 2, ev.clientY - r.top - r.height / 2);
      if (!melhor || d < melhor.d) melhor = { lado, d };
    }
    if (!melhor) return null;
    return livre || melhor.d < Math.max(56, this.vista.u * 2.2) ? melhor.lado : null;
  }

  renderZonaMao(v) {
    this.$('#eu-nome').textContent = this.multi && this.maoVisivel ? this.nome(this.viewer) : '';
    this.$('#zona-mao').classList.toggle('vez', v.vez === this.viewer && this.maoVisivel);
    const lados = this.lados(this.selecionada);
    const doisNumeros = lados.length === 2 && v.pontas[0] !== v.pontas[1];
    this.$('#acoes').innerHTML = !lados.length
      ? ''
      : doisNumeros
        ? `<button class="botao principal" data-lado="E">Na ponta ${v.pontas[0]}</button><button class="botao principal" data-lado="D">Na ponta ${v.pontas[1]}</button>`
        : `<button class="botao principal" data-lado="${lados[0]}">Jogar</button>`;
    this.renderMao(v);
  }

  renderMao(v = null) {
    if (!this.partida || this.arrastando) return;
    v = v || this.partida.visaoDe(this.viewer);
    const mao = this.$('#mao');
    const pedras = this.distribuindo ? [] : v.mao.slice().sort((p, q) => p.a - q.a || p.b - q.b);
    const serve = this.modo === 'jogar' ? new Set(v.legais.map((l) => l.id)) : null;
    const n = pedras.length;
    const linhas = n > 9 ? 2 : 1;
    const deitado = window.innerWidth > window.innerHeight;
    const altura = this.cwBase * (deitado ? 1.6 : 1.85);
    const col = Math.max(1, Math.ceil(n / linhas));
    const largura = mao.clientWidth - 8;
    const porAltura = linhas === 1 ? altura / 2 : (altura * 1.45 - 6) / 4;
    const w = Math.floor(Math.min((largura - 6 * (col - 1)) / col, porAltura));
    mao.classList.add('mao-domino');
    mao.style.setProperty('--cw', `${w}px`);
    mao.style.setProperty('--altura', `${altura}px`);
    mao.innerHTML = this.maoVisivel
      ? pedras.map((p) => htmlPedra(p, { classes: `${this.selecionada === p.id ? 'selecionada' : ''} ${serve && !serve.has(p.id) ? 'apagada' : ''}` })).join('')
      : versoPedra().repeat(n);
  }

  nomeTime(v, t) {
    return v.times[t].membros.map((m) => this.nome(m)).join(' e ');
  }

  renderPlacar(v) {
    this.renderPlacarPapel(
      v.times.map((_, t) => ({
        nome: this.nomeTime(v, t),
        hist: this.historico[t],
        cls: v.vez !== null && v.jogadores[v.vez].time === t ? 'vez' : '',
      })),
      `até ${v.opcoes.meta}`
    );
  }

  // --- Toque e arrasto ------------------------------------------------------
  aoPressionar(ev) {
    if (ev.button > 0 || this.gesto) return;
    const el = ev.target.closest('#mao .pedra:not(.verso)');
    if (el && this.maoVisivel) this.gesto = { id: Number(el.dataset.id), el, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, ativo: false };
  }

  aoMover(ev) {
    const g = this.gesto;
    if (!g || ev.pointerId !== g.pid) return;
    if (!g.ativo) {
      if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 7 || !this.lados(g.id).length) return;
      const w = g.el.getBoundingClientRect().width;
      this.pegarCartaDaMao(g.el);
      g.el.style.setProperty('--cw', `${w}px`);
      g.ativo = true;
      this.arrastando = true;
      this.selecionada = g.id;
      this.renderMesa(this.partida.visaoDe(this.viewer));
    }
    ev.preventDefault();
    this.moverArrastada(g, ev);
    // A fila pode chegar perto da mão: só a faixa da mão devolve a pedra.
    g.lado = ev.clientY > this.$('#zona-mao').getBoundingClientRect().top ? null : this.ladoPerto(ev, true);
    this.raiz.querySelectorAll('.vaga-domino').forEach((x) => x.classList.toggle('alvo', x.dataset.vaga === g.lado));
  }

  aoSoltar(ev, cancelado) {
    const g = this.gesto;
    if (!g || ev.pointerId !== g.pid) return;
    this.gesto = null;
    if (!g.ativo) {
      if (!cancelado) this.tocarPedra(g.id);
      return;
    }
    this.arrastando = false;
    if (!cancelado && g.lado && this.lados(g.id).includes(g.lado)) {
      this.elSolto = g.el;
      this.jogarPedra(g.id, g.lado);
      return;
    }
    const de = this.rectDe(g.el);
    g.el.remove();
    this.selecionada = null;
    this.render();
    this.animarDe(this.$(`#mao .pedra[data-id="${g.id}"]`), de);
  }

  tocarPedra(id) {
    const lados = this.lados(id);
    if (!lados.length) {
      if (this.modo === 'jogar') this.toast('Essa não serve agora', 1000);
      return;
    }
    const v = this.partida.visaoDe(this.viewer);
    // O segundo toque joga, se não houver dúvida de onde.
    if (this.selecionada === id && (lados.length === 1 || v.pontas[0] === v.pontas[1])) {
      this.jogarPedra(id, lados[0]);
      return;
    }
    this.selecionada = id;
    this.renderZonaMao(v);
    this.renderMesa(v);
  }

  jogarPedra(id, lado) {
    if (this.modo === 'jogar' && this.lados(id).includes(lado)) this.responder({ id, lado });
  }

  criarAgenteHumano(indice) {
    return { escolherPedra: () => this.pedir(indice, 'jogar') };
  }

  // A pedra sai da mão (em pé) e gira até encaixar na fila.
  async voarPedra(de, p, original) {
    const camada = this.$('#voo');
    if (!camada || !de) return;
    const para = this.rectNaMesa(p);
    const deitada = p.w > p.h;
    const tmp = document.createElement('div');
    tmp.innerHTML = htmlPedra(p, { deitada, classes: 'voando' });
    const el = tmp.firstElementChild;
    el.style.setProperty('--cw', `${this.vista.u}px`);
    el.style.left = `${para.left}px`;
    el.style.top = `${para.top}px`;
    camada.appendChild(el);
    const direto = p.a === original.a;
    const giroDe = deitada ? (direto ? 90 : -90) : direto ? 0 : 180;
    const dx = de.left + de.width / 2 - para.left - para.width / 2;
    const dy = de.top + de.height / 2 - para.top - para.height / 2;
    const s = Math.min(de.width, de.height) / this.vista.u;
    await el
      .animate([{ transform: `translate(${dx}px, ${dy}px) rotate(${giroDe}deg) scale(${s})` }, { transform: 'translate(0, 0) rotate(0deg) scale(1)' }], {
        duration: 420 * this.escalaAnim,
        easing: 'cubic-bezier(.25,.8,.35,1)',
        fill: 'both',
      })
      .finished.catch(() => {});
    el.remove();
  }

  // --- Eventos ----------------------------------------------------------------
  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    switch (e.tipo) {
      case 'maoInicio': {
        this.ultima = null;
        this.distribuindo = true;
        this.render();
        const n = partida.jogadores.length;
        const tab = this.$('#tabuleiro').getBoundingClientRect();
        const origem = this.rectCentrado(tab.left + tab.width / 2, tab.top + tab.height / 2, this.cwBase * 0.5);
        await this.animarDistribuicao(Array.from({ length: n }, (_, k) => (e.saida + k) % n), 7, origem);
        this.distribuindo = false;
        this.render();
        this.animarEntradaMao();
        this.toast(`${this.nome(e.saida)} ${e.obrigatoria === null ? 'sai' : 'sai com a maior pedra'}`, 1400);
        await t(900);
        break;
      }
      case 'comprou': {
        const de = this.rectDe(this.$('#monte .pedra') || this.$('#monte'));
        this.toast(`${this.nome(e.jogador)} comprou`, 900);
        await this.voar({ de, para: this.rectJogador(e.jogador), duracao: 320 });
        this.render();
        await t(120);
        break;
      }
      case 'passou':
        this.render();
        this.toast(`${this.nome(e.jogador)} passou`, 1300);
        if (e.jogador === this.viewer) vibrar(60);
        await t(1100);
        break;
      case 'jogada': {
        const i = e.jogador;
        let de = null;
        if (i === this.viewer && this.elSolto) {
          de = this.rectDe(this.elSolto);
          this.elSolto.remove();
          this.elSolto = null;
        } else if (i === this.viewer) {
          const el = this.$(`#mao .pedra[data-id="${e.pedra.id}"]`);
          if (el) de = this.rectDe(el);
        }
        if (!de) de = this.rectJogador(i);
        this.ultima = e.pedra.id;
        this.escondida = e.pedra.id;
        this.render();
        const p = this.pos && this.pos.get(e.pedra.id);
        if (p) await this.voarPedra(de, p, e.pedra);
        this.escondida = null;
        const el = this.$(`#fila .pedra[data-id="${e.pedra.id}"]`);
        if (el) el.style.visibility = '';
        break;
      }
      case 'bateu':
        this.render();
        // Um instante para ver a última pedra antes do resultado cobrir a mesa.
        if (e.forma === 'simples') await t(900);
        else await this.gritar(e.jogador, `${FORMAS[e.forma].nome}!`);
        break;
      case 'maoFim': {
        partida.times.forEach((x, k) => {
          const h = this.historico[k];
          if (h[h.length - 1] !== x.pontos) h.push(x.pontos);
        });
        this.modo = 'espera';
        this.render();
        const v = partida.visaoDe(this.viewer);
        await this.mostrarResultado(e, v, t);
        break;
      }
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
  }

  // Faixa no meio da mesa, com as mãos de todos abertas em volta.
  async mostrarResultado(e, v, t) {
    const minha = v.jogadores[this.viewer].abertas || [];
    const somas = e.somas ? `<div class="somas">${e.somas.map((s, k) => `<span>${esc(this.nomeTime(v, k))}: <b>${s}</b></span>`).join('')}</div>` : '';
    this.$('#painel').innerHTML = `<div class="painel-decisao fim-domino">
      <b class="painel-titulo">${e.forma === 'simples' ? `${esc(this.nome(e.jogador))} bateu` : FORMAS[e.forma].nome}</b>${somas}
      <div>${e.time === null ? 'Empatou, ninguém pontua' : `${esc(this.nomeTime(v, e.time))}: <b>+${e.valor}</b>`}</div>
      ${minha.length && !e.somas ? `<small>Sobraram ${somaDaMao(minha)} pontos na sua mão</small>` : ''}</div>`;
    await t(e.somas ? 3600 : 2600);
    const painel = this.$('#painel');
    if (painel) painel.innerHTML = '';
  }

  mostrarFim({ partida, vencedores, stats }) {
    const { titulo, classe } = this.tituloFim(vencedores, false);
    const v = partida.visaoDe(this.viewer);
    const linhas = partida.times
      .map((x, k) => ({ k, pontos: x.pontos }))
      .sort((a, b) => b.pontos - a.pontos)
      .map(({ k, pontos }) => ({ nome: this.nomeTime(v, k), texto: `${pontos} ${pontos === 1 ? 'pt' : 'pts'}`, voce: partida.times[k].membros.some((m) => this.ehHumano(m)) }));
    return this.mostrarFimBase({ titulo, classe, linhas, stats });
  }
}
