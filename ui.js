// ui.js — interface da Cacheta (estende a mesa comum).
import { organizarMao, jogosFormados, ordenarGrupo } from './bots.js';
import {
  MesaBase,
  htmlCarta,
  htmlVerso,
  esc,
  esperar,
  vibrar,
  giro,
  Cancelada,
  FimDosHumanos,
} from './comum.js';

export const REGRAS_CACHETA = `
<h2>Cacheta</h2>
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

export class UICacheta extends MesaBase {
  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.modo = 'espera';
    this.batida = null;
    this.ordens = new Map();
    this.selecionada = null;
    this.nova = null;
    this.insercao = null;
    this.elSolto = null;
    this.arrastando = false;
    this.distribuindo = false;
    this.lixoVisivel = [];
    this.comCoringas = partida.opcoes.coringas !== false;
    this.historico = partida.jogadores.map((p) => [p.pontos]);
    this.montarMesa({
      partida,
      humanos,
      niveis,
      escala,
      aoSair,
      regras: REGRAS_CACHETA,
      centro: '<div class="pilhas" id="pilhas"></div>',
    });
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
    this.render();
  }

  aoTrocarVisao() {
    this.selecionada = null;
    this.nova = null;
  }

  iniciarPedido(r) {
    this.batida = r.modo === 'descartar' ? r.dados : null;
    this.selecionada = null;
    if (this.batida) vibrar(80);
    super.iniciarPedido(r);
  }

  responder(valor) {
    this.batida = null;
    this.selecionada = null;
    super.responder(valor);
  }

  visao() {
    const v = this.partida.visaoDe(this.viewer);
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
    const topo = this.lixoVisivel[this.lixoVisivel.length - 1];
    const idTopo = v.lixoTopo ? v.lixoTopo.id : null;
    if ((topo ? topo.id : null) !== idTopo) this.lixoVisivel = v.lixoTopo ? [v.lixoTopo] : [];
    return v;
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.visao();
    this.renderAssentos(v, (p) => ({
      cartas: this.distribuindo ? 0 : p.nCartas,
      fora: p.eliminado || p.decisao === 'correr',
      vez: v.vez === p.indice && v.fase === 'jogo',
    }));
    this.renderPilhas(v);
    this.renderPainel(v);
    this.renderZonaMao(v);
    this.renderPlacar(v);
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
    if (this.maoVisivel && v.mao.length && !this.distribuindo) botoes.push('<button class="botao pequeno" data-acao="organizar">Organizar</button>');
    if (this.modo === 'descartar' && this.selecionada !== null) botoes.push('<button class="botao pequeno" data-acao="descartar">Descartar</button>');
    if (this.modo === 'descartar' && this.batida) botoes.push('<button class="botao bater" data-acao="bater">Bater!</button>');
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

  renderPlacar(v) {
    this.renderPlacarPapel(
      v.jogadores.map((p) => ({
        nome: p.nome,
        hist: (this.historico[p.indice] || [p.pontos]).map((x) => Math.max(0, x)),
        cls: [
          p.eliminado ? 'eliminado' : '',
          p.decisao === 'correr' ? 'correu' : '',
          v.vez === p.indice && v.fase === 'jogo' ? 'vez' : '',
        ].join(' '),
      })),
      v.rodada ? `rodada ${v.rodada}` : ''
    );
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
    if (!g.ativo) {
      if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 7) return;
      if (!this.iniciarArrasto(g)) {
        this.gesto = null;
        return;
      }
    }
    ev.preventDefault();
    this.moverArrastada(g, ev);
    const sobreLixo = g.tipo === 'mao' && this.modo === 'descartar' && this.dentro(ev, this.rectPilha('lixo'), 24);
    this.$('[data-pilha="lixo"]').classList.toggle('alvo', sobreLixo);
    const sobreMao = this.sobreAMao(ev) && !sobreLixo;
    if (sobreMao) this.posicionarVaga(ev.clientX);
    else if (g.tipo === 'pilha') this.removerVaga();
    g.sobreLixo = sobreLixo;
    g.sobreMao = sobreMao;
  }

  iniciarArrasto(g) {
    if (g.tipo === 'mao') {
      this.pegarCartaDaMao(g.el);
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
      this.$('#voo').appendChild(g.el);
      if (g.origem === 'lixo') topo.style.visibility = 'hidden';
    }
    g.ativo = true;
    this.arrastando = true;
    return true;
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
      const { nova, de } = this.soltarNaMao(g, this.ordens.get(this.viewer) || []);
      this.ordens.set(this.viewer, nova);
      this.render();
      this.animarDe(this.$(`#mao .carta[data-id="${g.id}"]`), de);
      return;
    }
    if (!cancelado && g.sobreMao && this.modo === 'comprar') {
      this.insercao = this.indiceDaVaga();
      this.elSolto = g.el;
      this.removerVaga(false);
      this.comprar(g.origem);
      return;
    }
    const volta = this.rectPilha(g.origem);
    const de = this.rectDe(g.el);
    g.el.remove();
    this.removerVaga();
    this.voar({ carta: g.origem === 'lixo' ? this.partida.visaoDe(this.viewer).lixoTopo : null, de, para: volta, duracao: 200 }).then(() =>
      this.render()
    );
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
    const antes = this.posicoesDaMao();
    this.ordens.set(this.viewer, organizarMao(this.visao().mao, this.comCoringas).map((c) => c.id));
    this.renderZonaMao(this.visao());
    this.animarReordenacao(antes);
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
  // Jogador humano
  // -------------------------------------------------------------------------
  criarAgenteHumano(indice) {
    return {
      decidirJogarOuCorrer: () => this.pedir(indice, 'decisao'),
      escolherCompra: () => this.pedir(indice, 'comprar'),
      escolherDescarte: (v) => this.pedir(indice, 'descartar', v.batida),
      quererFurar: (v, sinal) => this.pedirFurar(indice, v, sinal),
    };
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

  // -------------------------------------------------------------------------
  // Eventos do motor
  // -------------------------------------------------------------------------
  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    switch (e.tipo) {
      case 'rodadaInicio': {
        this.ordens = new Map();
        this.nova = null;
        this.selecionada = null;
        this.insercao = null;
        this.lixoVisivel = [];
        this.distribuindo = true;
        this.render();
        const n = partida.jogadores.length;
        const ordem = [];
        for (let k = 1; k <= n; k++) {
          const i = (e.dealer + k) % n;
          if (e.participantes.includes(i)) ordem.push(i);
        }
        await this.animarDistribuicao(ordem, partida.opcoes.cartasPorJogador, this.rectPilha('monte'));
        this.distribuindo = false;
        this.render();
        this.animarEntradaMao();
        break;
      }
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
        await this.resumoRodada(e, partida);
        if (!this.online && this.humanos.every((i) => partida.jogadores[i].eliminado) && partida.ativos().length > 1) {
          throw new FimDosHumanos();
        }
        break;
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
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
    if (i !== this.viewer) this.render();
    await this.voar({ carta: e.carta, de, para: this.rectPilha('lixo'), duracao: 460, giroPara: giro(e.carta.id, 9) });
    this.lixoVisivel.push(e.carta);
    this.render();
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

  resumoRodada(e, partida) {
    const nomeV = e.vencedor !== null ? this.nome(e.vencedor) : '';
    let titulo;
    if (e.motivo === 'bateu') titulo = `${nomeV} bateu`;
    else if (e.motivo === 'furou') titulo = `${nomeV} furou a vez e bateu`;
    else if (e.motivo === 'unicoJogando') titulo = `Só ${nomeV} jogou`;
    else if (e.motivo === 'todosCorreram') titulo = 'Todos correram';
    else titulo = 'As cartas acabaram';
    const jogos = e.jogos
      ? `<div class="jogos-batida">${e.jogos.map((j) => `<div class="jogo-mini">${ordenarGrupo(j).map((c) => htmlCarta(c, 'mini')).join('')}</div>`).join('')}</div>`
      : '';
    const linhas = Object.keys(e.perdas)
      .map(Number)
      .map((i) => {
        const perda = e.perdas[i];
        const elim = e.eliminados.includes(i);
        return `<tr class="${this.ehHumano(i) ? 'voce' : ''}"><td>${esc(this.nome(i))}</td><td class="${perda ? 'perda' : ''}">${perda ? '−' + perda : '—'}</td><td><b>${Math.max(0, e.pontos[i])}</b>${elim ? ' <span class="tag-elim">fora</span>' : ''}</td></tr>`;
      })
      .join('');
    const acabou = partida.ativos().length <= 1 || (!this.online && this.humanos.every((i) => partida.jogadores[i].eliminado));
    return this.mostrarResumo({
      titulo,
      corpo: `${jogos}<table class="tabela">${linhas}</table>`,
      botao: acabou ? 'Resultado' : 'Próxima rodada',
    });
  }

  mostrarFim({ partida, vencedores, stats }) {
    const empate = !!vencedores && vencedores.length > 1;
    let { titulo, classe } = this.tituloFim(vencedores, empate);
    if (!this.multi && !(vencedores && vencedores.includes(this.humanos[0]))) titulo = 'Você foi eliminado';
    const linhas = partida.jogadores
      .slice()
      .sort((a, b) => b.pontos - a.pontos)
      .map((p) => ({ nome: p.nome, texto: p.pontos <= 0 ? 'eliminado' : p.pontos + ' pts', voce: this.ehHumano(p.indice) }));
    return this.mostrarFimBase({ titulo, classe, linhas, stats });
  }
}
