// ui-ultima.js — interface do Última! (estende a mesa comum).
import { MesaBase, htmlVerso, esc, esperar, vibrar, giro, Cancelada } from './comum.js';
import { MODOS, LIMITE_SEMDO, pedeCor, pedeAlvo } from './ultima.js';

export const REGRAS_ULTIMA = `
<h2>Última!</h2>
<h3>Objetivo</h3>
<p>Ficar sem cartas. Cada um começa com 7. Na sua vez, jogue uma carta da mesma cor, do mesmo número ou da mesma figura da que está na mesa. O curinga serve sempre, e você escolhe a cor.</p>
<h3>Não tem carta?</h3>
<p>Compre uma. Se ela servir, pode jogar na hora ou passar.</p>
<h3>Última!</h3>
<p>Ficou com uma carta só? Toque em <b>Última!</b> antes de jogar a penúltima, ou bem rápido depois. Se alguém tocar em <b>Pegar!</b> primeiro, você compra 2.</p>
<h3>Figuras</h3>
<ul>
<li><b>Pula:</b> o próximo perde a vez.</li>
<li><b>Volta:</b> o jogo muda de sentido. Com 2 pessoas, você joga de novo.</li>
<li><b>+2, +4…</b> o próximo compra e perde a vez.</li>
<li><b>Pula todos:</b> você joga de novo.</li>
<li><b>Limpa:</b> descarta todas as suas cartas daquela cor.</li>
<li><b>Até a cor:</b> você escolhe uma cor, e o próximo compra até sair uma carta dela.</li>
<li><b>Troca:</b> troca de mão com quem você escolher.</li>
</ul>
<h3>Variações</h3>
<ul>
<li><b>Clássico:</b> números, pula, volta, +2, curinga e curinga +4. O +4 pode ser jogado a qualquer momento.</li>
<li><b>Sem dó:</b> tem +4 colorido, +6, +10, limpa e até a cor. O castigo sempre acumula, você compra até sair uma que sirva, o 7 troca as mãos e o 0 gira. Chegou a ${LIMITE_SEMDO} cartas, está fora da rodada.</li>
<li><b>Dois lados:</b> a carta <b>Vira</b> muda todas as cartas para a outra face, com +5, pula todos e até a cor. Dá para ver as costas das cartas dos outros.</li>
<li><b>Canhão:</b> em vez de comprar, você aciona o canhão. Quase metade das vezes não sai nada; nas outras, saem de 1 a 7 cartas. A carta de canhão dispara no próximo.</li>
<li><b>Só curingas:</b> toda carta serve sempre.</li>
</ul>
<h3>Regras da casa</h3>
<ul>
<li><b>Acumular:</b> quem recebe um + pode jogar outro igual ou maior e passar a soma adiante.</li>
<li><b>7 e 0:</b> o 7 troca de mão com alguém; o 0 faz todas as mãos girarem.</li>
<li><b>Cortar:</b> quem tem uma carta igual à que caiu pode jogar fora da vez. O jogo segue dela.</li>
<li><b>Comprar até servir:</b> em vez de uma só.</li>
<li><b>Duplas:</b> com 4, os parceiros ficam de frente e ganham juntos.</li>
</ul>
<h3>Tempo</h3>
<p>Cada jogada tem 30 segundos (dá para desligar no menu). Se acabar, o jogo compra ou passa por você.</p>
<h3>Controles</h3>
<p>Arraste a carta para a mesa ou toque duas vezes nela. Toque no monte para comprar.</p>`;

