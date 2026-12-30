// leilao.js — Leilão: o jogo de cartas do Gustavo (repositório "leilao"), com as
// mesmas regras do motor original. 3 a 6 jogadores, uma carta de dinheiro por
// rodada, tudo ao mesmo tempo; o maior lance leva o animal.
import { embaralhar } from './engine.js';

// Do mais fraco ao mais forte. O naipe só desempata, e o de quem inicia vira o mais forte.
export const NAIPES_DINHEIRO = [
  { nome: 'Kwanza', simbolo: 'Kz' },
  { nome: 'Real', simbolo: 'R$' },
  { nome: 'Dólar', simbolo: 'US$' },
  { nome: 'Euro', simbolo: '€' },
];
// [nome, pontos, quantas cartas]. A posição é o lugar da arte na folha de imagens.
export const ANIMAIS = [
  ['Chupacabra', -5, 2],
  ['Burro', 0, 2],
  ['Ave branca', 1, 4],
  ['Cabra', 1, 4],
  ['Coelho', 1, 4],
  ['Galinha', 1, 5],
  ['Ganso', 1, 4],
  ['Ovelha', 1, 5],
  ['Pato', 1, 4],
  ['Pintinho', 1, 5],
  ['Pintinho no ovo', 1, 3],
  ['Porco', 1, 5],
  ['Porquinho-da-índia', 1, 3],
  ['Sapo', 1, 3],
  ['Vaca', 1, 5],
  ['Gato', 2, 4],
  ['Cão', 3, 1],
  ['Papagaio', 3, 2],
  ['Peru', 3, 2],
  ['Carneiro', 5, 1],
  ['Cavalo', 5, 1],
  ['Galo', 5, 1],
  ['Husky', 5, 1],
  ['Javali', 5, 1],
  ['Pavão', 5, 1],
  ['Touro', 5, 1],
];
const PADRAO = { receita: 'publica', efeito: 'carta', inicia: 'proximo', chupaZero: false, chupaDevora: false, rodadas: 0, janelaMs: 7000 };
export function opcoesLeilao(o = {}) {
  const r = { ...PADRAO, ...o };
  if (!['publica', 'secreta'].includes(r.receita)) r.receita = PADRAO.receita;
  if (!['carta', 'anular'].includes(r.efeito)) r.efeito = PADRAO.efeito;
  if (!['proximo', 'vencedor'].includes(r.inicia)) r.inicia = PADRAO.inicia;
  r.chupaZero = !!r.chupaZero;
  r.chupaDevora = !!r.chupaDevora;
  return r;
}

export const criarDinheiro = () => NAIPES_DINHEIRO.flatMap((_, naipe) => Array.from({ length: 15 }, (_, k) => Object.freeze({ id: naipe * 15 + k, tipo: 'din', naipe, valor: k + 1 })));
export function criarAnimais() {
  let id = 100;
  return ANIMAIS.flatMap(([nome, pontos, n], especie) => Array.from({ length: n }, () => Object.freeze({ id: id++, tipo: 'ani', especie, nome, pontos, chupa: especie === 0 })));
}
export const criarReceitas = () => Array.from({ length: 6 }, (_, k) => Object.freeze({ id: 200 + k, tipo: 'rec', efeito: k < 3 ? 'prorrogar' : 'anular' }));

export const hierarquia = (naipe) => [0, 1, 2, 3].filter((n) => n !== naipe).concat(naipe);
// lances na ordem da mesa, a partir de quem inicia. Devolve do maior ao menor.
export function classificarLances(lances) {
  const h = hierarquia(lances[0].carta.naipe);
  return lances.slice().sort((a, b) => b.carta.valor - a.carta.valor || h.indexOf(b.carta.naipe) - h.indexOf(a.carta.naipe));
}

