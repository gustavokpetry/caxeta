// ui-copas.js — interface de Copas (estende a mesa comum).
import { MesaBase, htmlCarta, htmlVerso, esc, esperar, Cancelada } from './comum.js';
import { forca } from './copas.js';

export const REGRAS_COPAS = `
<h2>Copas</h2>
<h3>Objetivo</h3>
<p>Fazer <b>menos</b> pontos. Cada copa vale 1 ponto e a dama de espadas (Q♠) vale 13.</p>
<h3>Início da mão</h3>
<p>4 jogadores, 13 cartas cada. Antes de jogar, cada um passa 3 cartas: para a esquerda, depois para a direita, depois para a frente, e na quarta mão ninguém passa.</p>
<h3>Vazas</h3>
<ul>
<li>Quem tem o 2♣ abre a primeira vaza.</li>
<li>É obrigatório jogar o naipe que abriu. Sem ele, joga qualquer carta.</li>
<li>Leva a vaza a maior carta do naipe que abriu (o Ás é a maior). Quem levou abre a próxima.</li>
<li>Copas só pode abrir uma vaza depois que alguma copa já tiver sido jogada.</li>
<li>Na primeira vaza não vale jogar copas nem a Q♠.</li>
</ul>
<h3>Chutar a lua</h3>
<p>Quem levar todas as copas e a Q♠ na mesma mão fica com 0, e cada adversário leva 26.</p>
<h3>Fim</h3>
<p>Quando alguém passa de 100 pontos, vence quem tiver menos.</p>
<h3>Tempo</h3>
<p>Cada jogada tem 30 segundos (dá para desligar no menu). Se acabar, o jogo escolhe a menor carta permitida; no passe, completa com as maiores.</p>
<h3>Controles</h3>
<ul>
<li>Passe: toque em 3 cartas e em <b>Passar</b>.</li>
<li>Jogar: arraste a carta para o centro ou toque duas vezes nela. Cartas que não podem ser jogadas ficam apagadas.</li>
</ul>`;

const ORDEM_NAIPE = { P: 0, O: 1, E: 2, C: 3 };
const ordenar = (cartas) =>
  cartas.slice().sort((a, b) => ORDEM_NAIPE[a.naipe] - ORDEM_NAIPE[b.naipe] || forca(a) - forca(b));
const SETA = { esquerda: '←', direita: '→', frente: '↑' };