// As cores são da casa: cada uma tem um desenho, para não depender só da cor.
export const CORES = [
  [['Pimenta', 'pimenta'], ['Limão', 'limao'], ['Chopp', 'chopp'], ['Azulejo', 'azulejo']],
  [['Caju', 'pimenta'], ['Menta', 'limao'], ['Laranja', 'chopp'], ['Uva', 'azulejo']],
];
const DESENHOS = {
  pimenta: '<path d="M20 3c1.500 2 1.300 4 0 5.500 5 2 6 8 2 13C18.500 26 11 29.500 3.500 29c7-2.500 9.500-6.500 9.700-12 .1-4 1.300-7 4.600-8.400C17 6.500 17.500 4.300 20 3z"/>',
  limao: '<path fill-rule="evenodd" d="M16 2.500a13.500 13.500 0 1 0 0 27 13.500 13.500 0 0 0 0-27zM14.700 6v7.500L9.400 8.200A10 10 0 0 1 14.700 6zm2.600 0a10 10 0 0 1 5.300 2.200l-5.300 5.300zM7.500 10l5.400 5.300H5.800A10 10 0 0 1 7.500 10zm17 0a10 10 0 0 1 1.700 5.300h-7.100zM5.800 17.300h7.100L7.500 22.600a10 10 0 0 1-1.700-5.300zm13.300 0h7.100a10 10 0 0 1-1.700 5.300zm-4.400 1.800v7.100a10 10 0 0 1-5.300-1.800zm2.600 0 5.300 5.300a10 10 0 0 1-5.300 1.800z"/>',
  chopp: '<path fill-rule="evenodd" d="M7 6.500C7 4 9.500 2.500 12 3.300 14 1.500 18 1.700 19.500 3.800 22 3.500 24 5 24 7.500v1.200h2.500A3.500 3.500 0 0 1 30 12.200v8a3.500 3.500 0 0 1-3.500 3.500H24V27a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9.500C5 8 6 6.800 7 6.500zM24 12v8.400h2.300V12zM9 14v11.500h2V14zm4.500 0v11.500h2V14zm4.500 0v11.500h2V14z"/>',
  azulejo: '<path fill-rule="evenodd" d="M16 1.500c3 5.500 9 11.500 14.500 14.500C25 19 19 25 16 30.500 13 25 7 19 1.500 16 7 13 13 7 16 1.500zm0 8.500a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>',
};
export const desenhoCor = (cor, lado = 0) => `<svg class="np" viewBox="0 0 32 32" aria-hidden="true">${DESENHOS[CORES[lado][cor][1]]}</svg>`;
export const nomeCor = (cor, lado = 0) => CORES[lado][cor][0];

const seta = 'M4 12h17l-5-5 3-3 10 10-10 10-3-3 5-5H4z';
const ICONES = {
  pula: '<path fill-rule="evenodd" d="M16 2a14 14 0 1 0 0 28 14 14 0 0 0 0-28zM6 16a10 10 0 0 1 16-8L8 22a10 10 0 0 1-2-6zm4 8L24 10a10 10 0 0 1-14 14z"/>',
  volta: `<g transform="translate(1 -5) scale(.94)"><path d="${seta}"/></g><g transform="translate(31 37) rotate(180) scale(.94)"><path d="${seta}"/></g>`,
  todos: '<path d="M4 4h6l9 12-9 12H4l8-12zm11 0h6l9 12-9 12h-6l8-12z"/>',
  limpa: '<path d="M21 2l4 2-6.500 11 3 1.800-1.700 3L9 13.600l1.700-3 3.300 2zM8 15.500 18.500 21.600C17 25 15 28 12 30.500l-2.500-1.500 2-3-3.500 2-2.300-1.300 2-3-3.700 1.800L2 24c3-2 5-5 6-8.500z"/>',
  vira: '<path fill-rule="evenodd" d="M4 4h11v24H4zm3 3v18h5V7z"/><path d="M17 4h11v24H17z"/>',
  ateCor: '<path d="M16 2a14 14 0 0 1 14 14H16z"/><path d="M30 16a14 14 0 0 1-14 14V16z" opacity=".75"/><path d="M16 30A14 14 0 0 1 2 16h14z" opacity=".5"/><path d="M2 16A14 14 0 0 1 16 2v14z" opacity=".28"/>',
  troca: '<path d="M3 8h17V3l9 7.500-9 7.500v-5H3zM29 24H12v5l-9-7.500L12 14v5h17z"/>',
  tiro: '<path d="m16 1 3 8 7.500-4.500L23 12l8 3-8 3.500 4 7.500-7.500-3.500L16 31l-3-8.500L5.500 26 9 18.500 1 15l8.500-3L6 4.500 13 9z"/>',
};
const NOMES = { pula: 'Pula', volta: 'Volta', todos: 'Pula todos', limpa: 'Limpa', vira: 'Vira', ateCor: 'Até a cor', troca: 'Troca', coringa: 'Curinga', tiro: 'Canhão' };
const icone = (t) => `<svg class="np" viewBox="0 0 32 32" aria-hidden="true">${ICONES[t]}</svg>`;