export class PartidaLeilao {
  constructor({ jogadores, rng = Math.random, opcoes = {}, aoEvento = null }) {
    if (jogadores.length < 3 || jogadores.length > 6) throw new Error('O Leilão é para 3 a 6 jogadores.');
    this.rng = rng;
    this.opcoes = opcoesLeilao(opcoes);
    this.aoEvento = aoEvento;
    this.jogadores = jogadores.map((j, indice) => ({ indice, nome: j.nome, agente: j.agente, mao: [], receita: null, colecao: [], devorados: [], eliminado: false }));
    const n = jogadores.length;
    const cheia = 60 / n;
    this.totalRodadas = this.opcoes.rodadas > 0 ? Math.min(cheia, this.opcoes.rodadas) : cheia;
    const dinheiro = embaralhar(criarDinheiro(), rng);
    const receitas = embaralhar(criarReceitas(), rng);
    this.jogadores.forEach((p, i) => {
      p.mao = dinheiro.slice(i * this.totalRodadas, (i + 1) * this.totalRodadas);
      p.receita = receitas[i];
    });
    this.monte = embaralhar(criarAnimais(), rng);
    this.acumulado = [];
    this.inicia = Math.floor(rng() * n);
    this.rodada = 0;
    this.fase = 'inicio';
    this.vencedores = null;
    this.limpar();
  }

  limpar() {
    this.premio = [];
    this.lances = null; // só depois de revelados: [{ jogador, carta }] na ordem da mesa
    this.leva = null; // quem deu o maior lance
    this.usada = null; // { jogador, efeito }
  }

  ativos() {
    return this.jogadores;
  }
  valorDe(a) {
    return a.chupa && this.opcoes.chupaZero ? 0 : a.pontos;
  }
  pontosDe(p) {
    return p.colecao.reduce((s, a) => s + this.valorDe(a), 0);
  }
  ordem() {
    const n = this.jogadores.length;
    return Array.from({ length: n }, (_, k) => (this.inicia + k) % n);
  }
  efeitoDe(receita) {
    return this.opcoes.efeito === 'anular' ? 'anular' : receita.efeito;
  }

  visaoDe(i) {
    const eu = this.jogadores[i];
    return {
      jogo: 'leilao',
      eu: i,
      mao: eu.mao.slice(),
      minhaReceita: eu.receita ? this.efeitoDe(eu.receita) : null,
      premio: this.premio.slice(),
      lances: this.lances ? this.lances.slice() : null,
      leva: this.leva,
      usada: this.usada,
      inicia: this.inicia,
      hierarquia: this.lances ? hierarquia(this.lances[0].carta.naipe) : null,
      rodada: this.rodada,
      totalRodadas: this.totalRodadas,
      nMonte: this.monte.length,
      fase: this.fase,
      vez: null,
      jogadores: this.jogadores.map((p) => ({ indice: p.indice, nome: p.nome, nCartas: p.mao.length, pontos: this.pontosDe(p), colecao: p.colecao.slice(), devorados: p.devorados.slice(), receita: !!p.receita, eliminado: false })),
      opcoes: { ...this.opcoes },
    };
  }

  async emitir(tipo, dados = {}) {
    const evento = Object.freeze({ tipo, rodada: this.rodada, ...dados });
    for (const p of this.jogadores) if (p.agente && typeof p.agente.observar === 'function') await p.agente.observar(evento, p.indice);
    if (this.aoEvento) await this.aoEvento(evento, this);
  }

  colocacao() {
    const pts = this.jogadores.map((p) => this.pontosDe(p));
    return [...new Set(pts)].sort((a, b) => b - a).map((x) => pts.flatMap((y, i) => (y === x ? [i] : [])));
  }

  async jogar() {
    await this.emitir('partidaInicio');
    while (this.rodada < this.totalRodadas) await this.jogarRodada();
    // O que ficou acumulado na última rodada não é de ninguém.
    this.acumulado = [];
    this.vencedores = this.colocacao()[0];
    this.fase = 'fimPartida';
    await this.emitir('partidaFim', { vencedores: this.vencedores.slice() });
    return this.vencedores;
  }