export class UICopas extends MesaBase {
  get divisores() {
    return [7.6, 8.6];
  }

  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.modo = 'espera';
    this.ordens = new Map();
    this.selecionadas = new Set();
    this.selecionada = null;
    this.novas = new Set();
    this.distribuindo = false;
    this.arrastando = false;
    this.elSolto = null;
    this.historico = partida.jogadores.map(() => [0]);
    this.montarMesa({
      partida,
      humanos,
      niveis,
      escala,
      aoSair,
      regras: REGRAS_COPAS,
      centro: '<div class="vaza-area" id="vaza" data-pilha="centro"></div>',
    });
    this.$('#acoes').addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.acao === 'passar' && this.modo === 'passe' && this.selecionadas.size === 3) {
        this.responder([...this.selecionadas]);
      } else if (b.dataset.acao === 'jogar' && this.selecionada !== null) {
        this.jogarCarta(this.selecionada);
      }
    });
    this.render();
  }

  jogadaAutomatica(r) {
    const mao = this.partida.visaoDe(this.viewer).mao;
    if (r.modo === 'passe') {
      const resto = mao.filter((c) => !this.selecionadas.has(c.id)).sort((a, b) => forca(b) - forca(a));
      return [...this.selecionadas, ...resto.map((c) => c.id)].slice(0, 3);
    }
    return mao.filter((c) => r.dados.includes(c.id)).sort((a, b) => forca(a) - forca(b))[0].id;
  }

  aoTrocarVisao() {
    this.selecionadas = new Set();
    this.selecionada = null;
  }

  deveEsconder() {
    return true;
  }

  iniciarPedido(r) {
    this.selecionadas = new Set();
    this.selecionada = null;
    super.iniciarPedido(r);
  }

  responder(valor) {
    this.selecionadas = new Set();
    this.selecionada = null;
    super.responder(valor);
  }

  visao() {
    const v = this.partida.visaoDe(this.viewer);
    let ordem = this.ordens.get(this.viewer) || [];
    const ids = new Set(v.mao.map((c) => c.id));
    ordem = ordem.filter((id) => ids.has(id));
    const faltam = v.mao.filter((c) => !ordem.includes(c.id));
    if (faltam.length) {
      // Cartas novas entram na posição de ordem natural (naipe e valor).
      const porId = new Map(v.mao.map((c) => [c.id, c]));
      for (const c of ordenar(faltam)) {
        let pos = ordem.findIndex((id) => {
          const o = porId.get(id);
          return ORDEM_NAIPE[o.naipe] > ORDEM_NAIPE[c.naipe] || (o.naipe === c.naipe && forca(o) > forca(c));
        });
        if (pos < 0) pos = ordem.length;
        ordem.splice(pos, 0, c.id);
      }
    }
    this.ordens.set(this.viewer, ordem);
    return v;
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.visao();
    this.renderAssentos(v, (p) => ({
      cartas: this.distribuindo ? 0 : p.nCartas,
      fora: false,
      vez: v.vez === p.indice,
    }));
    this.renderVaza(v);
    this.renderZonaMao(v);
    this.renderPlacar(v);
  }

  posicaoRelativa(i) {
    return (i - this.viewer + 4) % 4;
  }

  renderVaza(v) {
    const pos = [
      ['50%', '72%', 0],
      ['22%', '50%', -8],
      ['50%', '28%', 4],
      ['78%', '50%', 8],
    ];
    this.$('#vaza').innerHTML = v.vaza
      .map((j) => {
        const [x, y, r] = pos[this.posicaoRelativa(j.jogador)];
        return htmlCarta(j.carta, 'na-vaza', `left:${x};top:${y};transform:translate(-50%,-50%) rotate(${r}deg)`);
      })
      .join('');
    this.$('#vaza').classList.toggle('destino', this.modo === 'jogar' && this.maoVisivel);
  }

  renderZonaMao(v) {
    this.$('#eu-nome').textContent = this.multi && this.maoVisivel ? this.nome(this.viewer) : '';
    this.$('#zona-mao').classList.toggle('vez', v.vez === this.viewer && this.maoVisivel);
    const botoes = [];
    if (this.modo === 'passe' && this.maoVisivel) {
      botoes.push(
        `<button class="botao principal" data-acao="passar" ${this.selecionadas.size === 3 ? '' : 'disabled'}>Passar ${SETA[v.direcao] || ''} ${this.selecionadas.size}/3</button>`
      );
    }
    if (this.modo === 'jogar' && this.selecionada !== null) botoes.push('<button class="botao principal" data-acao="jogar">Jogar</button>');
    this.$('#acoes').innerHTML = botoes.join('');
    this.renderMao(v);
  }

  renderMao(v = null) {
    if (!this.partida || this.arrastando) return;
    v = v || this.visao();
    const mao = this.$('#mao');
    let html = '';
    let n = 0;
    if (this.distribuindo) {
      html = '';
    } else if (!this.maoVisivel) {
      n = v.mao.length;
      html = Array.from({ length: n }, () => htmlVerso()).join('');
    } else {
      const porId = new Map(v.mao.map((c) => [c.id, c]));
      const validas = this.modo === 'jogar' && this.dados ? new Set(this.dados) : null;
      const ordem = this.ordens.get(this.viewer) || [];
      n = ordem.length;
      html = ordem
        .map((id) => {
          const cls = [
            this.selecionadas.has(id) || this.selecionada === id ? 'selecionada' : '',
            validas && !validas.has(id) ? 'apagada' : '',
            this.novas.has(id) ? 'nova' : '',
          ].join(' ');
          return htmlCarta(porId.get(id), cls);
        })
        .join('');
    }
    this.ajustarSobreposicao(mao, n, 0.7);
    mao.innerHTML = html;
  }

  renderPlacar(v) {
    this.renderPlacarPapel(
      v.jogadores.map((p) => ({
        nome: p.nome,
        hist: this.historico[p.indice],
        extra: p.pontosMao ? ` <small class="lapis">+${p.pontosMao}</small>` : '',
        cls: v.vez === p.indice ? 'vez' : '',
      })),
      v.numeroMao ? `mão ${v.numeroMao}` : ''
    );
  }

  // -------------------------------------------------------------------------
  // Toque e arrasto
  // -------------------------------------------------------------------------
  aoPressionar(ev) {
    if (ev.button > 0 || this.gesto) return;
    const carta = ev.target.closest('#mao .carta:not(.verso)');
    if (carta && this.maoVisivel) {
      this.gesto = { id: Number(carta.dataset.id), el: carta, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, ativo: false };
    }
  }

  podeJogar(id) {
    return this.modo === 'jogar' && this.dados && this.dados.includes(id);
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
    const area = this.$('#vaza');
    const sobreCentro = this.podeJogar(g.id) && this.dentro(ev, this.rectDe(area), 10) && !this.sobreAMao(ev);
    area.classList.toggle('alvo', sobreCentro);
    g.sobreCentro = sobreCentro;
    if (!sobreCentro && this.sobreAMao(ev)) this.posicionarVaga(ev.clientX);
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
    if (!cancelado && g.sobreCentro) {
      this.elSolto = g.el;
      this.removerVaga();
      this.jogarCarta(g.id);
      return;
    }
    const { nova, de } = this.soltarNaMao(g, this.ordens.get(this.viewer) || []);
    this.ordens.set(this.viewer, nova);
    this.render();
    this.animarDe(this.$(`#mao .carta[data-id="${g.id}"]`), de);
  }

  tocarCarta(id) {
    if (this.modo === 'passe') {
      if (this.selecionadas.has(id)) this.selecionadas.delete(id);
      else if (this.selecionadas.size < 3) this.selecionadas.add(id);
    } else if (this.modo === 'jogar') {
      if (!this.podeJogar(id)) return;
      if (this.selecionada === id) {
        this.jogarCarta(id);
        return;
      }
      this.selecionada = id;
    } else {
      return;
    }
    this.renderZonaMao(this.visao());
  }

  jogarCarta(id) {
    if (!this.podeJogar(id)) {
      if (this.elSolto) {
        this.elSolto.remove();
        this.elSolto = null;
      }
      this.render();
      return;
    }
    this.responder(id);
  }

  criarAgenteHumano(indice) {
    return {
      escolherPasse: () => this.pedir(indice, 'passe'),
      escolherCarta: (v) => this.pedir(indice, 'jogar', v.validas.map((c) => c.id)),
    };
  }

  // -------------------------------------------------------------------------
  // Eventos do motor
  // -------------------------------------------------------------------------
  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    switch (e.tipo) {
      case 'maoInicio': {
        this.ordens = new Map();
        this.novas = new Set();
        this.distribuindo = true;
        this.render();
        const centro = this.rectDe(this.$('#vaza'));
        const origem = this.rectCentrado(centro.left + centro.width / 2, centro.top + centro.height / 2, this.cwBase * 0.8);
        const ordem = [1, 2, 3, 4].map((k) => (e.dealer + k) % 4);
        await this.animarDistribuicao(ordem, 13, origem);
        this.distribuindo = false;
        this.render();
        this.animarEntradaMao();
        if (e.direcao !== 'nenhuma') this.toast(`Passe 3 cartas ${SETA[e.direcao]}`, 1400);
        else this.toast('Sem passe nesta mão', 1400);
        break;
      }
      case 'passeFeito': {
        const voos = [];
        for (let i = 0; i < 4; i++) {
          const alvo = partida.passes[i] && partida.passes[i].para;
          if (alvo === undefined || alvo === null) continue;
          for (let k = 0; k < 3; k++) voos.push(this.voar({ de: this.rectJogador(i), para: this.rectJogador(alvo), duracao: 520, atraso: k * 80 }));
        }
        await Promise.all(voos);
        const meu = partida.passes[this.viewer];
        this.novas = new Set(meu && meu.recebeu && this.maoVisivel ? meu.recebeu.map((c) => c.id) : []);
        this.render();
        await t(500);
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
          if (el) {
            de = this.rectDe(el);
            el.style.visibility = 'hidden';
          }
        }
        if (!de) de = this.rectJogador(i);
        this.novas.delete(e.carta.id);
        this.render();
        const el = [...this.$('#vaza').querySelectorAll('.carta')].find((c) => Number(c.dataset.id) === e.carta.id);
        if (el) {
          el.style.visibility = 'hidden';
          await this.voar({ carta: e.carta, de, para: this.rectDe(el), duracao: 420 });
          el.style.visibility = '';
        }
        break;
      }
      case 'vazaFim': {
        await t(650);
        const destino = this.rectJogador(e.vencedor);
        const cartas = [...this.$('#vaza').querySelectorAll('.carta')];
        const voos = cartas.map((el, k) => {
          const r = this.rectDe(el);
          el.style.visibility = 'hidden';
          return this.voar({ de: r, para: destino, duracao: 380, atraso: k * 40 });
        });
        if (e.pontos) this.toast(`${this.nome(e.vencedor)} +${e.pontos}`, 1100);
        await Promise.all(voos);
        this.render();
        break;
      }
      case 'maoFim': {
        for (const p of partida.jogadores) this.historico[p.indice].push(p.pontos);
        this.modo = 'espera';
        this.render();
        if (e.lua !== null) {
          this.toast(`${this.nome(e.lua)} chutou a lua!`, 1800);
          await esperar(1200);
        }
        await this.resumoMao(e, partida);
        break;
      }
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
  }

  resumoMao(e, partida) {
    const linhas = partida.jogadores
      .map(
        (p) =>
          `<tr class="${this.ehHumano(p.indice) ? 'voce' : ''}"><td>${esc(p.nome)}</td><td class="${e.ganhos[p.indice] ? 'perda' : ''}">+${e.ganhos[p.indice]}</td><td><b>${p.pontos}</b></td></tr>`
      )
      .join('');
    const acabou = Math.max(...partida.jogadores.map((p) => p.pontos)) >= partida.opcoes.limite;
    const titulo = e.lua !== null ? `${this.nome(e.lua)} chutou a lua` : `Fim da mão ${partida.numeroMao}`;
    return this.mostrarResumo({ titulo, corpo: `<table class="tabela">${linhas}</table>`, botao: acabou ? 'Resultado' : 'Próxima mão' });
  }

  mostrarFim({ partida, vencedores, stats }) {
    const empate = !!vencedores && vencedores.length > 1;
    const { titulo, classe } = this.tituloFim(vencedores, empate);
    const linhas = partida.jogadores
      .slice()
      .sort((a, b) => a.pontos - b.pontos)
      .map((p) => ({ nome: p.nome, texto: p.pontos + ' pts', voce: this.ehHumano(p.indice) }));
    return this.mostrarFimBase({ titulo, classe, linhas, stats });
  }
}