export function nomeFace(f, lado = 0) {
  const o = f.tipo === 'n' ? f.num : f.tipo === 'mais' ? `+${f.qt}` : f.tipo === 'voltaMais' ? `Volta +${f.qt}` : NOMES[f.tipo];
  return f.cor === null ? `${f.tipo === 'mais' ? 'Curinga ' : ''}${o}` : `${o} de ${nomeCor(f.cor, lado)}`;
}

// Carta: rótulo grande num porta-copos e o desenho da cor nos cantos.
export function htmlFace(f, { lado = 0, classes = '', estilo = '', escolhida = null } = {}) {
  const curto = f.tipo === 'n' ? f.num : f.tipo === 'mais' || f.tipo === 'voltaMais' ? `+${f.qt}` : f.tipo === 'coringa' ? '★' : icone(f.tipo);
  const longo = f.tipo === 'voltaMais' ? `<small>${icone('volta')}</small>+${f.qt}` : f.tipo === 'tiro' ? `${icone('tiro')}<small>×${f.qt}</small>` : curto;
  const cor = f.cor === null ? (escolhida === null ? 'curinga' : `curinga pediu c${escolhida}`) : `c${f.cor}`;
  const canto = f.cor === null ? '' : desenhoCor(f.cor, lado);
  return `<div class="carta uc ${cor} ${lado ? 'escuro' : ''} ${f.tipo === 'n' && (f.num === 6 || f.num === 9) ? 'sublinha' : ''} ${classes}" ${f.id === undefined ? '' : `data-id="${f.id}"`} role="img" aria-label="${nomeFace(f, lado)}"${estilo ? ` style="${estilo}"` : ''}><span class="canto">${curto}${canto}</span><span class="bolacha">${longo}</span><span class="canto inv">${curto}${canto}</span></div>`;
}

