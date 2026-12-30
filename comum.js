// comum.js — peças da interface usadas por todos os jogos: cartas, mesa com
// jogadores em volta, cartas voando, placar em papel, vez de várias pessoas
// no mesmo aparelho (com tela de bloqueio), modais.
import { NOME_VALOR } from './engine.js';
import { naipe, figura, avatar } from './arte.js';
import { Cerveja } from './cerveja.js';

export const esperar = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
export const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
export const vibrar = (p) => {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch {
    /* sem vibração */
  }
};
// Valor "aleatório" estável (para inclinar cartas e linhas do papel).
export const giro = (id, max) => ((((id * 9301 + 49297) % 233280) / 233280) - 0.5) * 2 * max;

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
    return `<div class="carta coringa ${classes}" data-id="${c.id}"${st}><span class="canto">★</span><span class="centro">${naipe('X')}</span><span class="faixa">CORINGA</span></div>`;
  }
  const v = NOME_VALOR[c.valor] || c.valor;
  const s = naipe(c.naipe);
  const cor = c.naipe === 'C' || c.naipe === 'O' ? 'vermelha' : '';
  return `<div class="carta ${cor} ${classes}" data-id="${c.id}"${st}><span class="canto">${v}${s}</span><span class="centro ${c.valor > 10 ? 'nobre' : ''}">${c.valor > 10 ? figura(c.valor) : ''}${s}</span><span class="canto inv">${v}${s}</span></div>`;
}
export const htmlVerso = (classes = '', estilo = '') =>
  `<div class="carta verso ${classes}"${estilo ? ` style="${estilo}"` : ''}></div>`;

export function mostrarRegras(camada, html) {
  camada.innerHTML = `<div class="modal"><div class="caixa regras">${html}<button class="botao principal" data-fechar>Fechar</button></div></div>`;
  camada.querySelector('[data-fechar]').addEventListener('click', () => (camada.innerHTML = ''));
}

// Uma única mesa ativa recebe os eventos de janela.
let ativa = null;
let pedidoResize = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(pedidoResize);
  pedidoResize = requestAnimationFrame(() => ativa && ativa.aoRedimensionar());
});
window.addEventListener('pointermove', (ev) => ativa && ativa.aoMover(ev));
window.addEventListener('pointerup', (ev) => ativa && ativa.aoSoltar(ev, false));
window.addEventListener('pointercancel', (ev) => ativa && ativa.aoSoltar(ev, true));

export function desativarMesas() {
  ativa = null;
}

export class MesaBase {
  constructor(raiz) {
    this.raiz = raiz;
    this.partida = null;
    this.gesto = null;
    this.fila = [];
    this.atual = null;
    this.furando = new Set();
    this.historico = [];
    this.cwBase = 64;
    this.fotos = new Map(); // lugar -> foto de quem está online
    this.regras = '';
  }

  // Ajustes por jogo: [em pé, deitado]
  get divisores() {
    return [6.7, 7.4];
  }
  get alturas() {
    return [0.105, 0.15];
  }
  get assentosEmLinha() {
    return false;
  }
  get escalaLeque() {
    return this.assentosEmLinha ? 0.36 : 0.55;
  }

  $(s) {
    return this.raiz.querySelector(s);
  }

