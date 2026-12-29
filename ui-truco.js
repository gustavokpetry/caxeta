// ui-truco.js — interface do Truco (estende a mesa comum).
import { MesaBase, htmlCarta, htmlVerso, esc, esperar, vibrar, Cancelada } from './comum.js';
import { forcaTruco, proximoValor, NOME_PEDIDO } from './truco.js';

export const REGRAS_TRUCO = `
<h2>Truco Paulista</h2>
<h3>Começo</h3>
<p>Para 2 pessoas ou 4 em duplas (parceiros de frente). São 40 cartas, sem 8, 9 e 10. Cada um recebe 3, e uma carta fica virada na mesa: a <b>vira</b>.</p>
<h3>Força das cartas</h3>
<p>Da mais fraca à mais forte: 4, 5, 6, 7, Q, J, K, A, 2, 3.</p>
<p>A <b>manilha</b> é a carta seguinte à vira e ganha de todas. Entre as manilhas: ♦ perde de ♠, que perde de ♥, que perde de ♣ (o zap).</p>
<h3>A mão</h3>
<ul>
<li>Vale quem ganhar 2 de 3 vazas. Não é preciso seguir naipe.</li>
<li>Se a primeira vaza empatar, quem ganhar a segunda leva. Se empatar outra, leva quem ganhou a primeira. Tudo empatado, ninguém pontua.</li>
</ul>
<h3>Truco!</h3>
<ul>
<li>A mão começa valendo 1. Na sua vez, você pode pedir truco (3). Depois ela pode subir para 6, 9 e 12.</li>
<li>Quem recebe o pedido aceita, corre ou aumenta. Se correr, o outro lado leva o que a mão valia antes do pedido.</li>
<li>Quem pediu por último não pode pedir de novo.</li>
</ul>
<h3>Mão de onze</h3>
<p>Com 11 pontos, a dupla vê as cartas uma da outra e escolhe: jogar valendo 3, ou correr e dar 1 ponto. Nessa mão ninguém pede truco. Com os dois lados em 11, é jogar e pronto.</p>
<h3>Fim</h3>
<p>Vence quem chegar a 12 pontos.</p>
<h3>Tempo</h3>
<p>Cada jogada tem 30 segundos (dá para desligar no menu). Se acabar, o jogo solta a carta mais fraca, e quem devia responder a um truco corre.</p>
<h3>Controles</h3>
<p>Arraste a carta para o centro ou toque duas vezes nela.</p>`;