export class UIUltima extends MesaBase {
  get divisores() {
    return [5.6, 8];
  }
  get alturas() {
    return [0.105, 0.165];
  }

  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.modo = 'espera';
    this.selecionada = null;
    this.gritou = false;
    this.escolha = null; // { id, passo: 'cor' | 'alvo', cor }
    this.distribuindo = false;
    this.arrastando = false;
    this.elSolto = null;
    this.mostra = null; // mãos abertas no fim da rodada
    this.historico = partida.times.map((t) => [t.pontos]);
    this.anteriores = [];
    this.montarMesa({
      partida,
      humanos,
      niveis,
      escala,
      aoSair,
      regras: REGRAS_ULTIMA,
      classeMesa: 'mesa-ultima',
      centro: '<div class="centro-ultima" id="centro" data-pilha="centro"></div>',
    });
    this.$('#acoes').addEventListener('click', (ev) => {
      const a = ev.target.closest('[data-acao]')?.dataset.acao;
      if (!a || this.modo !== 'jogar') return;
      if (a === 'jogar' && this.selecionada !== null) this.jogarCarta(this.selecionada);
      else if (a === 'comprar' || a === 'passar') this.responder({ tipo: a });
      else if (a === 'ultima') {
        this.gritou = !this.gritou;
        this.render();
      }
    });
    this.$('#centro').addEventListener('click', (ev) => {
      if (ev.target.closest('#compra') && this.modo === 'jogar' && this.dados.podeComprar) this.responder({ tipo: 'comprar' });
    });
    this.$('#painel').addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || !this.escolha) return;
      if (b.dataset.voltar !== undefined) {
        this.escolha = null;
        this.render();
      } else if (b.dataset.cor) this.jogarCarta(this.escolha.id, { cor: Number(b.dataset.cor) });
      else if (b.dataset.alvo) this.jogarCarta(this.escolha.id, { alvo: Number(b.dataset.alvo) });
    });
    this.render();
  }

  aoTrocarVisao() {
    this.selecionada = null;
  }
  deveEsconder() {
    return true;
  }
  // Comprar e depois decidir se joga é a mesma vez.
  mesmaJogada(r) {
    return !!(r.dados && r.dados.podePassar);
  }

  iniciarPedido(r) {
    this.selecionada = null;
    this.escolha = null;
    if (!r.dados.podePassar) this.gritou = false;
    if (r.dados.comprada !== null) this.selecionada = r.dados.comprada;
    super.iniciarPedido(r);
  }

  responder(valor) {
    this.selecionada = null;
    this.escolha = null;
    super.responder(valor);
  }

  jogadaAutomatica(r) {
    if (r.dados.podePassar) return { tipo: 'passar' };
    if (r.dados.podeComprar) return { tipo: 'comprar' };
    return { tipo: 'carta', id: r.dados.legais[0] };
  }

  criarAgenteHumano(indice) {
    return {
      jogarUltima: (v) => this.pedir(indice, 'jogar', { legais: v.legais, podeComprar: v.podeComprar, podePassar: v.podePassar, comprada: !v.podeComprar && v.legais.length === 1 ? v.legais[0] : null }),
      reagirUltima: (v, sinal) => this.pedirReacao(indice, v, sinal),
    };
  }

  // Botão grande por alguns segundos: gritar, pegar ou cortar.
  pedirReacao(jogador, v, sinal) {
    return new Promise((resolve) => {
      const area = this.$('#furar');
      if (!area) return resolve(null);
      const { cortes, pegar, gritar, exposto, ms } = v.reacao;
      const caixa = document.createElement('div');
      caixa.className = 'furar-caixa';
      const carta = cortes.length ? v.mao.find((c) => c.id === cortes[0]) : null;
      caixa.innerHTML = `
        ${this.multi ? `<div class="furar-nome">${esc(this.nome(jogador))}</div>` : ''}
        ${gritar ? '<button class="botao bater grande" data-r="gritar">Última!</button>' : ''}
        ${carta ? `${htmlFace(carta, { lado: v.lado })}<button class="botao bater grande" data-r="cortar">Cortar!</button>` : ''}
        ${pegar ? `<div class="furar-nome">${esc(this.nome(exposto))} não gritou</div><button class="botao bater grande" data-r="pegar">Pegar!</button>` : ''}
        <div class="barra"><div class="barra-fill" style="animation-duration:${ms}ms"></div></div>`;
      area.appendChild(caixa);
      let feito = false;
      const terminar = (valor) => {
        if (feito) return;
        feito = true;
        caixa.remove();
        this.furando.delete(terminar);
        resolve(valor || null);
      };
      this.furando.add(terminar);
      caixa.addEventListener('pointerdown', (ev) => {
        const b = ev.target.closest('[data-r]');
        if (!b) return;
        ev.preventDefault();
        terminar(b.dataset.r === 'cortar' ? { tipo: 'cortar', id: cortes[0] } : { tipo: b.dataset.r });
      });
      if (sinal) sinal.addEventListener('abort', () => terminar(null), { once: true });
      vibrar(gritar ? [90, 50, 90] : 60);
    });
  }

  // --- Desenho ----------------------------------------------------------------
  htmlVoo(carta) {
    return carta ? htmlFace(carta, { lado: this.ladoVisto || 0, classes: 'voando' }) : htmlVerso('voando');
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.partida.visaoDe(this.viewer);
    if (!v) return;
    this.ladoVisto = v.lado;
    this.renderAssentos(v, (p) => {
      const maos = this.mostra && this.mostra[p.indice];
      const lista = maos || (this.distribuindo ? [] : p.costas);
      return {
        cartas: this.distribuindo || p.eliminado ? 0 : Math.min(9, p.nCartas), // o número ao lado do nome diz o total
        leque: lista ? this.lequeFaces(lista, maos ? v.lado : 1 - v.lado) : undefined,
        fora: p.eliminado,
        vez: v.vez === p.indice,
        classe: v.opcoes.duplas && p.time === v.time ? 'parceiro' : '',
        extra: p.eliminado ? '<b class="soma">fora</b>' : `<b class="soma ${p.nCartas === 1 ? 'uma' : ''}">${p.nCartas}</b>`,
      };
    });
    this.renderCentro(v);
    this.renderPainel(v);
    this.renderZonaMao(v);
    this.renderPlacar(v);
  }

  lequeFaces(lista, lado) {
    const vis = lista.slice(0, 12);
    const w = this.cwBase * this.escalaLeque;
    const passo = Math.min(0.3, 2.4 / Math.max(1, vis.length)) * w;
    return vis.map((f, j) => htmlFace({ ...f, id: undefined }, { lado, estilo: `transform: translateX(${(j - (vis.length - 1) / 2) * passo}px)` })).join('');
  }

  renderCentro(v) {
    const comprar = this.modo === 'jogar' && this.maoVisivel && this.dados.podeComprar;
    const semSaida = comprar && !v.legais.length;
    const pilha = this.anteriores.slice(-2).map((c) => htmlFace({ ...c, id: undefined }, { lado: v.lado, estilo: `transform: rotate(${giro(c.id + 5, 16)}deg)` })).join('');
    this.$('#centro').innerHTML = `
      <svg class="roda ${v.dir > 0 ? '' : 'ao-contrario'}" viewBox="0 0 200 120" aria-label="${v.dir > 0 ? 'Sentido horário' : 'Sentido anti-horário'}"><path d="M36 22C70 4 130 4 164 22"/><path d="m158 10 12 15-19 3z" class="ponta"/><path d="M164 98c-34 18-94 18-128 0"/><path d="m42 110-12-15 19-3z" class="ponta"/></svg>
      <button class="compra ${comprar ? 'pode' : ''} ${semSaida ? 'chama' : ''}" id="compra" ${comprar ? '' : 'disabled'} aria-label="Comprar">${v.nMonte ? htmlVerso() : '<div class="carta vazia"></div>'}</button>
      <div class="descarte" id="descarte">${pilha}${v.topo && !this.distribuindo ? htmlFace(v.topo, { lado: v.lado, escolhida: v.topo.cor === null ? v.cor : null, estilo: `transform: rotate(${giro(v.topo.id + 5, 6)}deg)` }) : ''}</div>
      <div class="cor-atual ${v.cor === null ? '' : `c${v.cor}`} ${v.lado ? 'escuro' : ''}">${v.pendente ? `<b class="pendente">+${v.pendente}</b>` : v.cor === null ? (v.opcoes.modo === 'curingas' ? '' : 'Qualquer cor') : `${desenhoCor(v.cor, v.lado)}${nomeCor(v.cor, v.lado)}`}</div>`;
    this.$('#centro').classList.toggle('destino', this.modo === 'jogar' && this.maoVisivel);
  }

  renderPainel(v) {
    const painel = this.$('#painel');
    if (this.resultado) {
      painel.innerHTML = this.resultado;
      return;
    }
    const e = this.escolha;
    if (!e || this.modo !== 'jogar') {
      painel.innerHTML = '';
      return;
    }
    const corpo =
      e.passo === 'cor'
        ? `<b class="painel-titulo">Qual cor?</b><div class="cores">${[0, 1, 2, 3].map((c) => `<button class="cor-botao c${c} ${v.lado ? 'escuro' : ''}" data-cor="${c}">${desenhoCor(c, v.lado)}<span>${nomeCor(c, v.lado)}</span></button>`).join('')}</div>`
        : `<b class="painel-titulo">Trocar de mão com quem?</b><div class="linha-botoes quebra">${v.jogadores
            .filter((p) => p.indice !== this.viewer && !p.eliminado)
            .map((p) => `<button class="botao principal" data-alvo="${p.indice}">${esc(p.nome)} (${p.nCartas})</button>`)
            .join('')}</div>`;
    painel.innerHTML = `<div class="painel-decisao">${corpo}<button class="botao pequeno" data-voltar>Escolher outra carta</button></div>`;
  }

  renderZonaMao(v) {
    this.$('#eu-nome').textContent = this.multi && this.maoVisivel ? this.nome(this.viewer) : '';
    this.$('#zona-mao').classList.toggle('vez', v.vez === this.viewer && this.maoVisivel);
    const b = [];
    if (this.modo === 'jogar' && this.maoVisivel && !this.escolha) {
      if (v.mao.length === 2 && v.legais.length) b.push(`<button class="botao ${this.gritou ? 'ligado' : 'bater'}" data-acao="ultima" aria-pressed="${this.gritou}">${this.gritou ? 'Última! ✓' : 'Última!'}</button>`);
      if (this.dados.podePassar) b.push('<button class="botao" data-acao="passar">Passar</button>');
      if (this.dados.podeComprar) b.push(`<button class="botao" data-acao="comprar">${v.pendente ? `Comprar ${v.pendente}` : v.opcoes.modo === 'canhao' ? 'Canhão' : 'Comprar'}</button>`);
      if (this.selecionada !== null) b.push('<button class="botao principal" data-acao="jogar">Jogar</button>');
    }
    this.$('#acoes').innerHTML = b.join('');
    this.renderMao(v);
  }

  renderMao(v = null) {
    if (!this.partida || this.arrastando) return;
    v = v || this.partida.visaoDe(this.viewer);
    const mao = this.$('#mao');
    const cartas = this.distribuindo ? [] : v.mao;
    const ordem = (c) => (c.cor === null ? 900 : c.cor * 100) + (c.tipo === 'n' ? c.num : 20 + (c.qt || 0) + c.tipo.length);
    const lista = cartas.slice().sort((a, b) => ordem(a) - ordem(b) || a.id - b.id);
    const serve = this.modo === 'jogar' ? new Set(v.legais) : null;
    const n = lista.length;
    const duas = n > 11;
    mao.classList.add('mao-ultima');
    mao.classList.toggle('duas', duas);
    const html = (c) => (this.maoVisivel ? htmlFace(c, { lado: v.lado, classes: `${this.selecionada === c.id ? 'selecionada' : ''} ${serve && !serve.has(c.id) ? 'nao-serve' : ''}` }) : htmlVerso());
    if (duas) {
      const m = Math.ceil(n / 2);
      mao.innerHTML = `<div class="fileira">${lista.slice(0, m).map(html).join('')}</div><div class="fileira">${lista.slice(m).map(html).join('')}</div>`;
      this.ajustarSobreposicao(mao, m, 0.86);
    } else {
      mao.innerHTML = lista.map(html).join('');
      this.ajustarSobreposicao(mao, n, 1.06);
    }
  }

  nomeTime(v, t) {
    return v.times[t].membros.map((m) => this.nome(m)).join(' e ');
  }

  renderPlacar(v) {
    const alvo = v.opcoes.vitorias;
    this.renderPlacarPapel(
      v.times.map((t, k) => ({ nome: this.nomeTime(v, k), hist: this.historico[k].slice(-3), cls: v.vez !== null && v.jogadores[v.vez].time === k ? 'vez' : '' })),
      `${MODOS[v.opcoes.modo].nome.toLowerCase()}, ${alvo === 1 ? '1 rodada' : `${alvo} vitórias`}`
    );
  }

  // --- Toque e arrasto ------------------------------------------------------
  aoPressionar(ev) {
    if (ev.button > 0 || this.gesto) return;
    const el = ev.target.closest('#mao .carta:not(.verso)');
    if (el && this.maoVisivel) this.gesto = { id: Number(el.dataset.id), el, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, ativo: false };
  }

  podeJogar(id) {
    return this.modo === 'jogar' && this.dados.legais.includes(id);
  }

  aoMover(ev) {
    const g = this.gesto;
    if (!g || ev.pointerId !== g.pid) return;
    if (!g.ativo) {
      if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 8 || !this.podeJogar(g.id)) return;
      const w = g.el.getBoundingClientRect().width;
      this.pegarCartaDaMao(g.el);
      g.el.style.setProperty('--cw', `${w}px`);
      g.ativo = true;
      this.arrastando = true;
    }
    ev.preventDefault();
    this.moverArrastada(g, ev);
    g.sobre = ev.clientY < this.$('#zona-mao').getBoundingClientRect().top - 10;
    this.$('#centro').classList.toggle('alvo', g.sobre);
  }

  aoSoltar(ev, cancelado) {
    const g = this.gesto;
    if (!g || ev.pointerId !== g.pid) return;
    this.gesto = null;
    if (!g.ativo) {
      if (!cancelado) this.tocarCarta(g.id);
      return;
    }
    this.arrastando = false;
    this.$('#centro').classList.remove('alvo');
    const de = this.rectDe(g.el);
    if (!cancelado && g.sobre) {
      const f = this.faceDaMao(g.id);
      const o = this.partida.opcoes;
      if (pedeCor(f, o.modo) || this.precisaAlvo(f)) {
        g.el.remove();
        this.jogarCarta(g.id);
        return;
      }
      this.elSolto = g.el;
      this.jogarCarta(g.id);
      return;
    }
    g.el.remove();
    this.render();
    this.animarDe(this.$(`#mao .carta[data-id="${g.id}"]`), de);
  }

  faceDaMao(id) {
    return this.partida.visaoDe(this.viewer).mao.find((c) => c.id === id);
  }

  // Com um adversário só, ou batendo, não há o que escolher.
  precisaAlvo(f) {
    const v = this.partida.visaoDe(this.viewer);
    return pedeAlvo(f, v.opcoes) && v.mao.length > 1 && v.jogadores.filter((p) => !p.eliminado).length > 2;
  }

  tocarCarta(id) {
    if (this.modo !== 'jogar' || this.escolha) return;
    if (!this.podeJogar(id)) {
      this.toast('Essa não serve agora', 1000);
      return;
    }
    if (this.selecionada === id) return this.jogarCarta(id);
    this.selecionada = id;
    this.renderZonaMao(this.partida.visaoDe(this.viewer));
  }

  jogarCarta(id, dados = {}) {
    if (!this.podeJogar(id)) return;
    const f = this.faceDaMao(id);
    const e = { ...(this.escolha || {}), id, ...dados };
    if (pedeCor(f, this.partida.opcoes.modo) && e.cor === undefined) e.passo = 'cor';
    else if (this.precisaAlvo(f) && e.alvo === undefined) e.passo = 'alvo';
    else {
      this.responder({ tipo: 'carta', id, cor: e.cor, alvo: e.alvo, gritou: this.gritou });
      return;
    }
    this.escolha = e;
    this.selecionada = id;
    this.render();
  }

  // --- Eventos ----------------------------------------------------------------
  async animarCompra(e) {
    const de = this.rectDe(this.$('#compra .carta') || this.$('#compra'));
    const para = this.rectJogador(e.jogador);
    const n = Math.min(e.n, 8);
    await Promise.all(Array.from({ length: n }, (_, k) => this.voar({ de, para, duracao: 340, atraso: k * 80 * this.escalaAnim })));
    this.render();
  }

  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    const v = () => partida.visaoDe(this.viewer);
    switch (e.tipo) {
      case 'maoInicio': {
        this.mostra = null;
        this.resultado = '';
        this.anteriores = [];
        this.distribuindo = true;
        this.render();
        const n = partida.jogadores.length;
        const origem = this.rectDe(this.$('#compra .carta'));
        await this.animarDistribuicao(Array.from({ length: n }, (_, k) => (e.comeca + k) % n), v().opcoes.cartas, origem);
        this.distribuindo = false;
        this.render();
        this.animarEntradaMao();
        this.toast(`${this.nome(e.comeca)} começa`, 1200);
        await t(700);
        break;
      }
      case 'jogada': {
        const i = e.jogador;
        let de = null;
        if (i === this.viewer && this.elSolto) {
          de = this.rectDe(this.elSolto);
          this.elSolto.remove();
          this.elSolto = null;
        } else if (i === this.viewer) {
          const el = this.$(`#mao .carta[data-id="${e.carta.id}"]`);
          if (el) de = this.rectDe(el);
        }
        if (!de) de = this.rectJogador(i);
        if (this.topoAntes) this.anteriores.push(this.topoAntes);
        this.anteriores = this.anteriores.slice(-3);
        this.render();
        const el = this.$(`#descarte .carta[data-id="${e.carta.id}"]`);
        if (e.cortou) this.toast(`${this.nome(i)} cortou!`, 1300);
        if (el) {
          el.style.visibility = 'hidden';
          await this.voar({ carta: e.carta, de, para: this.rectDe(el), duracao: 380 });
          el.style.visibility = '';
        }
        this.topoAntes = e.carta;
        if (e.gritou) await this.gritar(i, 'Última!');
        if (e.pediuCor) {
          this.toast(`${this.nome(i)} pediu ${nomeCor(e.cor, v().lado)}`, 1500);
          await t(700);
        }
        break;
      }
      case 'comprou': {
        if (e.motivo === 'limite') {
          this.render();
          break;
        }
        const quem = this.nome(e.jogador);
        if (e.motivo === 'canhao') {
          if (e.n) await this.gritar(e.jogador, `+${e.n}!`);
          else this.toast(`Canhão falhou: ${quem} se livrou`, 1500);
        } else if (e.motivo !== 'vez' || e.n > 1) this.toast(`${quem} comprou ${e.n}`, 1400);
        if (e.jogador === this.viewer && e.n > 1) vibrar(90);
        await this.animarCompra(e);
        await t(e.motivo === 'vez' ? 200 : 600);
        break;
      }
      case 'passou':
        this.render();
        this.toast(`${this.nome(e.jogador)} passou`, 1000);
        await t(400);
        break;
      case 'pulou':
        this.render();
        this.toast(`${this.nome(e.jogador)} perdeu a vez`, 1200);
        await t(650);
        break;
      case 'pulouTodos':
        this.render();
        this.toast(`${this.nome(e.jogador)} joga de novo`, 1200);
        await t(600);
        break;
      case 'inverteu': {
        this.render();
        const r = this.$('.roda');
        if (r) await r.animate([{ rotate: '0deg' }, { rotate: v().dir > 0 ? '180deg' : '-180deg' }], { duration: 450 * this.escalaAnim, easing: 'ease-in-out' }).finished.catch(() => {});
        break;
      }
      case 'limpou':
        this.render();
        this.toast(`${this.nome(e.jogador)} descartou mais ${e.n}`, 1400);
        await t(800);
        break;
      case 'virou': {
        const mesa = this.$('#mesa');
        const meio = 240 * this.escalaAnim;
        await mesa.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0.02)' }], { duration: meio, easing: 'ease-in' }).finished.catch(() => {});
        this.anteriores = [];
        this.topoAntes = v().topo;
        this.render();
        await mesa.animate([{ transform: 'scaleX(0.02)' }, { transform: 'scaleX(1)' }], { duration: meio, easing: 'ease-out' }).finished.catch(() => {});
        this.toast(e.lado ? 'Virou para o lado pesado' : 'Voltou ao lado leve', 1500);
        await t(700);
        break;
      }
      case 'trocou': {
        this.toast(`${this.nome(e.jogador)} trocou de mão com ${this.nome(e.alvo)}`, 1800);
        const a = this.rectJogador(e.jogador);
        const b = this.rectJogador(e.alvo);
        await Promise.all([this.voar({ de: a, para: b, duracao: 520 }), this.voar({ de: b, para: a, duracao: 520 })]);
        this.render();
        if ([e.jogador, e.alvo].includes(this.viewer)) this.animarEntradaMao();
        await t(700);
        break;
      }
      case 'girou': {
        this.toast('Todas as mãos giraram', 1700);
        const x = v();
        const vivos = x.jogadores.filter((p) => !p.eliminado).map((p) => p.indice);
        if (x.dir < 0) vivos.reverse();
        await Promise.all(vivos.map((i, k) => this.voar({ de: this.rectJogador(i), para: this.rectJogador(vivos[(k + 1) % vivos.length]), duracao: 560 })));
        this.render();
        this.animarEntradaMao();
        await t(600);
        break;
      }
      case 'gritou':
        this.render();
        await this.gritar(e.jogador, 'Última!');
        break;
      case 'pegou':
        this.render();
        this.toast(`${this.nome(e.jogador)} pegou ${this.nome(e.alvo)}!`, 1600);
        await t(700);
        break;
      case 'eliminado':
        this.render();
        this.toast(`${this.nome(e.jogador)} chegou a ${LIMITE_SEMDO} cartas e está fora`, 2000);
        await t(1300);
        break;
      case 'bateu':
        this.render();
        await t(500);
        break;
      case 'maoFim': {
        partida.times.forEach((x, k) => {
          const h = this.historico[k];
          if (h[h.length - 1] !== x.pontos) h.push(x.pontos);
        });
        this.modo = 'espera';
        this.mostra = e.maos;
        this.topoAntes = null;
        const x = v();
        const nome = this.nomeTime(x, e.time);
        this.resultado = `<div class="painel-decisao fim-domino"><b class="painel-titulo">${esc(nome)} ${x.times[e.time].membros.length > 1 ? 'ganharam' : 'ganhou'} a rodada</b>${e.motivo === 'bateu' ? '' : '<small>Foi quem sobrou na mesa</small>'}</div>`;
        this.render();
        await t(3000);
        this.resultado = '';
        this.mostra = null;
        break;
      }
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
  }

  mostrarFim({ partida, vencedores, stats }) {
    const { titulo, classe } = this.tituloFim(vencedores, false);
    const v = partida.visaoDe(this.viewer);
    const uma = v.opcoes.vitorias === 1;
    const linhas = partida.times
      .map((x, k) => ({ k, pontos: x.pontos, cartas: x.membros.reduce((s, m) => s + v.jogadores[m].nCartas, 0), fora: x.membros.every((m) => v.jogadores[m].eliminado) }))
      .sort((a, b) => b.pontos - a.pontos || a.fora - b.fora || a.cartas - b.cartas)
      .map(({ k, pontos, cartas, fora }) => ({
        nome: this.nomeTime(v, k),
        texto: uma ? (pontos ? (partida.times[k].membros.length > 1 ? 'venceram' : 'venceu') : fora ? 'fora' : `${cartas} ${cartas === 1 ? 'carta' : 'cartas'}`) : `${pontos} ${pontos === 1 ? 'vitória' : 'vitórias'}`,
        voce: partida.times[k].membros.some((m) => this.ehHumano(m)),
      }));
    return this.mostrarFimBase({ titulo, classe, linhas, stats });
  }
}
