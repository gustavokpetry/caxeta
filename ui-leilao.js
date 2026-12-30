// ui-leilao.js — interface do Leilão (estende a mesa comum).
import { MesaBase, htmlVerso, esc, esperar, vibrar, Cancelada } from './comum.js';
import { NAIPES_DINHEIRO } from './leilao.js';

export const REGRAS_LEILAO = `
<h2>Leilão</h2>
<h3>Objetivo</h3>
<p>Ter a coleção de animais que vale mais pontos. Para 3 a 6 jogadores. As 60 cartas de dinheiro são divididas por igual, e cada um recebe uma Receita Federal.</p>
<h3>A rodada</h3>
<ul>
<li>Um animal vai a leilão. Todos escolhem uma carta de dinheiro, em segredo, e revelam juntos.</li>
<li>O maior valor leva. As cartas usadas não voltam.</li>
<li>Empatou no valor? Decide a moeda: Kwanza perde de Real, que perde de Dólar, que perde de Euro. Mas a moeda de quem inicia a rodada vira a mais forte.</li>
</ul>
<h3>Receita Federal</h3>
<p>Depois da revelação, quem não ganhou pode usar a sua, uma vez por partida. Só uma vale por rodada. Existem dois tipos:</p>
<ul>
<li><b>Anula:</b> o animal é descartado.</li>
<li><b>Prorroga:</b> o animal acumula e vai junto na próxima rodada.</li>
</ul>
<h3>Chupacabra</h3>
<p>Vale −5 e, ao chegar, devora o animal mais valioso de quem o arrematou. Se houver empate, é sorteado.</p>
<h3>Fim</h3>
<p>A partida acaba com o dinheiro: 20 rodadas com 3 jogadores, 15 com 4, 12 com 5 e 10 com 6. No torneio são 8. O que estiver acumulado no fim não é de ninguém.</p>
<h3>Tempo</h3>
<p>Cada lance tem 30 segundos (dá para desligar no menu). Se acabar, vai a sua carta mais fraca.</p>
<h3>Controles</h3>
<p>Arraste a carta para a mesa ou toque duas vezes nela. Toque no nome de alguém para ver a coleção.</p>`;

const pts = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const nomeLance = (c) => `${NAIPES_DINHEIRO[c.naipe].simbolo} ${c.valor}`;

// As artes ficam em duas folhas; cada carta mostra um pedaço delas.
export function htmlArte(c, { classes = '', estilo = '', id = true } = {}) {
  let col, lin, folha, nome;
  if (c.tipo === 'din') [folha, col, lin, nome] = ['din', (c.valor - 1) / 14, c.naipe / 3, `${NAIPES_DINHEIRO[c.naipe].nome} ${c.valor}`];
  else {
    const k = c.tipo === 'rec' ? (c.efeito === 'anular' ? 26 : 27) : c.especie;
    [folha, col, lin, nome] = ['ani', (k % 7) / 6, Math.floor(k / 7) / 3, c.tipo === 'rec' ? `Receita Federal: ${c.efeito === 'anular' ? 'anula' : 'prorroga'} o leilão` : `${c.nome}, ${pts(c.pontos)}`];
  }
  return `<div class="carta arte ${folha} ${classes}" ${id ? `data-id="${c.id}"` : ''} role="img" aria-label="${nome}" style="background-position:${col * 100}% ${lin * 100}%;${estilo}"></div>`;
}

export class UILeilao extends MesaBase {
  get divisores() {
    return [5.8, 8];
  }
  get alturas() {
    return [0.105, 0.165];
  }
  get assentosEmLinha() {
    return true;
  }

