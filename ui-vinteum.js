// ui-vinteum.js — interface do 21 (estende a mesa comum). As cartas dos
// jogadores ficam sempre abertas; só a segunda carta da banca é escondida.
import { MesaBase, htmlCarta, htmlVerso, esperar, vibrar, Cancelada, FimDosHumanos } from './comum.js';
import { FICHAS, APOSTA_MINIMA, totalDe, ajustarAposta } from './vinteum.js';

export const REGRAS_VINTEUM = `
<h2>21</h2>
<h3>Objetivo</h3>
<p>Cada um joga contra a banca. Chegue o mais perto de 21 sem passar. São 10 rodadas (6 no torneio), todo mundo começa com 100 fichas, e ganha quem terminar com mais. As fichas são só do jogo.</p>
<h3>Valor das cartas</h3>
<p>De 2 a 10, o número. J, Q e K valem 10. O ás vale 11, ou 1 se passar de 21.</p>
<h3>A rodada</h3>
<ul>
<li>Todos apostam ao mesmo tempo. O mínimo é 10; quem tem menos aposta tudo.</li>
<li>Cada um recebe 2 cartas abertas. A banca fica com uma aberta e uma fechada.</li>
<li>Na sua vez: <b>pedir</b> outra carta, <b>parar</b>, ou <b>dobrar</b> (dobra a aposta, recebe só mais uma carta e para). Dobrar só vale com 2 cartas e fichas para cobrir.</li>
<li>Passou de 21, perdeu a aposta na hora.</li>
<li>Depois a banca vira a carta e compra até chegar a 17.</li>
</ul>
<h3>Quanto paga</h3>
<ul>
<li>Ganhou da banca: recebe o valor da aposta.</li>
<li>21 nas duas primeiras cartas: recebe uma vez e meia a aposta.</li>
<li>Empatou: a aposta volta.</li>
<li>Se a banca sair com 21, a rodada acaba ali. Só empata quem também saiu com 21.</li>
</ul>
<h3>Fim</h3>
<p>Quem fica sem fichas está fora. São usados dois baralhos, embaralhados a cada rodada. Aqui não há divisão de pares.</p>
<h3>Tempo</h3>
<p>Cada jogada tem 30 segundos (dá para desligar no menu). Se acabar, o jogo aposta o mínimo ou para.</p>`;