  async jogarRodada() {
    this.rodada++;
    this.limpar();
    this.premio = this.acumulado.splice(0);
    if (this.monte.length) this.premio.push(this.monte.shift());
    this.fase = 'lances';
    await this.emitir('leilaoAberto', { premio: this.premio.slice(), inicia: this.inicia });

    const ordem = this.ordem();
    const escolhidas = await Promise.all(
      ordem.map(async (i) => {
        const p = this.jogadores[i];
        const id = await p.agente.darLance(this.visaoDe(i));
        const carta = p.mao.find((c) => c.id === id);
        if (!carta) throw new Error(`${p.nome} deu um lance com uma carta que não tem.`);
        return { jogador: i, carta };
      })
    );
    for (const { jogador, carta } of escolhidas) {
      const p = this.jogadores[jogador];
      p.mao = p.mao.filter((c) => c !== carta);
    }
    this.lances = escolhidas;
    this.leva = classificarLances(escolhidas)[0].jogador;
    this.fase = 'revelado';
    await this.emitir('revelou', { lances: escolhidas.slice(), leva: this.leva });

    await this.oferecerReceita(ordem.filter((i) => i !== this.leva && this.jogadores[i].receita));
    if (this.usada) await this.emitir('receita', { ...this.usada, alvo: this.leva, premio: this.premio.slice() });
    else await this.entregar(this.jogadores[this.leva]);
    this.fase = 'fimRodada';
    const n = this.jogadores.length;
    this.inicia = this.opcoes.inicia === 'vencedor' && !this.usada ? this.leva : (this.inicia + 1) % n;
    await this.emitir('leilaoFim', { leva: this.usada ? null : this.leva, pontos: this.jogadores.map((p) => this.pontosDe(p)) });
  }

  // Uma Receita por rodada, e nunca contra si mesmo.
  async oferecerReceita(podem) {
    if (!podem.length || !this.premio.length) return;
    this.fase = 'receita';
    const pedir = (i, sinal) => Promise.resolve(this.jogadores[i].agente.usarReceita({ ...this.visaoDe(i), janelaMs: this.opcoes.receita === 'publica' ? this.opcoes.janelaMs : 0 }, sinal));
    let quem = null;
    if (this.opcoes.receita === 'secreta') {
      const querem = await Promise.all(podem.map((i) => pedir(i).catch(() => false)));
      const k = querem.findIndex(Boolean); // na ordem da mesa, a partir de quem iniciou
      quem = k < 0 ? null : podem[k];
    } else {
      const ctrl = new AbortController();
      quem = await new Promise((fim) => {
        let faltam = podem.length;
        let feito = false;
        const encerrar = (x) => {
          if (feito) return;
          feito = true;
          clearTimeout(tempo);
          ctrl.abort();
          fim(x);
        };
        const tempo = setTimeout(() => encerrar(null), this.opcoes.janelaMs + 400);
        for (const i of podem) {
          pedir(i, ctrl.signal).then(
            (sim) => (sim ? encerrar(i) : --faltam === 0 && encerrar(null)),
            () => --faltam === 0 && encerrar(null)
          );
        }
      });
    }
    if (quem === null) return;
    const p = this.jogadores[quem];
    const efeito = this.efeitoDe(p.receita);
    p.receita = null;
    this.usada = { jogador: quem, efeito };
    if (efeito === 'prorrogar') this.acumulado.push(...this.premio);
  }

  async entregar(p) {
    const devorados = [];
    for (const a of this.premio) {
      if (a.chupa) {
        const alvos = p.colecao.filter((x) => this.opcoes.chupaDevora || !x.chupa);
        if (alvos.length) {
          const max = Math.max(...alvos.map((x) => this.valorDe(x)));
          const tops = alvos.filter((x) => this.valorDe(x) === max);
          const d = tops[Math.floor(this.rng() * tops.length)];
          p.colecao = p.colecao.filter((x) => x !== d);
          p.devorados.push(d);
          devorados.push(d);
        }
      }
      p.colecao.push(a);
    }
    await this.emitir('arrematou', { jogador: p.indice, premio: this.premio.slice(), devorados });
  }
}

