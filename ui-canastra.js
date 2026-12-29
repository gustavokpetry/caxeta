// ui-canastra.js — interface da Canastra (estende a mesa comum).
import { MesaBase, htmlCarta, htmlVerso, esc, esperar, Cancelada } from './comum.js';
import { analisarJogo, ehCuringa, valorCarta } from './canastra.js';

export const REGRAS_CANASTRA = `
<h2>Canastra</h2>
<h3>Baralho e jogadores</h3>
<p>2 baralhos com os 4 coringas. O 2 também vale como curinga. Jogo de 2 (um contra o outro) ou de 4 em duplas (parceiros sentam frente a frente). Cada um recebe 11 cartas, e 2 <b>mortos</b> de 11 cartas ficam separados.</p>
<h3>Jogos</h3>
<ul>
<li>Sequências de 3 ou mais cartas do mesmo naipe. Ás baixo (A-2-3) ou alto (Q-K-A).</li>
<li>No máximo 1 curinga por jogo. Um 2 do mesmo naipe no lugar dele conta como carta normal.</li>
<li>Os jogos ficam na mesa e podem ser aumentados depois, pelo jogador ou pelo parceiro.</li>
<li><b>Canastra:</b> jogo de 7 cartas ou mais. Sem curinga ("limpa") vale 200; com curinga ("suja"), 100.</li>
</ul>
<h3>Na vez</h3>
<ol>
<li>Compre 1 carta do monte <b>ou</b> pegue o lixo inteiro.</li>
<li>Baixe jogos novos ou aumente os seus.</li>
<li>Descarte 1 carta.</li>
</ol>
<h3>Morto</h3>
<p>Quem fica sem cartas pega um morto (um por dupla) e continua jogando. Se zerou baixando, continua na mesma vez; se zerou descartando, usa o morto na próxima.</p>
<h3>Bater</h3>
<p>Só pode bater (ficar sem cartas) quem já pegou o morto e tem pelo menos uma canastra limpa. A batida vale 100.</p>
<h3>Pontos da mão</h3>
<ul>
<li>Cartas nos jogos: 3 a 7 valem 5; 8 a K, 10; Ás, 15; 2, 10; coringa, 20.</li>
<li>Somam as canastras e a batida.</li>
<li>Descontam as cartas que sobraram na mão e 100 de quem não pegou o morto.</li>
</ul>
<p>Vence quem chegar primeiro a 3.000 pontos.</p>
<h3>Tempo</h3>
<p>São 30 segundos para comprar e 30 para cada ação seguinte (dá para desligar no menu). Se acabar, o jogo compra do monte e descarta a carta de menor valor.</p>
<h3>Controles</h3>
<ul>
<li>Toque nas cartas para selecionar. <b>Baixar</b> cria um jogo; tocar num jogo seu adiciona as selecionadas.</li>
<li>Arraste uma carta até um jogo seu para adicionar, ou até o lixo para descartar.</li>
</ul>`;

const ORDEM_NAIPE = { P: 0, O: 1, E: 2, C: 3 };
const ordenar = (cartas) =>
  cartas.slice().sort((a, b) => {
    if (ehCuringa(a) !== ehCuringa(b)) return ehCuringa(a) ? 1 : -1;
    if (ehCuringa(a)) return a.coringa - b.coringa;
    return ORDEM_NAIPE[a.naipe] - ORDEM_NAIPE[b.naipe] || a.valor - b.valor;
  });