const MOTIVOS = { natural: '21 de saída', ganhou: 'Ganhou', empate: 'Empatou', perdeu: 'Perdeu', estourou: 'Estourou' };
const sinal = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export class UIVinteum extends MesaBase {
  get divisores() {
    return [6.2, 8];
  }
  get alturas() {
    return [0.1, 0.17];
  }
  get assentosEmLinha() {
    return true;
  }

  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.modo = 'espera';
    this.aposta = 0;
    this.ultimaAposta = new Map();
    this.distribuindo = false;
    this.historico = partida.jogadores.map((p) => [p.pontos]);
    this.montarMesa({
      partida,
      humanos,
      niveis,
      escala,
      aoSair,
      regras: REGRAS_VINTEUM,
      classeMesa: 'linha mesa-21',
      centro: `<div class="banca21" id="banca"></div><div class="meu21" id="meu"></div>`,
    });
    this.maoVisivel = true;
    this.$('#acoes').addEventListener('click', (ev) => {
      const a = ev.target.closest('[data-acao]')?.dataset.acao;
      if (!a) return;
      if (this.modo === 'apostar') {
        if (a === 'limpar') this.mudarAposta(0);
        else if (a === 'apostar' && this.aposta) {
          this.ultimaAposta.set(this.viewer, this.aposta);
          this.responder(this.aposta);
        }
      } else if (this.modo === 'jogar') this.responder(a);
    });
    this.$('#mao').addEventListener('click', (ev) => {
      const f = ev.target.closest('[data-ficha]');
      if (!f || this.modo !== 'apostar') return;
      const tenho = this.saldo();
      this.mudarAposta(f.dataset.ficha === 'tudo' ? tenho : Math.min(tenho, this.aposta + Number(f.dataset.ficha)));
    });
    this.render();
  }

  saldo() {
    return this.partida.visaoDe(this.viewer).jogadores[this.viewer].pontos;
  }

  mudarAposta(n) {
    this.aposta = n;
    this.render();
  }

  // Nada é segredo aqui: passar o aparelho não precisa de tela de bloqueio.
  deveEsconder() {
    return false;
  }
  mostrarCapa() {
    return Promise.resolve();
  }

  iniciarPedido(r) {
    if (r.modo === 'apostar') {
      // Já vem com a aposta da rodada passada: um toque basta para repetir.
      const antes = this.ultimaAposta.get(r.jogador) || APOSTA_MINIMA;
      this.aposta = ajustarAposta(antes, this.saldo());
    }
    super.iniciarPedido(r);
  }

  jogadaAutomatica(r) {
    return r.modo === 'apostar' ? ajustarAposta(APOSTA_MINIMA, this.saldo()) : 'parar';
  }

  criarAgenteHumano(indice) {
    return {
      apostar21: () => this.pedir(indice, 'apostar'),
      jogar21: (v) => this.pedir(indice, 'jogar', { podeDobrar: v.podeDobrar }),
    };
  }

  // --- Desenho ----------------------------------------------------------------
  // "7 ou 17" só enquanto o ás ainda pode mudar de valor.
  htmlTotal(mao, final = false) {
    if (!mao.length || this.distribuindo) return '';
    const { total, macia } = totalDe(mao);
    const cls = total > 21 ? 'estourou' : total === 21 ? 'vinteum' : '';
    return `<b class="total21 ${cls}">${macia && total < 21 && !final ? `${total - 10} ou ${total}` : total}</b>`;
  }

  htmlAposta(p) {
    if (p.resultado) {
      const s = p.resultado.saldo;
      return `<span class="saldo21 ${s > 0 ? 'bom' : s < 0 ? 'ruim' : ''}">${MOTIVOS[p.resultado.motivo]} ${s ? sinal(s) : ''}</span>`;
    }
    return p.aposta ? `<span class="ficha21"><i></i>${p.aposta}</span>` : '';
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.partida.visaoDe(this.viewer);
    if (!v) return;
    this.renderAssentos(v, (p) => ({
      cartas: 0,
      leque: `<div class="cartas21">${p.mao.map((c) => htmlCarta(c)).join('') || (p.eliminado ? '' : htmlCartaVaga())}</div><div class="linha21">${this.htmlTotal(p.mao, !!p.resultado)}${this.htmlAposta(p)}</div>`,
      fora: p.eliminado,
      vez: v.vez === p.indice,
      extra: `<b class="soma">${p.pontos}</b>`,
    }));
    this.$('#mesa').classList.toggle('poucos', v.jogadores.length <= 3);
    this.$('#banca').innerHTML = `
      <div class="lado-banca"><span class="nome-banca">Banca</span>${this.htmlTotal(v.banca, v.fase === 'fimRodada')}</div>
      <div class="cartas21" data-pilha="banca">${v.banca.map((c) => htmlCarta(c)).join('') || htmlCartaVaga()}${v.bancaFechada ? htmlVerso() : ''}</div>
      <div class="sapato21" id="sapato">${htmlVerso()}</div>`;
    this.renderEu(v);
    this.renderPlacar(v);
  }

  renderEu(v) {
    const eu = v.jogadores[this.viewer];
    this.$('#eu-nome').textContent = this.multi ? eu.nome : '';
    this.$('#zona-mao').classList.toggle('vez', this.modo === 'jogar');
    const mao = this.$('#mao');
    const acoes = this.$('#acoes');
    mao.classList.add('mao-21');
    if (this.modo === 'apostar') {
      this.$('#meu').innerHTML = `<span>Suas fichas: <b>${eu.pontos - this.aposta}</b></span><span class="ficha21 grande"><i></i>${this.aposta}</span>`;
      const resto = eu.pontos - this.aposta;
      mao.innerHTML = `${FICHAS.map((n) => `<button class="ficha f${n}" data-ficha="${n}" ${resto < n ? 'disabled' : ''}>${n}</button>`).join('')}<button class="ficha tudo" data-ficha="tudo" ${resto ? '' : 'disabled'}>Tudo</button>`;
      acoes.innerHTML = `<button class="botao" data-acao="limpar" ${this.aposta ? '' : 'disabled'}>Limpar</button><button class="botao principal" data-acao="apostar" ${this.aposta >= Math.min(APOSTA_MINIMA, eu.pontos) ? '' : 'disabled'}>Apostar ${this.aposta || ''}</button>`;
      return;
    }
    this.$('#meu').innerHTML = eu.eliminado
      ? '<span>Você ficou sem fichas</span>'
      : v.fase === 'apostas'
        ? '<span>Esperando as apostas</span>'
        : `<span>Suas fichas: <b>${eu.pontos}</b></span>${this.htmlTotal(eu.mao, !!eu.resultado)}${this.htmlAposta(eu)}`;
    mao.innerHTML = eu.mao.map((c) => htmlCarta(c)).join('');
    this.ajustarSobreposicao(mao, eu.mao.length, 0.62);
    acoes.innerHTML =
      this.modo === 'jogar'
        ? `<button class="botao" data-acao="parar">Parar</button>${this.dados && this.dados.podeDobrar ? '<button class="botao" data-acao="dobrar">Dobrar</button>' : ''}<button class="botao principal" data-acao="pedir">Pedir</button>`
        : '';
  }

  renderPlacar(v) {
    this.renderPlacarPapel(
      v.jogadores.map((p) => ({ nome: p.nome, hist: this.historico[p.indice].slice(-2), cls: `${v.vez === p.indice ? 'vez' : ''} ${p.eliminado ? 'fora' : ''}` })),
      v.rodada ? `rodada ${v.rodada} de ${v.opcoes.rodadas}` : ''
    );
  }

  // --- Animações ----------------------------------------------------------------
  elCarta(jogador, id) {
    const onde = jogador === null ? '#banca' : jogador === this.viewer ? '#mao' : `.assento[data-i="${jogador}"]`;
    return this.$(`${onde} .carta[data-id="${id}"]`);
  }

  async entregar(el, carta) {
    if (!el) return;
    el.style.visibility = 'hidden';
    await this.voar({ carta, de: this.rectDe(this.$('#sapato .carta')), para: this.rectDe(el), duracao: 330 });
    el.style.visibility = '';
  }

  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    const v = () => partida.visaoDe(this.viewer);
    switch (e.tipo) {
      case 'rodadaInicio':
        this.render();
        this.toast(e.rodada === v().opcoes.rodadas ? 'Última rodada' : `Rodada ${e.rodada}`, 1200);
        await t(500);
        break;
      case 'distribuiu': {
        this.distribuindo = true;
        this.render();
        const x = v();
        const lista = [];
        for (let k = 0; k < 2; k++) {
          for (const i of e.ordem) lista.push([this.elCarta(i, x.jogadores[i].mao[k].id), x.jogadores[i].mao[k]]);
          lista.push(k ? [this.$('#banca .verso'), null] : [this.elCarta(null, x.banca[0].id), x.banca[0]]);
        }
        for (const [el] of lista) if (el) el.style.visibility = 'hidden';
        const passo = Math.min(170, 1500 / lista.length) * this.escalaAnim;
        await Promise.all(lista.map(([el, c], k) => esperar(k * passo).then(() => this.entregar(el, c))));
        this.distribuindo = false;
        this.render();
        if (e.naturais.includes(this.viewer)) await this.gritar(this.viewer, '21!');
        else if (e.naturais.length) {
          this.toast(`${this.nome(e.naturais[0])} saiu com 21`, 1400);
          await t(900);
        }
        await t(300);
        break;
      }
      case 'pediu': {
        this.render();
        const mao = v().jogadores[e.jogador].mao;
        const c = mao[mao.length - 1];
        if (e.dobrou) this.toast(`${this.nome(e.jogador)} dobrou`, 1300);
        await this.entregar(this.elCarta(e.jogador, c.id), c);
        const { total } = totalDe(mao);
        if (total > 21) {
          this.toast(`${this.nome(e.jogador)} estourou`, 1300);
          if (e.jogador === this.viewer) vibrar([60, 40, 60]);
        }
        await t(total > 21 ? 900 : 300);
        break;
      }
      case 'parou':
        this.render();
        await t(250);
        break;
      case 'bancaVirou': {
        this.render();
        const b = v().banca;
        const el = this.elCarta(null, b[1].id);
        if (el) await el.animate([{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0deg)' }], { duration: 260 * this.escalaAnim, easing: 'ease-out' }).finished.catch(() => {});
        if (e.natural) this.toast('A banca saiu com 21', 1500);
        await t(e.natural ? 1100 : 600);
        break;
      }
      case 'bancaPediu': {
        this.render();
        const b = v().banca;
        await this.entregar(this.elCarta(null, b[b.length - 1].id), b[b.length - 1]);
        await t(450);
        break;
      }
      case 'rodadaFim': {
        const x = v();
        for (const p of x.jogadores) if (e.resultados.some((r) => r.jogador === p.indice)) this.historico[p.indice].push(p.pontos);
        this.modo = 'espera';
        this.render();
        if (totalDe(x.banca).total > 21) this.toast('A banca estourou', 1500);
        const meu = e.resultados.find((r) => r.jogador === this.viewer);
        if (meu && meu.saldo > 0) vibrar(80);
        await t(2700);
        if (!this.online && this.humanos.every((i) => partida.jogadores[i].eliminado) && partida.ativos().length > 1) throw new FimDosHumanos();
        break;
      }
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
  }

  mostrarFim({ partida, vencedores, stats }) {
    const { titulo, classe } = this.tituloFim(vencedores, !!vencedores && vencedores.length > 1);
    const linhas = partida.jogadores
      .slice()
      .sort((a, b) => b.pontos - a.pontos)
      .map((p) => ({ nome: p.nome, texto: `${p.pontos} fichas`, voce: this.ehHumano(p.indice) }));
    return this.mostrarFimBase({ titulo, classe, linhas, stats });
  }
}

const htmlCartaVaga = () => '<div class="carta vazia"></div>';