export class UITruco extends MesaBase {
  get divisores() {
    return [5, 8];
  }
  get alturas() {
    return [0.115, 0.17];
  }

  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.modo = 'espera';
    this.selecionada = null;
    this.distribuindo = false;
    this.arrastando = false;
    this.elSolto = null;
    this.historico = [[partida.times[0].pontos], [partida.times[1].pontos]];
    this.montarMesa({
      partida,
      humanos,
      niveis,
      escala,
      aoSair,
      regras: REGRAS_TRUCO,
      centro: `<div class="vaza-area" id="vaza" data-pilha="centro"></div>
        <div class="vira-area" id="vira"></div>`,
    });
    this.$('#acoes').addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.acao === 'jogar' && this.selecionada !== null) this.jogarCarta(this.selecionada);
      else if (b.dataset.acao === 'truco' && this.modo === 'jogar') this.responder({ tipo: 'truco' });
    });
    this.$('#painel').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-resposta]');
      if (b && (this.modo === 'responder' || this.modo === 'onze')) this.responder(b.dataset.resposta);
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
    if (r.modo !== 'jogar') vibrar([80, 50, 80]);
    super.iniciarPedido(r);
  }

  responder(valor) {
    this.selecionada = null;
    super.responder(valor);
  }

  jogadaAutomatica(r) {
    if (r.modo !== 'jogar') return 'correr';
    const v = this.partida.visaoDe(this.viewer);
    const c = v.mao.slice().sort((a, b) => forcaTruco(a, v.manilha) - forcaTruco(b, v.manilha))[0];
    return { tipo: 'carta', id: c.id };
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.partida.visaoDe(this.viewer);
    if (!v) return;
    this.renderAssentos(v, (p) => ({
      cartas: this.distribuindo ? 0 : p.nCartas,
      fora: false,
      vez: v.vez === p.indice,
      classe: p.time === v.jogadores[this.viewer].time ? 'parceiro' : '',
    }));
    this.renderCentro(v);
    this.renderPainel(v);
    this.renderZonaMao(v);
    this.renderPlacar(v);
  }

  renderCentro(v) {
    const n = v.jogadores.length;
    const pos = n === 2
      ? [['50%', '70%', -4], ['50%', '30%', 5]]
      : [['50%', '74%', 0], ['24%', '50%', -8], ['50%', '26%', 4], ['76%', '50%', 8]];
    this.$('#vaza').innerHTML = v.vaza
      .map((j) => {
        const [x, y, r] = pos[(j.jogador - this.viewer + n) % n];
        return htmlCarta(j.carta, `na-vaza ${j.carta.valor === v.manilha ? 'manilha' : ''}`, `left:${x};top:${y};transform:translate(-50%,-50%) rotate(${r}deg)`);
      })
      .join('');
    this.$('#vaza').classList.toggle('destino', this.modo === 'jogar' && this.maoVisivel);
    const meu = v.jogadores[this.viewer].time;
    const bolas = [0, 1, 2]
      .map((k) => {
        const r = v.vazas[k];
        const cls = r === undefined ? '' : r === null ? 'empate' : r === meu ? 'nossa' : 'deles';
        const nome = r === undefined ? 'vaza aberta' : r === null ? 'empatou' : r === meu ? 'nossa' : 'deles';
        return `<i class="${cls}" title="${nome}"></i>`;
      })
      .join('');
    this.$('#vira').innerHTML = `
      <div class="vira-cartas">${htmlVerso()}${v.vira && !this.distribuindo ? htmlCarta(v.vira, 'vira') : ''}</div>
      <div class="vale">vale <b>${v.pedido ? `${v.valor}<small> → ${v.pedido.valor}?</small>` : v.valor}</b></div>
      <div class="bolas">${bolas}</div>`;
  }

  renderPainel(v) {
    const painel = this.$('#painel');
    if (!this.maoVisivel || (this.modo !== 'responder' && this.modo !== 'onze')) {
      painel.innerHTML = '';
      return;
    }
    if (this.modo === 'onze') {
      const p = v.maoParceiro && v.maoParceiro.length ? `<small>Cartas do parceiro</small><div class="jogo-mini centro-flex">${v.maoParceiro.map((c) => htmlCarta(c, 'mini')).join('')}</div>` : '';
      painel.innerHTML = `<div class="painel-decisao">
        <b class="painel-titulo">Mão de onze</b>${p}
        <div class="linha-botoes">
          <button class="botao principal" data-resposta="jogar">Jogar valendo 3</button>
          <button class="botao" data-resposta="correr">Correr e dar 1</button>
        </div></div>`;
      return;
    }
    if (!v.pedido) {
      painel.innerHTML = '';
      return;
    }
    const mais = proximoValor(v.pedido.valor);
    painel.innerHTML = `<div class="painel-decisao">
      <b class="painel-titulo">${esc(this.nome(v.pedido.jogador))} pediu ${NOME_PEDIDO[v.pedido.valor].toLowerCase()}</b>
      <div class="linha-botoes">
        <button class="botao principal" data-resposta="aceitar">Aceitar</button>
        ${mais ? `<button class="botao bater" data-resposta="aumentar">${NOME_PEDIDO[mais]}!</button>` : ''}
        <button class="botao" data-resposta="correr">Correr</button>
      </div></div>`;
  }

  renderZonaMao(v) {
    this.$('#eu-nome').textContent = this.multi && this.maoVisivel ? this.nome(this.viewer) : '';
    this.$('#zona-mao').classList.toggle('vez', v.vez === this.viewer && this.maoVisivel);
    const b = [];
    if (this.modo === 'jogar' && this.maoVisivel) {
      const mais = proximoValor(v.valor);
      if (this.dados && this.dados.podePedir && mais) b.push(`<button class="botao bater" data-acao="truco">${NOME_PEDIDO[mais]}!</button>`);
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
    mao.classList.add('mao-truco');
    mao.innerHTML = this.maoVisivel
      ? cartas
          .slice()
          .sort((a, b) => forcaTruco(a, v.manilha) - forcaTruco(b, v.manilha))
          .map((c) => htmlCarta(c, `${this.selecionada === c.id ? 'selecionada' : ''} ${c.valor === v.manilha ? 'manilha' : ''}`))
          .join('')
      : cartas.map(() => htmlVerso()).join('');
    mao.style.setProperty('--sobre', '8px');
  }

  nomeTime(v, t) {
    return v.times[t].membros.map((m) => this.nome(m)).join(' e ');
  }

  renderPlacar(v) {
    this.renderPlacarPapel(
      [0, 1].map((t) => ({
        nome: this.nomeTime(v, t),
        hist: this.historico[t],
        cls: v.vez !== null && v.jogadores[v.vez].time === t ? 'vez' : '',
      })),
      'até 12'
    );
  }

  // --- Toque e arrasto ------------------------------------------------------
  aoPressionar(ev) {
    if (ev.button > 0 || this.gesto) return;
    const el = ev.target.closest('#mao .carta:not(.verso)');
    if (el && this.maoVisivel) this.gesto = { id: Number(el.dataset.id), el, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, ativo: false };
  }

  aoMover(ev) {
    const g = this.gesto;
    if (!g || ev.pointerId !== g.pid) return;
    if (!g.ativo) {
      if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 7) return;
      this.pegarCartaDaMao(g.el);
      g.ativo = true;
      this.arrastando = true;
    }
    ev.preventDefault();
    this.moverArrastada(g, ev);
    g.sobre = this.modo === 'jogar' && !this.sobreAMao(ev);
    this.$('#vaza').classList.toggle('alvo', g.sobre);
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
    this.$('#vaza').classList.remove('alvo');
    if (!cancelado && g.sobre) {
      this.elSolto = g.el;
      this.jogarCarta(g.id);
      return;
    }
    const de = this.rectDe(g.el);
    g.el.remove();
    this.render();
    this.animarDe(this.$(`#mao .carta[data-id="${g.id}"]`), de);
  }

  tocarCarta(id) {
    if (this.modo !== 'jogar') return;
    if (this.selecionada === id) {
      this.jogarCarta(id);
      return;
    }
    this.selecionada = id;
    this.renderZonaMao(this.partida.visaoDe(this.viewer));
  }

  jogarCarta(id) {
    if (this.modo === 'jogar') this.responder({ tipo: 'carta', id });
  }

  criarAgenteHumano(indice) {
    return {
      escolherTruco: (v) => this.pedir(indice, 'jogar', { podePedir: v.podePedir }),
      responderTruco: () => this.pedir(indice, 'responder'),
      decidirOnze: () => this.pedir(indice, 'onze'),
    };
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

  // --- Eventos ----------------------------------------------------------------
  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    switch (e.tipo) {
      case 'maoInicio': {
        this.distribuindo = true;
        this.render();
        const n = partida.jogadores.length;
        const origem = this.rectDe(this.$('#vira .carta'));
        await this.animarDistribuicao(Array.from({ length: n }, (_, k) => (e.dealer + 1 + k) % n), 3, origem);
        this.distribuindo = false;
        this.render();
        this.animarEntradaMao();
        await t(500);
        break;
      }
      case 'maoOnze':
        this.render();
        this.toast('Mão de onze', 1500);
        await t(900);
        break;
      case 'jogaOnze':
        this.render();
        this.toast(`${this.nome(e.jogador)}: vamos jogar!`, 1500);
        await t(900);
        break;
      case 'truco':
        this.render();
        await this.gritar(e.jogador, `${NOME_PEDIDO[e.valor]}!`);
        break;
      case 'aceitou':
        this.render();
        this.toast(`${this.nome(e.jogador)} aceitou`, 1400);
        await t(800);
        break;
      case 'correu':
        this.render();
        this.toast(`${this.nome(e.jogador)} correu`, 1500);
        await t(1000);
        break;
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
        this.render();
        const el = this.$(`#vaza .carta[data-id="${e.carta.id}"]`);
        if (el) {
          el.style.visibility = 'hidden';
          await this.voar({ carta: e.carta, de, para: this.rectDe(el), duracao: 400 });
          el.style.visibility = '';
        }
        break;
      }
      case 'vazaFim':
        this.render();
        this.toast(e.vencedor === null ? 'Vaza empatada' : `Vaza de ${this.nome(e.vencedor)}`, 1200);
        await t(1300);
        break;
      case 'maoFim': {
        partida.times.forEach((x, k) => {
          const h = this.historico[k];
          if (h[h.length - 1] !== x.pontos) h.push(x.pontos);
        });
        this.modo = 'espera';
        this.render();
        const v = partida.visaoDe(this.viewer);
        this.toast(e.time === null ? 'Ninguém pontuou' : `${this.nomeTime(v, e.time)}: +${e.valor}`, 1900);
        await t(1900);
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
    const linhas = [0, 1]
      .map((k) => ({ k, pontos: partida.times[k].pontos }))
      .sort((a, b) => b.pontos - a.pontos)
      .map(({ k, pontos }) => ({ nome: this.nomeTime(v, k), texto: `${pontos} pts`, voce: partida.times[k].membros.some((m) => this.ehHumano(m)) }));
    return this.mostrarFimBase({ titulo, classe, linhas, stats });
  }
}