// ---------------------------------------------------------------------------
// Bots
// ---------------------------------------------------------------------------
export function criarBotLeilao(nivel, opcoes = {}) {
  return new BotLeilao(nivel, opcoes);
}

class BotLeilao {
  constructor(nivel, { rng = Math.random, escalaTempo = 1 } = {}) {
    this.nivel = nivel;
    this.rng = rng;
    this.escalaTempo = escalaTempo;
    this.vistos = new Set(); // animais que já saíram do monte
  }

  observar(e) {
    if (e.tipo === 'leilaoAberto') for (const a of e.premio) this.vistos.add(a.id);
  }

  esperar(min, max) {
    const ms = (min + this.rng() * (max - min)) * this.escalaTempo;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  valor(v, i, premio = v.premio) {
    const p = v.jogadores[i];
    let s = 0;
    const tem = p.colecao.filter((a) => !a.chupa).map((a) => a.pontos);
    for (const a of premio) {
      s += a.chupa && v.opcoes.chupaZero ? 0 : a.pontos;
      if (a.chupa && tem.length) s -= Math.max(...tem);
      else tem.push(a.pontos);
    }
    return s;
  }

  async darLance(v) {
    await this.esperar(700, 2200);
    const mao = v.mao.slice().sort((a, b) => a.valor - b.valor || a.naipe - b.naipe);
    const k = (q) => mao[Math.max(0, Math.min(mao.length - 1, Math.round(q * (mao.length - 1))))].id;
    if (this.nivel === 1) return k(this.rng() * 0.7 + (this.valor(v, v.eu) >= 3 ? 0.3 : 0));
    const x = this.valor(v, v.eu);
    if (x <= 0) return mao[0].id;
    // Médio: como o bot do jogo original, proporcional ao valor do animal.
    if (this.nivel === 2) return k(Math.min(0.95, Math.max(0.05, x / 7 + (this.rng() - 0.5) * 0.35)));
    // Difícil: guarda cada carta para o animal que a merece. Compara este prêmio
    // com os que ainda podem sair e usa a carta da mesma altura na mão.
    const resto = criarAnimais().filter((a) => !this.vistos.has(a.id));
    const abaixo = resto.filter((a) => a.pontos < x).length;
    const iguais = resto.filter((a) => a.pontos === x).length;
    const q = (abaixo + iguais * (0.35 + this.rng() * 0.6)) / Math.max(1, resto.length);
    return k(q + (this.rng() - 0.5) * 0.1);
  }

  async usarReceita(v, sinal) {
    const x = this.valor(v, v.leva);
    const pts = v.jogadores.map((p) => p.pontos);
    const lider = pts[v.leva] + x >= Math.max(...pts);
    const falta = v.totalRodadas - v.rodada;
    let chance = 0;
    if (this.nivel === 1) chance = x > 0 ? 0.12 : 0;
    else if (x >= 3) chance = x >= 5 ? 0.75 : lider ? 0.6 : 0.3;
    if (this.nivel === 3) {
      if (x >= 5) chance = 0.9;
      else if (x > 0 && lider && falta <= 2) chance = 0.9;
      if (x > 0 && pts[v.eu] > pts[v.leva] + x) chance *= 0.4;
    }
    if (this.rng() >= chance) return false;
    if (this.escalaTempo === 0) return true;
    const ms = 1500 + this.rng() * 2200; // dá tempo de a pessoa usar antes
    return new Promise((ok) => {
      const t = setTimeout(() => ok(true), ms);
      sinal?.addEventListener('abort', () => {
        clearTimeout(t);
        ok(false);
      }, { once: true });
    });
  }
}