  ajustarTamanhos() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const paisagem = W > H;
    const lateral = paisagem ? Math.min(420, Math.max(170, W * 0.2)) : 0;
    const [dRet, dPai] = this.divisores;
    const [aRet, aPai] = this.alturas;
    const porLargura = (W - lateral - 48) / (paisagem ? dPai : dRet);
    const porAltura = H * (paisagem ? aPai : aRet);
    this.cwBase = Math.round(Math.max(34, Math.min(porLargura, porAltura, 140)));
    document.documentElement.style.setProperty('--cw-base', this.cwBase + 'px');
  }

  aoRedimensionar() {
    this.ajustarTamanhos();
    if (this.partida && !this.gesto) this.render();
  }

  // Ganchos das subclasses
  render() {}
  aoPressionar() {}
  aoMover() {}
  aoSoltar() {}
  aoTrocarVisao() {}
  deveEsconder(r) {
    return r.modo !== 'comprar';
  }

  // -------------------------------------------------------------------------
  // Estrutura da mesa
  // -------------------------------------------------------------------------
  montarMesa({ partida, humanos, niveis, escala, aoSair, classeMesa = '', centro = '', regras = '' }) {
    ativa = this;
    this.partida = partida;
    this.humanos = humanos;
    this.multi = humanos.length > 1;
    this.viewer = humanos[0];
    // Plateia: vê a mesa de um lugar, com a mão fechada, e nunca é chamada de "você".
    if (this.espectador) {
      this.humanos = [];
      this.multi = true;
    }
    this.maoVisivel = !this.multi;
    this.niveis = niveis;
    this.escala = escala;
    this.escalaAnim = Math.max(0.6, escala);
    this.regras = regras;
    this.fila = [];
    this.atual = null;
    this.furando = new Set();
    this.gesto = null;
    this.raiz.innerHTML = `
    <div class="tela jogo ${this.espectador ? 'assistindo' : ''}">
      <div class="area" id="area">
        ${this.espectador ? `<div class="faixa-plateia">Na plateia, ao lado de ${esc(partida.jogadores[humanos[0]].nome)}</div>` : ''}
        <div class="cantos">
          <button class="icone" id="sair" aria-label="Sair">✕</button>
          <div class="cantos-dir">
            <button class="icone cerveja" id="cerveja"></button>
            <button class="icone so-retrato" id="abrir-placar" aria-label="Placar">📝</button>
            <button class="icone" id="ver-regras" aria-label="Regras">?</button>
          </div>
        </div>
        <div class="mesa ${classeMesa}" id="mesa">
          <div class="feltro"></div>
          <div id="assentos"></div>
          ${centro}
          <div id="painel" class="painel"></div>
          <div id="toast" class="toast"></div>
        </div>
        <div class="zona-mao" id="zona-mao">
          <div class="relogio" id="relogio" hidden><i></i><b></b></div>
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
    if (this.cerveja) this.cerveja.fechar();
    this.copos = new Map(); // lugar -> cervejas que cada amigo já terminou
    this.cerveja = new Cerveja({
      botao: this.$('#cerveja'),
      camada: this.$('#voo'),
      mesa: this.$('#mesa'),
      aoBeber: (n) => this.aoBeber && this.aoBeber(n),
    });
    this.$('#ver-regras').addEventListener('click', () => mostrarRegras(this.$('#camada'), this.regras));
    this.$('#abrir-placar').addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.$('#placar').classList.toggle('aberto');
    });
    this.$('#area').addEventListener('click', () => this.$('#placar')?.classList.remove('aberto'));
    this.$('#area').addEventListener('pointerdown', (ev) => this.aoPressionar(ev));
    this.ajustarTamanhos();
  }

  nome(i) {
    return this.partida ? this.partida.jogadores[i].nome : '';
  }

  marcarCopos(i, n) {
    if (!this.copos || !n) return;
    this.copos.set(i, n);
    const el = this.$(`.assento[data-i="${i}"] .copos`);
    if (el) el.textContent = `🍺${n}`;
  }

  ehHumano(i) {
    return this.humanos.includes(i);
  }

  // Adversários em volta da mesa (ou em linha), a partir de quem está olhando.
  // info(p) -> { cartas, fora, vez, classe, leque? (html pronto) }
  renderAssentos(v, info) {
    const mesa = this.$('#mesa');
    const W = mesa.clientWidth;
    const H = mesa.clientHeight;
    const n = v.jogadores.length;
    const outros = [];
    for (let k = 1; k < n; k++) outros.push((this.viewer + k) % n);
    const cwm = this.cwBase * this.escalaLeque;
    const sw = Math.max(this.cwBase * 1.6, 96);
    const sh = cwm * 1.42 + this.cwBase * 0.55;
    const rx = Math.max(10, W / 2 - sw / 2 - 4);
    const ry = Math.max(10, H / 2 - sh / 2 - 4);
    const m = outros.length;
    const emPe = H > W * 1.2;
    const meio = (emPe ? [0, 0, 60, 110, 125, 145] : [0, 0, 70, 110, 110, 110])[m] || 110;
    const angulos = m === 1 ? [90] : outros.map((_, k) => 90 + meio - (k * 2 * meio) / (m - 1));
    this.$('#assentos').innerHTML = outros
      .map((i, k) => {
        const p = v.jogadores[i];
        const d = info(p);
        let pos = '';
        if (!this.assentosEmLinha) {
          const a = (angulos[k] * Math.PI) / 180;
          pos = `left:${W / 2 + rx * Math.cos(a)}px;top:${H / 2 - ry * Math.sin(a)}px`;
        }
        const qtd = Math.min(d.cartas, 14);
        const leque = d.leque !== undefined ? d.leque : d.abertas ? this.lequeAberto(d.abertas, cwm, this.assentosEmLinha ? null : W / 2 + rx * Math.cos((angulos[k] * Math.PI) / 180), W) : Array.from({ length: qtd }, (_, j) => {
          const mm = j - (qtd - 1) / 2;
          return htmlVerso('', `transform: translateX(${mm * cwm * 0.2}px) rotate(${mm * 5}deg)`);
        }).join('');
        const nivel = this.niveis[i];
        const cls = [d.fora ? 'fora' : '', d.vez ? 'vez' : '', d.classe || ''].join(' ');
        return `<div class="assento ${cls}" data-i="${i}" style="${pos}">
          <div class="leque">${leque}</div>
          <div class="placa">${avatar(p.nome, this.fotos.get(i), nivel)}${v.dealer === i ? '<span class="dealer">D</span>' : ''}<span class="nome">${esc(p.nome)}</span><span class="copos">${this.copos.has(i) ? `🍺${this.copos.get(i)}` : ''}</span>${d.extra || ''}</div>
        </div>`;
      })
      .join('');
  }

  // Mão à mostra: cartas pequenas, só com valor e naipe bem legíveis.
  // abertas: [{ carta, pronto }]
  // x: centro do lugar na mesa de largura W, para a mão não sair da tela.
  lequeAberto(abertas, cwm, x = null, W = 0) {
    const n = abertas.length;
    const meia = ((n - 1) * cwm * 0.45 + cwm) / 2;
    const desvio = x === null ? 0 : Math.max(meia - x, Math.min(W - meia - x, 0));
    return abertas
      .map(({ carta: c, pronto }, j) => {
        const cor = c.coringa ? 'coringa' : c.naipe === 'C' || c.naipe === 'O' ? 'vermelha' : '';
        const rosto = c.coringa ? '★' : `${NOME_VALOR[c.valor] || c.valor}${naipe(c.naipe)}`;
        return `<div class="carta aberta ${cor} ${pronto ? 'pronta' : ''}" style="transform: translateX(${desvio + (j - (n - 1) / 2) * cwm * 0.45}px)"><span${c.valor === 10 ? ' class="dez"' : ''}>${rosto}</span></div>`;
      })
      .join('');
  }

  ajustarSobreposicao(mao, n, max = 0.8) {
    const cw = this.cwBase;
    const largura = mao.clientWidth - 8;
    let f = n > 1 ? (largura / cw - 1) / (n - 1) : 1;
    f = Math.max(0.2, Math.min(max, f));
    mao.style.setProperty('--sobre', `${(f - 1) * cw}px`);
  }

  // Placar escrito à mão. linhas: [{ nome, hist, cls }]
  renderPlacarPapel(linhas, subtitulo = '') {
    const html = linhas
      .map((l, k) => {
        const vis = l.hist.slice(-5);
        const nums = vis.map((x, j) => (j < vis.length - 1 ? `<s>${x}</s>` : `<b>${x}</b>`)).join(' ');
        return `<div class="linha-placar ${l.cls || ''}" style="transform: rotate(${giro(k * 7 + 3, 1.2)}deg)"><span class="nome">${esc(l.nome)}</span><span class="pts">${nums}${l.extra || ''}</span></div>`;
      })
      .join('');
    this.$('#placar').innerHTML = `<div class="papel"><div class="papel-titulo">Placar${subtitulo ? ` <small>${subtitulo}</small>` : ''}</div>${html}</div>`;
  }

  // -------------------------------------------------------------------------
  // Posições e animações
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
    if (!p) return null;
    const c = p.querySelector('.carta:last-child') || p;
    return this.rectDe(c);
  }

  rectJogador(i) {
    if (i === this.viewer) {
      const r = this.$('#mao').getBoundingClientRect();
      return this.rectCentrado(r.left + r.width / 2, r.bottom - this.cwBase * 0.71 - 4, this.cwBase);
    }
    const l = this.$(`.assento[data-i="${i}"] .leque`);
    if (!l) return null;
    const r = l.getBoundingClientRect();
    return this.rectCentrado(r.left + r.width / 2, r.top + r.height / 2, this.cwBase * this.escalaLeque);
  }

  htmlVoo(carta) {
    return carta ? htmlCarta(carta, 'voando') : htmlVerso('voando');
  }

  voar({ carta = null, de, para, duracao = 420, atraso = 0, giroDe = 0, giroPara = 0 }) {
    const camada = this.$('#voo');
    if (!camada || !de || !para) return Promise.resolve();
    const tmp = document.createElement('div');
    tmp.innerHTML = this.htmlVoo(carta);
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

  // O grito: letras grandes saindo de quem pediu.
  async gritar(i, texto) {
    const r = this.rectJogador(i);
    const camada = this.$('#voo');
    if (!r || !camada) return;
    const el = document.createElement('div');
    el.className = 'grito';
    el.textContent = texto;
    camada.appendChild(el);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const x = r.left + r.width / 2 - W / 2;
    const y = r.top + r.height / 2 - H * 0.42;
    vibrar(120);
    await el
      .animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(0.15) rotate(-12deg)`, opacity: 0 },
          { transform: 'translate(0, 0) scale(1.18) rotate(-7deg)', opacity: 1, offset: 0.25 },
          { transform: 'translate(0, 0) scale(1) rotate(-5deg)', opacity: 1, offset: 0.35 },
          { transform: 'translate(0, 0) scale(1) rotate(-5deg)', opacity: 1, offset: 0.8 },
          { transform: 'translate(0, 0) scale(1.1) rotate(-5deg)', opacity: 0 },
        ],
        { duration: 1500, easing: 'ease-out' }
      )
      .finished.catch(() => {});
    el.remove();
  }

  // Distribui cartas do ponto `origem` para cada jogador, uma por vez.
  async animarDistribuicao(ordem, porJogador, origem) {
    const destinos = new Map(ordem.map((i) => [i, this.rectJogador(i)]));
    const voos = [];
    let atraso = 0;
    const passo = Math.max(14, (32 * 9 * 4) / (porJogador * ordem.length)) * this.escalaAnim;
    for (let k = 0; k < porJogador; k++) {
      for (const i of ordem) {
        voos.push(this.voar({ de: origem, para: destinos.get(i), duracao: 300, atraso }));
        atraso += passo;
      }
    }
    await Promise.all(voos);
  }

  animarEntradaMao() {
    const mao = this.$('#mao');
    if (!mao) return;
    [...mao.children].forEach((el, k) =>
      el.animate([{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], {
        duration: 220,
        delay: k * 22,
        fill: 'backwards',
      })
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

  // Anima os filhos de um contêiner para as novas posições (FLIP).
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

  // Reordena a mão com animação a partir das posições antigas (por data-id).
  animarReordenacao(antes) {
    for (const el of this.$('#mao').querySelectorAll('.carta')) {
      const a = antes.get(el.dataset.id);
      if (!a) continue;
      const r = el.getBoundingClientRect();
      el.animate([{ translate: `${a.left - r.left}px ${a.top - r.top}px` }, { translate: '0 0' }], {
        duration: 260,
        easing: 'cubic-bezier(.3,.8,.3,1)',
      });
    }
  }

  posicoesDaMao() {
    return new Map([...this.$('#mao').querySelectorAll('.carta')].map((el) => [el.dataset.id, el.getBoundingClientRect()]));
  }

  // Contorno pontilhado onde a carta arrastada vai entrar na mão.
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

  removerVaga(animar = true) {
    const mao = this.$('#mao');
    const vaga = mao && mao.querySelector('.vaga');
    if (!vaga) return;
    if (!animar) {
      vaga.remove();
      return;
    }
    this.flip(mao, () => {
      vaga.remove();
      this.ajustarSobreposicao(mao, mao.children.length);
    });
  }

  indiceDaVaga() {
    const filhos = [...this.$('#mao').children];
    const i = filhos.findIndex((k) => k.classList.contains('vaga'));
    return i < 0 ? null : i;
  }

  // Começa a arrastar uma carta da mão: ela sai da fileira e deixa uma vaga.
  pegarCartaDaMao(el) {
    const r = el.getBoundingClientRect();
    const vaga = document.createElement('div');
    vaga.className = 'vaga';
    el.parentNode.insertBefore(vaga, el);
    el.classList.remove('selecionada');
    el.classList.add('arrastada');
    el.style.left = r.left + 'px';
    el.style.top = r.top + 'px';
    this.$('#voo').appendChild(el);
  }

  moverArrastada(g, ev) {
    const dx = ev.clientX - g.x;
    const dy = ev.clientY - g.y;
    g.el.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-12, Math.min(12, dx * 0.04))}deg) scale(1.06)`;
  }

  sobreAMao(ev) {
    const zona = this.$('#zona-mao').getBoundingClientRect();
    return ev.clientY > zona.top - this.cwBase * 0.6;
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

  // Solta uma carta arrastada dentro da mão, na posição da vaga.
  soltarNaMao(g, ordem) {
    const idx = this.indiceDaVaga();
    const de = this.rectDe(g.el);
    g.el.remove();
    const nova = ordem.filter((x) => x !== g.id);
    nova.splice(idx === null ? nova.length : idx, 0, g.id);
    return { nova, de };
  }

  animarDe(el, de) {
    if (!el || !de) return;
    const r = el.getBoundingClientRect();
    el.animate([{ translate: `${de.left - r.left}px ${de.top - r.top}px` }, { translate: '0 0' }], {
      duration: 180,
      easing: 'ease-out',
    });
  }

  // -------------------------------------------------------------------------
  // Pedidos aos jogadores humanos (vários no mesmo aparelho)
  // -------------------------------------------------------------------------
  pedir(jogador, modo, dados = null) {
    return new Promise((resolve, reject) => {
      this.fila.push({ jogador, modo, dados, resolve, reject });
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
        this.aoTrocarVisao();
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
    this.dados = r.dados;
    this.ligarRelogio(r);
    this.render();
  }

  // --- Tempo por jogada -------------------------------------------------------
  // Diz se o pedido continua a mesma jogada (o tempo não recomeça).
  mesmaJogada() {
    return false;
  }

  // O que fazer quando o tempo acaba (cada jogo define).
  jogadaAutomatica() {
    return undefined;
  }

  ligarRelogio(r) {
    clearInterval(this.tRelogio);
    if (!this.tempo) return;
    const agora = Date.now();
    const total = this.tempo * 1000;
    if (this.prazo && this.mesmaJogada(r)) this.prazo = Math.max(this.prazo, agora + 8000);
    else this.prazo = agora + total;
    let avisou = false;
    const bater = () => {
      const el = this.$('#relogio');
      if (this.atual !== r || !el) {
        clearInterval(this.tRelogio);
        return;
      }
      const resta = this.prazo - Date.now();
      el.hidden = false;
      el.classList.toggle('acabando', resta <= 10000);
      el.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, resta / total))})`;
      el.lastElementChild.textContent = Math.max(0, Math.ceil(resta / 1000));
      if (resta <= 10000 && !avisou) {
        avisou = true;
        vibrar(60);
      }
      if (resta > 0) return;
      this.cancelarGesto();
      const valor = this.jogadaAutomatica(r);
      if (valor === undefined) return;
      this.toast('Tempo esgotado', 1300);
      this.responder(valor);
    };
    this.tRelogio = setInterval(bater, 250);
    bater();
  }

  desligarRelogio() {
    clearInterval(this.tRelogio);
    const el = this.$('#relogio');
    if (el) el.hidden = true;
  }

  // Desfaz um arrasto em andamento.
  cancelarGesto() {
    const g = this.gesto;
    this.gesto = null;
    this.vaga = null;
    this.arrastando = false;
    if (g && g.ativo && g.el) g.el.remove();
  }

  responder(valor) {
    const r = this.atual;
    if (!r) return;
    this.desligarRelogio();
    this.atual = null;
    this.modo = 'espera';
    this.dados = null;
    if (this.multi && this.deveEsconder(r, valor)) this.maoVisivel = false;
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

  cancelar() {
    if (this.cerveja) this.cerveja.fechar();
    this.desligarRelogio();
    const pendentes = [this.atual, ...this.fila].filter(Boolean);
    this.atual = null;
    this.fila = [];
    for (const t of [...this.furando]) t(false);
    this.partida = null;
    if (ativa === this) ativa = null;
    for (const p of pendentes) p.reject(new Cancelada());
  }

  // -------------------------------------------------------------------------
  // Modais
  // -------------------------------------------------------------------------
  // Online, o resumo fecha sozinho depois de alguns segundos, para ninguém travar a mesa.
  mostrarResumo({ titulo, corpo, botao }) {
    const camada = this.$('#camada');
    camada.innerHTML = `<div class="modal"><div class="caixa resumo">
      <h2>${esc(titulo)}</h2>
      ${corpo}
      <button class="botao principal grande" id="continuar">${botao}</button>
    </div></div>`;
    return new Promise((resolve) => {
      const btn = camada.querySelector('#continuar');
      let timer = null;
      const fechar = () => {
        clearInterval(timer);
        camada.innerHTML = '';
        resolve();
      };
      btn.addEventListener('click', fechar);
      if (this.online) {
        let resta = this.espectador ? 6 : 15;
        timer = setInterval(() => {
          resta--;
          if (resta <= 0 || !btn.isConnected) fechar();
          else btn.textContent = `${botao} (${resta})`;
        }, 1000);
      }
    });
  }

  // linhas: [{ nome, texto, voce }]
  mostrarFimBase({ titulo, classe = '', linhas, stats }) {
    const placar = linhas
      .map((l) => `<tr class="${l.voce ? 'voce' : ''}"><td>${esc(l.nome)}</td><td>${l.texto}</td></tr>`)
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
    if (ativa === this) ativa = null;
    return new Promise((resolve) => {
      camada.querySelector('#novamente').addEventListener('click', () => resolve('novamente'));
      camada.querySelector('#menu').addEventListener('click', () => resolve('menu'));
    });
  }

  tituloFim(vencedores, empate = false) {
    const nomes = (lista) => lista.map((i) => esc(this.partida.jogadores[i].nome)).join(' e ');
    if (!this.multi) {
      const h = this.humanos[0];
      if (vencedores && vencedores.includes(h)) return { titulo: empate ? 'Empate!' : '🏆 Você venceu!', classe: 'vitoria' };
      return { titulo: 'Você perdeu', classe: '' };
    }
    if (vencedores && vencedores.length) {
      return {
        titulo: empate ? `Empate: ${nomes(vencedores)}` : `🏆 ${nomes(vencedores)} ${vencedores.length > 1 ? 'venceram' : 'venceu'}!`,
        classe: vencedores.some((i) => this.ehHumano(i)) ? 'vitoria' : '',
      };
    }
    return { titulo: 'Os bots venceram', classe: '' };
  }
}