export class UICanastra extends MesaBase {
  get divisores() {
    return [7.2, 8.4];
  }
  get alturas() {
    return [0.09, 0.13];
  }
  get assentosEmLinha() {
    return true;
  }

  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.modo = 'espera';
    this.ordens = new Map();
    this.selecionadas = new Set();
    this.novas = new Set();
    this.distribuindo = false;
    this.arrastando = false;
    this.elSolto = null;
    this.historico = [[0], [0]];
    this.montarMesa({
      partida,
      humanos,
      niveis,
      escala,
      aoSair,
      regras: REGRAS_CANASTRA,
      classeMesa: 'linha',
      centro: `<div class="canastra-mesa">
        <div class="jogos" id="jogos-eles"></div>
        <div class="centro-canastra">
          <div class="pilha" data-pilha="monte"></div>
          <div class="mortos" id="mortos"></div>
          <div class="lixo-espalhado" data-pilha="lixo" id="lixo"></div>
        </div>
        <div class="jogos nossos" id="jogos-nos"></div>
      </div>`,
    });
    this.$('#acoes').addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      const a = b.dataset.acao;
      if (a === 'organizar') this.organizar();
      else if (a === 'baixar') this.baixar();
      else if (a === 'descartar' && this.selecionadas.size === 1) this.descartar([...this.selecionadas][0]);
    });
    this.render();
  }

  // Cada compra, jogo baixado ou descarte tem o seu tempo.
  jogadaAutomatica(r) {
    if (r.modo === 'comprar') return 'monte';
    const mao = this.partida.visaoDe(this.viewer).mao;
    const nota = (c) => (ehCuringa(c) ? 100 : 0) + valorCarta(c);
    return { tipo: 'descartar', cartaId: mao.slice().sort((a, b) => nota(a) - nota(b))[0].id };
  }

  aoTrocarVisao() {
    this.selecionadas = new Set();
    this.novas = new Set();
  }

  deveEsconder(r, valor) {
    return r.modo === 'acao' && valor && valor.tipo === 'descartar';
  }

  iniciarPedido(r) {
    if (r.modo === 'acao' && r.dados && r.dados.erro) this.toast(r.dados.erro, 2000);
    super.iniciarPedido(r);
  }

  responder(valor) {
    this.selecionadas = new Set();
    super.responder(valor);
  }

  visao() {
    const v = this.partida.visaoDe(this.viewer);
    let ordem = this.ordens.get(this.viewer) || [];
    const ids = new Set(v.mao.map((c) => c.id));
    ordem = ordem.filter((id) => ids.has(id));
    const conhecidas = new Set(ordem);
    const faltam = v.mao.filter((c) => !conhecidas.has(c.id));
    if (faltam.length) {
      if (!ordem.length) ordem = ordenar(v.mao).map((c) => c.id);
      else ordem.push(...ordenar(faltam).map((c) => c.id));
    }
    this.ordens.set(this.viewer, ordem);
    for (const id of [...this.selecionadas]) if (!ids.has(id)) this.selecionadas.delete(id);
    return v;
  }

  meuTime(v) {
    return v.jogadores[this.viewer].time;
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.visao();
    const time = this.meuTime(v);
    this.renderAssentos(v, (p) => ({
      cartas: this.distribuindo ? 0 : p.nCartas,
      fora: false,
      vez: v.vez === p.indice,
      classe: p.time === time ? 'parceiro' : '',
    }));
    this.renderCentro(v);
    this.renderJogos(v);
    this.renderZonaMao(v);
    this.renderPlacar(v);
  }

  renderCentro(v) {
    const comprar = this.modo === 'comprar' && this.maoVisivel;
    const monte = this.$('[data-pilha="monte"]');
    const camadas = v.tamanhoMonte === 0 ? 0 : Math.min(4, Math.ceil(v.tamanhoMonte / 15));
    monte.className = `pilha ${comprar ? 'ativa' : ''}`;
    monte.innerHTML = `<div class="pilha-cartas">${
      camadas
        ? Array.from({ length: camadas }, (_, k) => htmlVerso('', `transform: translate(${-k * 1.5}px, ${-k * 1.5}px)`)).join('')
        : '<div class="carta vazia"></div>'
    }</div><span class="contador">${v.tamanhoMonte}</span>`;
    this.$('#mortos').innerHTML = Array.from({ length: v.mortos }, (_, k) => htmlVerso('', `transform: rotate(${k ? 8 : -6}deg)`)).join('');
    const lixo = this.$('#lixo');
    lixo.className = `lixo-espalhado ${comprar && v.lixo.length ? 'ativa' : ''} ${this.modo === 'acao' ? 'destino' : ''}`;
    const visiveis = v.lixo.slice(-12);
    lixo.innerHTML = visiveis.length
      ? visiveis.map((c) => htmlCarta(c)).join('') + (v.lixo.length > 1 ? `<span class="contador">${v.lixo.length}</span>` : '')
      : '<div class="carta vazia"></div>';
  }

  renderJogos(v) {
    const time = this.meuTime(v);
    const desenhar = (jogos, nossos) =>
      jogos
        .map((j) => {
          const cls = j.canastra ? (j.limpa ? 'limpa' : 'suja') : '';
          return `<div class="jogo-mesa ${cls} ${nossos && this.modo === 'acao' ? 'clicavel' : ''}" data-jogo="${j.id}">${j.cartas
            .map((c) => htmlCarta(c))
            .join('')}${j.canastra ? `<span class="selo">${j.limpa ? 200 : 100}</span>` : ''}</div>`;
        })
        .join('');
    this.$('#jogos-nos').innerHTML = desenhar(v.times[time].jogos, true);
    this.$('#jogos-eles').innerHTML = desenhar(v.times[1 - time].jogos, false);
  }

  renderZonaMao(v) {
    this.$('#eu-nome').textContent = this.multi && this.maoVisivel ? this.nome(this.viewer) : '';
    this.$('#zona-mao').classList.toggle('vez', v.vez === this.viewer && this.maoVisivel);
    const botoes = [];
    if (this.maoVisivel && v.mao.length && !this.distribuindo) botoes.push('<button class="botao pequeno" data-acao="organizar">Organizar</button>');
    if (this.modo === 'acao') {
      const sel = this.cartasSelecionadas(v);
      if (sel.length >= 3) botoes.push(`<button class="botao principal pequeno" data-acao="baixar" ${analisarJogo(sel) ? '' : 'disabled'}>Baixar</button>`);
      if (sel.length === 1) botoes.push('<button class="botao pequeno" data-acao="descartar">Descartar</button>');
    }
    this.$('#acoes').innerHTML = botoes.join('');
    this.renderMao(v);
  }

  cartasSelecionadas(v) {
    return v.mao.filter((c) => this.selecionadas.has(c.id));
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
      const ordem = this.ordens.get(this.viewer) || [];
      n = ordem.length;
      html = ordem
        .map((id) => htmlCarta(porId.get(id), [this.selecionadas.has(id) ? 'selecionada' : '', this.novas.has(id) ? 'nova' : ''].join(' ')))
        .join('');
    }
    this.ajustarSobreposicao(mao, n, 0.7);
    mao.innerHTML = html;
  }

  nomeTime(v, t) {
    const membros = v.times[t].membros;
    if (!this.multi && membros.includes(this.humanos[0])) {
      return membros.length > 1 ? `Você & ${membros.filter((m) => m !== this.humanos[0]).map((m) => this.nome(m)).join('')}` : 'Você';
    }
    return membros.map((m) => this.nome(m)).join(' & ');
  }

  renderPlacar(v) {
    this.renderPlacarPapel(
      [0, 1].map((t) => ({
        nome: this.nomeTime(v, t),
        hist: this.historico[t],
        cls: v.vez !== null && v.jogadores[v.vez] && v.jogadores[v.vez].time === t ? 'vez' : '',
        extra: v.times[t].pegouMorto ? ' <small class="lapis">morto</small>' : '',
      })),
      v.numeroMao ? `mão ${v.numeroMao} · até ${v.opcoes.meta}` : ''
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
      return;
    }
    if (!this.maoVisivel) return;
    const pilha = ev.target.closest('[data-pilha]');
    if (pilha && this.modo === 'comprar') {
      const origem = pilha.dataset.pilha;
      if (origem === 'lixo' && !this.partida.visaoDe(this.viewer).lixo.length) return;
      this.responder(origem);
      return;
    }
    const jogo = ev.target.closest('#jogos-nos [data-jogo]');
    if (jogo && this.modo === 'acao') this.adicionar(Number(jogo.dataset.jogo), [...this.selecionadas]);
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
    g.alvo = null;
    const lixo = this.$('#lixo');
    const sobreLixo = this.modo === 'acao' && this.dentro(ev, this.rectDe(lixo), 16);
    lixo.classList.toggle('alvo', sobreLixo);
    if (sobreLixo) g.alvo = 'lixo';
    for (const el of this.raiz.querySelectorAll('#jogos-nos [data-jogo]')) {
      const sobre = !sobreLixo && this.modo === 'acao' && this.dentro(ev, this.rectDe(el), 8);
      el.classList.toggle('alvo', sobre);
      if (sobre) g.alvo = Number(el.dataset.jogo);
    }
    if (!g.alvo && this.sobreAMao(ev)) this.posicionarVaga(ev.clientX);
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
    for (const el of this.raiz.querySelectorAll('.alvo')) el.classList.remove('alvo');
    if (!cancelado && g.alvo === 'lixo') {
      this.elSolto = g.el;
      this.removerVaga(false);
      this.descartar(g.id);
      return;
    }
    if (!cancelado && typeof g.alvo === 'number') {
      const ids = this.selecionadas.has(g.id) ? [...this.selecionadas] : [g.id];
      g.el.remove();
      this.removerVaga(false);
      this.adicionar(g.alvo, ids);
      return;
    }
    const { nova, de } = this.soltarNaMao(g, this.ordens.get(this.viewer) || []);
    this.ordens.set(this.viewer, nova);
    this.render();
    this.animarDe(this.$(`#mao .carta[data-id="${g.id}"]`), de);
  }

  tocarCarta(id) {
    if (this.selecionadas.has(id)) this.selecionadas.delete(id);
    else this.selecionadas.add(id);
    this.renderZonaMao(this.visao());
  }

  organizar() {
    const antes = this.posicoesDaMao();
    this.ordens.set(this.viewer, ordenar(this.visao().mao).map((c) => c.id));
    this.renderZonaMao(this.visao());
    this.animarReordenacao(antes);
  }

  baixar() {
    if (this.modo !== 'acao') return;
    const sel = this.cartasSelecionadas(this.visao());
    if (!analisarJogo(sel)) {
      this.toast('Isso não forma um jogo');
      return;
    }
    this.responder({ tipo: 'baixar', cartas: sel.map((c) => c.id) });
  }

  adicionar(jogoId, ids) {
    if (this.modo !== 'acao') return;
    if (!ids.length) {
      this.toast('Selecione as cartas primeiro');
      this.render();
      return;
    }
    const v = this.visao();
    const jogo = v.times[this.meuTime(v)].jogos.find((j) => j.id === jogoId);
    const cartas = v.mao.filter((c) => ids.includes(c.id));
    if (!jogo || !analisarJogo([...jogo.cartas, ...cartas])) {
      this.toast('Não encaixa nesse jogo');
      this.render();
      return;
    }
    this.responder({ tipo: 'adicionar', jogo: jogoId, cartas: cartas.map((c) => c.id) });
  }

  descartar(id) {
    if (this.modo !== 'acao') {
      if (this.elSolto) {
        this.elSolto.remove();
        this.elSolto = null;
      }
      this.render();
      return;
    }
    this.responder({ tipo: 'descartar', cartaId: id });
  }

  criarAgenteHumano(indice) {
    return {
      escolherCompra: () => this.pedir(indice, 'comprar'),
      escolherAcao: (v) => this.pedir(indice, 'acao', { erro: v.erro }),
    };
  }

  // -------------------------------------------------------------------------
  // Eventos do motor
  // -------------------------------------------------------------------------
  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    const eu = (i) => i === this.viewer && this.maoVisivel;
    switch (e.tipo) {
      case 'maoInicio': {
        this.ordens = new Map();
        this.novas = new Set();
        this.selecionadas = new Set();
        this.distribuindo = true;
        this.render();
        const n = partida.jogadores.length;
        const ordem = Array.from({ length: n }, (_, k) => (e.dealer + 1 + k) % n);
        await this.animarDistribuicao(ordem, partida.opcoes.cartasPorJogador, this.rectPilha('monte'));
        this.distribuindo = false;
        this.render();
        this.animarEntradaMao();
        break;
      }
      case 'compra': {
        const origem = e.origem === 'lixo' ? [...this.$('#lixo').querySelectorAll('.carta')].map((el) => this.rectDe(el)) : [this.rectPilha('monte')];
        const antes = new Set(this.partida.visaoDe(this.viewer).mao.map((c) => c.id));
        if (eu(e.jogador) && e.cartas) this.novas = new Set(e.cartas.map((c) => c.id));
        this.render();
        if (eu(e.jogador) && !e.cartas) {
          const nova = this.partida.visaoDe(this.viewer).mao.find((c) => !antes.has(c.id));
          if (nova) this.novas = new Set([nova.id]);
          this.renderMao();
        }
        const destino = this.rectJogador(e.jogador);
        const rects = origem.slice(-10);
        const cartas = e.cartas ? e.cartas.slice(-rects.length) : null;
        const voos = rects.map((de, k) =>
          this.voar({ carta: cartas ? cartas[k] : null, de, para: destino, duracao: 480, atraso: k * 50 })
        );
        await Promise.all(voos);
        break;
      }
      case 'baixou':
      case 'adicionou': {
        const des = e.cartas.map((c) => {
          const el = eu(e.jogador) && this.$(`#mao .carta[data-id="${c.id}"]`);
          return el ? this.rectDe(el) : this.rectJogador(e.jogador);
        });
        this.render();
        const jogoEl = this.$(`[data-jogo="${e.jogo}"]`);
        if (jogoEl) {
          const alvos = e.cartas.map((c) => jogoEl.querySelector(`.carta[data-id="${c.id}"]`));
          alvos.forEach((el) => el && (el.style.visibility = 'hidden'));
          await Promise.all(
            e.cartas.map((c, k) =>
              alvos[k] ? this.voar({ carta: c, de: des[k], para: this.rectDe(alvos[k]), duracao: 420, atraso: k * 60 }) : null
            )
          );
          alvos.forEach((el) => el && (el.style.visibility = ''));
          const j = partida.times[partida.jogadores[e.jogador].time].jogos.find((x) => x.id === e.jogo);
          if (j && j.canastra && j.cartas.length - e.cartas.length < 7) this.toast(j.limpa ? 'Canastra limpa!' : 'Canastra suja', 1300);
        }
        if (!this.ehHumano(e.jogador)) await t(200);
        break;
      }
      case 'descarte': {
        let de = null;
        if (eu(e.jogador)) {
          if (this.elSolto) {
            de = this.rectDe(this.elSolto);
            this.elSolto.remove();
            this.elSolto = null;
          } else {
            const el = this.$(`#mao .carta[data-id="${e.carta.id}"]`);
            if (el) de = this.rectDe(el);
          }
        }
        if (!de) de = this.rectJogador(e.jogador);
        this.novas = new Set();
        this.render();
        const cartas = this.$('#lixo').querySelectorAll('.carta');
        const alvo = cartas[cartas.length - 1];
        if (alvo) {
          alvo.style.visibility = 'hidden';
          await this.voar({ carta: e.carta, de, para: this.rectDe(alvo), duracao: 440 });
          alvo.style.visibility = '';
        }
        if (!this.ehHumano(e.jogador)) await t(250);
        break;
      }
      case 'pegouMorto': {
        const de = this.rectDe(this.$('#mortos .carta') || this.$('#mortos'));
        const para = this.rectJogador(e.jogador);
        this.toast(`${this.nome(e.jogador)} pegou o morto`, 1500);
        await Promise.all([0, 1, 2, 3].map((k) => this.voar({ de, para, duracao: 450, atraso: k * 60 })));
        if (eu(e.jogador)) this.novas = new Set(this.partida.visaoDe(this.viewer).mao.map((c) => c.id));
        this.render();
        break;
      }
      case 'mortoVirouMonte':
        this.toast('O monte acabou: um morto virou monte');
        this.render();
        await t(800);
        break;
      case 'bateu':
        this.render();
        this.toast(`${this.nome(e.jogador)} bateu!`, 1500);
        await esperar(1300);
        break;
      case 'maoFim':
        e.detalhes.forEach((d) => this.historico[d.time].push(d.pontos));
        this.modo = 'espera';
        this.render();
        await this.resumoMao(e, partida);
        break;
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
  }

  resumoMao(e, partida) {
    const v = partida.visaoDe(this.viewer);
    const [a, b] = e.detalhes;
    const linha = (rotulo, x, y) =>
      x || y ? `<tr><td>${rotulo}</td><td>${x > 0 ? '+' : ''}${x}</td><td>${y > 0 ? '+' : ''}${y}</td></tr>` : '';
    const corpo = `<table class="tabela resumo-canastra">
      <tr><th></th><th>${esc(this.nomeTime(v, 0))}</th><th>${esc(this.nomeTime(v, 1))}</th></tr>
      ${linha('Cartas nos jogos', a.mesa, b.mesa)}
      ${linha('Canastras', a.canastras, b.canastras)}
      ${linha('Batida', a.batida, b.batida)}
      ${linha('Cartas na mão', a.naMao, b.naMao)}
      ${linha('Sem morto', a.morto, b.morto)}
      <tr class="total"><td>Mão</td><td><b>${a.total}</b></td><td><b>${b.total}</b></td></tr>
      <tr class="total"><td>Placar</td><td><b>${a.pontos}</b></td><td><b>${b.pontos}</b></td></tr>
    </table>`;
    const titulo = e.quemBateu !== null ? `${this.nome(e.quemBateu)} bateu` : 'As cartas acabaram';
    const acabou = Math.max(a.pontos, b.pontos) >= partida.opcoes.meta && a.pontos !== b.pontos;
    return this.mostrarResumo({ titulo, corpo, botao: acabou ? 'Resultado' : 'Próxima mão' });
  }

  mostrarFim({ partida, vencedores, stats }) {
    const { titulo, classe } = this.tituloFim(vencedores, false);
    const v = partida.visaoDe(this.viewer);
    const linhas = [0, 1]
      .map((t) => ({ t, pontos: partida.times[t].pontos }))
      .sort((x, y) => y.pontos - x.pontos)
      .map(({ t, pontos }) => ({
        nome: this.nomeTime(v, t),
        texto: pontos + ' pts',
        voce: partida.times[t].membros.some((m) => this.ehHumano(m)),
      }));
    return this.mostrarFimBase({ titulo, classe, linhas, stats });
  }
}