  iniciarMesa(partida, { humanos, niveis, escala, aoSair }) {
    this.modo = 'espera';
    this.selecionada = null;
    this.arrastando = false;
    this.meuLance = null; // carta já entregue, esperando os outros
    this.virando = false;
    this.escondePremio = false;
    this.historico = partida.jogadores.map((_, i) => [partida.visaoDe(i) ? partida.visaoDe(i).jogadores[i].pontos : 0]);
    this.montarMesa({
      partida,
      humanos,
      niveis,
      escala,
      aoSair,
      regras: REGRAS_LEILAO,
      classeMesa: 'linha mesa-leilao',
      centro: '<div class="palco-leilao" id="palco" data-pilha="centro"></div>',
    });
    this.$('#acoes').addEventListener('click', (ev) => {
      if (ev.target.closest('[data-acao="lance"]') && this.selecionada !== null) this.darLance(this.selecionada);
    });
    this.$('#mesa').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-colecao]') || ev.target.closest('.assento .placa')?.parentNode;
      if (b) this.verColecao(Number(b.dataset.colecao ?? b.dataset.i));
    });
    this.$('#painel').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-receita]');
      if (b && this.modo === 'receita') this.responder(b.dataset.receita === 'sim');
    });
    this.render();
  }

  aoTrocarVisao() {
    this.selecionada = null;
    this.meuLance = null;
  }
  deveEsconder() {
    return true;
  }
  iniciarPedido(r) {
    this.selecionada = null;
    if (r.modo === 'receita') vibrar(60);
    super.iniciarPedido(r);
  }
  responder(valor) {
    this.selecionada = null;
    super.responder(valor);
  }
  jogadaAutomatica(r) {
    if (r.modo === 'receita') return false;
    const mao = this.partida.visaoDe(this.viewer).mao;
    const id = mao.slice().sort((a, b) => a.valor - b.valor || a.naipe - b.naipe)[0].id;
    this.guardarLance(id);
    return id;
  }

  criarAgenteHumano(indice) {
    return {
      darLance: () => this.pedir(indice, 'lance'),
      usarReceita: (v, sinal) => (v.janelaMs ? this.janelaReceita(indice, v, sinal) : this.pedir(indice, 'receita')),
    };
  }

  // Receita pública: um botão por alguns segundos. Quem tocar primeiro usa.
  janelaReceita(jogador, v, sinal) {
    return new Promise((resolve) => {
      const area = this.$('#furar');
      if (!area) return resolve(false);
      const caixa = document.createElement('div');
      caixa.className = 'furar-caixa receita-caixa';
      caixa.innerHTML = `
        ${this.multi ? `<div class="furar-nome">${esc(this.nome(jogador))}</div>` : ''}
        ${this.multi ? '' : htmlArte({ tipo: 'rec', efeito: v.minhaReceita, id: 0 })}
        <div class="receita-botoes"><button class="botao bater" data-r="sim">${this.multi ? 'Usar a Receita' : v.minhaReceita === 'anular' ? 'Anular o leilão' : 'Prorrogar o leilão'}</button>
        <button class="botao" data-r="nao">Deixar passar</button></div>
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
      caixa.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-r]');
        if (b) terminar(b.dataset.r === 'sim');
      });
      if (sinal) sinal.addEventListener('abort', () => terminar(false), { once: true });
      vibrar(60);
    });
  }

  verColecao(i) {
    const p = this.partida && this.partida.visaoDe(this.viewer).jogadores[i];
    if (!p) return;
    const camada = this.$('#camada');
    const cartas = (l, cls = '') => l.map((a) => htmlArte(a, { classes: cls, id: false })).join('');
    camada.innerHTML = `<div class="modal"><div class="caixa colecao"><h2>${esc(p.nome)}: ${p.pontos} ${Math.abs(p.pontos) === 1 ? 'ponto' : 'pontos'}</h2>
      ${p.colecao.length ? `<div class="colecao-cartas">${cartas(p.colecao)}</div>` : '<p class="dica">Nenhum animal ainda.</p>'}
      ${p.devorados.length ? `<h3>Devorados pelo Chupacabra</h3><div class="colecao-cartas">${cartas(p.devorados, 'devorado')}</div>` : ''}
      <button class="botao principal" data-fechar>Fechar</button></div></div>`;
    camada.querySelector('[data-fechar]').addEventListener('click', () => (camada.innerHTML = ''));
  }

  // --- Desenho ----------------------------------------------------------------
  htmlVoo(carta) {
    return carta ? htmlArte(carta, { classes: 'voando' }) : htmlVerso('voando');
  }

  htmlLance(v, i) {
    const l = v.lances && v.lances.find((x) => x.jogador === i);
    if (l) return this.virando ? htmlVerso('lance') : htmlArte(l.carta, { classes: `lance ${v.leva === i ? 'maior' : 'menor'}` });
    if (i === this.viewer && this.meuLance && !this.multi) return htmlArte(this.meuLance, { classes: 'lance' });
    return `<div class="carta vazia"></div>`;
  }

  selo(p, v) {
    return `${v.inicia === p.indice ? '<span class="dealer" title="Inicia: a moeda dele é a mais forte">1º</span>' : ''}<b class="soma">${p.pontos}</b>${p.receita ? '<span class="selo-rf" title="Ainda tem a Receita Federal">RF</span>' : ''}`;
  }

  render() {
    if (!this.partida || !this.$('#mesa')) return;
    const v = this.partida.visaoDe(this.viewer);
    if (!v) return;
    this.renderAssentos({ ...v, dealer: -1 }, (p) => ({
      cartas: 0,
      leque: this.htmlLance(v, p.indice),
      fora: false,
      vez: false,
      classe: v.leva === p.indice && !this.virando ? 'ganhou' : '',
      extra: this.selo(p, v),
    }));
    this.renderPalco(v);
    this.renderPainel(v);
    this.renderZonaMao(v);
    this.renderPlacar(v);
  }

  renderPalco(v) {
    const eu = v.jogadores[this.viewer];
    const total = v.premio.reduce((s, a) => s + (a.chupa && v.opcoes.chupaZero ? 0 : a.pontos), 0);
    const nomes = v.premio.map((a) => a.nome).join(' e ');
    const h = v.hierarquia && !this.virando ? v.hierarquia : null;
    const moedas = (h || [0, 1, 2, 3]).map((n, k) => `<span class="moeda n${n} ${h && k === 3 ? 'forte' : ''}">${NAIPES_DINHEIRO[n].simbolo}</span>`).join('<i>‹</i>');
    this.$('#palco').innerHTML = `
      <div class="premio ${v.premio.length > 1 ? 'varios' : ''}" id="premio" ${this.escondePremio ? 'style="visibility:hidden"' : ''}>${v.premio.map((a) => htmlArte(a)).join('') || '<div class="carta vazia"></div>'}</div>
      <div class="info-leilao">
        <b class="nome-premio">${esc(nomes)}</b>
        ${v.premio.length > 1 ? `<span>Acumulado: ${pts(total)}</span>` : v.premio[0] && v.premio[0].chupa ? '<span>Devora o seu melhor animal</span>' : ''}
        <span class="moedas" title="Só desempata">${moedas}</span>
        <small>${h ? 'Ordem no desempate' : `No desempate, a moeda de ${esc(this.nome(v.inicia))} vale mais`}</small>
      </div>
      <div class="meu-lance ${this.modo === 'lance' && this.maoVisivel ? 'destino' : ''} ${v.leva === this.viewer && !this.virando ? 'ganhou' : ''}" id="meu-lance">${this.htmlLance(v, this.viewer)}
        <button class="placa placa-eu" data-colecao="${this.viewer}">${this.multi ? esc(eu.nome) : 'Você'} ${this.selo(eu, v)}</button></div>`;
  }

  renderPainel(v) {
    this.$('#painel').innerHTML =
      this.modo === 'receita' && this.maoVisivel
        ? `<div class="painel-decisao">${htmlArte({ tipo: 'rec', efeito: v.minhaReceita, id: 0 })}
          <b class="painel-titulo">Usar a Receita contra ${esc(this.nome(v.leva))}?</b>
          <small>${v.minhaReceita === 'anular' ? 'O animal é descartado.' : 'O animal acumula para a próxima rodada.'}</small>
          <div class="linha-botoes"><button class="botao bater" data-receita="sim">Usar</button><button class="botao" data-receita="nao">Não usar</button></div></div>`
        : '';
  }

  renderZonaMao(v) {
    this.$('#eu-nome').textContent = this.multi && this.maoVisivel ? this.nome(this.viewer) : '';
    this.$('#zona-mao').classList.toggle('vez', this.modo === 'lance' && this.maoVisivel);
    this.$('#acoes').innerHTML =
      this.modo === 'lance' && this.maoVisivel
        ? this.selecionada !== null
          ? '<button class="botao principal" data-acao="lance">Dar o lance</button>'
          : '<span class="dica-lance">Escolha o seu lance</span>'
        : v.fase === 'lances' && this.meuLance
          ? '<span class="dica-lance">Esperando os outros</span>'
          : '';
    this.renderMao(v);
  }

  renderMao(v = null) {
    if (!this.partida || this.arrastando) return;
    v = v || this.partida.visaoDe(this.viewer);
    const mao = this.$('#mao');
    const lista = v.mao.filter((c) => !this.meuLance || c.id !== this.meuLance.id).sort((a, b) => a.valor - b.valor || a.naipe - b.naipe);
    const n = lista.length;
    const duas = n > 10;
    mao.classList.add('mao-ultima');
    mao.classList.toggle('duas', duas);
    const html = (c) => (this.maoVisivel ? htmlArte(c, { classes: this.selecionada === c.id ? 'selecionada' : '' }) : htmlVerso());
    const m = duas ? Math.ceil(n / 2) : n;
    mao.innerHTML = duas ? `<div class="fileira">${lista.slice(0, m).map(html).join('')}</div><div class="fileira">${lista.slice(m).map(html).join('')}</div>` : lista.map(html).join('');
    this.ajustarSobreposicao(mao, m, 1.06);
  }

  renderPlacar(v) {
    this.renderPlacarPapel(
      v.jogadores.map((p) => ({ nome: p.nome, hist: this.historico[p.indice].slice(-3), cls: '' })),
      v.rodada ? `rodada ${v.rodada} de ${v.totalRodadas}` : ''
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
      if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 8 || this.modo !== 'lance') return;
      const w = g.el.getBoundingClientRect().width;
      this.pegarCartaDaMao(g.el);
      g.el.style.setProperty('--cw', `${w}px`);
      g.ativo = true;
      this.arrastando = true;
    }
    ev.preventDefault();
    this.moverArrastada(g, ev);
    g.sobre = ev.clientY < this.$('#zona-mao').getBoundingClientRect().top - 10;
    this.$('#meu-lance').classList.toggle('alvo', g.sobre);
  }

  aoSoltar(ev, cancelado) {
    const g = this.gesto;
    if (!g || ev.pointerId !== g.pid) return;
    this.gesto = null;
    if (!g.ativo) {
      if (!cancelado && this.modo === 'lance') {
        if (this.selecionada === g.id) this.darLance(g.id);
        else {
          this.selecionada = g.id;
          this.renderZonaMao(this.partida.visaoDe(this.viewer));
        }
      }
      return;
    }
    this.arrastando = false;
    const de = this.rectDe(g.el);
    g.el.remove();
    if (!cancelado && g.sobre) this.darLance(g.id, de);
    else {
      this.render();
      this.animarDe(this.$(`#mao .carta[data-id="${g.id}"]`), de);
    }
  }

  guardarLance(id) {
    if (!this.multi) this.meuLance = this.partida.visaoDe(this.viewer).mao.find((c) => c.id === id);
  }

  darLance(id, de = null) {
    if (this.modo !== 'lance') return;
    const el = this.$(`#mao .carta[data-id="${id}"]`);
    const origem = de || (el && this.rectDe(el));
    this.guardarLance(id);
    this.responder(id);
    if (this.meuLance) this.animarDe(this.$('#meu-lance .carta'), origem);
  }

  // --- Eventos ----------------------------------------------------------------
  lugarDoLance(i) {
    return this.$(i === this.viewer ? '#meu-lance .carta' : `.assento[data-i="${i}"] .carta`);
  }

  async virar(el) {
    if (el) await el.animate([{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0deg)' }], { duration: 300 * this.escalaAnim, easing: 'ease-out' }).finished.catch(() => {});
  }

  async onEvento(e, partida) {
    if (partida !== this.partida) throw new Cancelada();
    const t = (ms) => esperar(ms * this.escala);
    switch (e.tipo) {
      case 'leilaoAberto': {
        this.meuLance = null;
        this.render();
        const el = this.$('#premio .carta:last-child');
        if (e.premio.some((a) => a.chupa)) this.toast('Cuidado com o Chupacabra', 1500);
        else if (e.premio.length > 1) this.toast('Leilão acumulado', 1400);
        await this.virar(el);
        await t(250);
        break;
      }
      case 'revelou': {
        this.meuLance = null;
        this.virando = true;
        this.render();
        await t(450);
        this.virando = false;
        this.render();
        await Promise.all(e.lances.map((l) => this.virar(this.lugarDoLance(l.jogador))));
        const c = e.lances.find((l) => l.jogador === e.leva).carta;
        this.toast(`Maior lance: ${this.nome(e.leva)}, ${nomeLance(c)}`, 1900);
        await t(1700);
        break;
      }
      case 'receita': {
        this.render();
        await this.gritar(e.jogador, 'Receita!');
        this.toast(e.efeito === 'anular' ? `${this.nome(e.jogador)} anulou: animal descartado` : `${this.nome(e.jogador)} prorrogou: acumula para a próxima`, 2200);
        await t(1900);
        break;
      }
      case 'arrematou': {
        const de = [...this.raiz.querySelectorAll('#premio .carta')].map((el) => this.rectDe(el));
        const lugar = this.lugarDoLance(e.jogador);
        const para = lugar && this.rectDe(lugar);
        this.escondePremio = true;
        this.render();
        if (para) await Promise.all(e.premio.map((a, k) => this.voar({ carta: a, de: de[k] || de[0], para, duracao: 560, atraso: k * 90 })));
        if (e.premio.some((a) => a.chupa)) {
          await this.gritar(e.jogador, 'Chupacabra!');
          if (e.devorados.length) {
            this.toast(`Devorou ${e.devorados.map((a) => a.nome).join(' e ')} de ${this.nome(e.jogador)}`, 2200);
            await t(1700);
          }
        } else this.toast(`${this.nome(e.jogador)} levou ${e.premio.map((a) => a.nome).join(' e ')}`, 1500);
        await t(900);
        break;
      }
      case 'leilaoFim':
        this.escondePremio = false;
        e.pontos.forEach((x, i) => {
          const h = this.historico[i];
          if (h[h.length - 1] !== x) h.push(x);
        });
        this.modo = 'espera';
        break;
      default:
        this.render();
    }
    if (partida !== this.partida) throw new Cancelada();
  }

  mostrarFim({ partida, vencedores, stats }) {
    const { titulo, classe } = this.tituloFim(vencedores, !!vencedores && vencedores.length > 1);
    const v = partida.visaoDe(this.viewer);
    const linhas = v.jogadores
      .slice()
      .sort((a, b) => b.pontos - a.pontos)
      .map((p) => ({ nome: p.nome, texto: `${p.pontos} ${Math.abs(p.pontos) === 1 ? 'pt' : 'pts'}, ${p.colecao.length} ${p.colecao.length === 1 ? 'animal' : 'animais'}`, voce: this.ehHumano(p.indice) }));
    return this.mostrarFimBase({ titulo, classe, linhas, stats });
  }
}
