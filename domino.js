// domino.js — Dominó: regras (motor) e bots. 2 ou 3 jogadores, ou 4 em duplas.
// 28 pedras, 7 para cada um. Com 2 ou 3 sobra o monte, e quem não tem pedra compra.
// A mão vale 1 (batida simples), 2 (carroça), 3 (lá e lô) ou 4 (cruzada).
import { embaralhar } from './engine.js';

export const FORMAS = {
  simples: { nome: 'Batida simples', valor: 1 },
  carroca: { nome: 'Carroça', valor: 2 },
  laelo: { nome: 'Lá e lô', valor: 3 },
  cruzada: { nome: 'Cruzada', valor: 4 },
  trancado: { nome: 'Jogo fechado', valor: 1 },
};

export function criarPedras() {
  const pedras = [];
  let id = 0;
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) pedras.push(Object.freeze({ id: id++, a, b }));
  return pedras;
}

export const ehDupla = (p) => p.a === p.b;
export const pontosDaPedra = (p) => p.a + p.b;
export const somaDaMao = (mao) => mao.reduce((t, p) => t + p.a + p.b, 0);
const tem = (p, n) => p.a === n || p.b === n;

// Jogadas possíveis: [{ id, lado }]. Mesa vazia: qualquer pedra (ou só a obrigatória).
export function legaisDe(mao, pontas, obrigatoria = null) {
  if (!pontas) return mao.filter((p) => obrigatoria === null || p.id === obrigatoria).map((p) => ({ id: p.id, lado: 'D' }));
  const r = [];
  for (const p of mao) {
    if (tem(p, pontas[0])) r.push({ id: p.id, lado: 'E' });
    if (tem(p, pontas[1])) r.push({ id: p.id, lado: 'D' });
  }
  return r;
}

// Que tipo de batida é a última pedra, dadas as pontas antes de jogá-la.
export function formaDaBatida(pedra, pontas) {
  if (!pontas) return 'simples';
  const [e, d] = pontas;
  const nosDois = tem(pedra, e) && tem(pedra, d);
  if (ehDupla(pedra)) return nosDois ? 'cruzada' : 'carroca';
  return nosDois && e !== d ? 'laelo' : 'simples';
}

// Quem sai na primeira mão: a maior dupla; sem dupla, a pedra mais pesada.
export function quemSai(maos) {
  let m = null;
  maos.forEach((mao, jogador) => {
    for (const p of mao) {
      const f = (ehDupla(p) ? 100 : 0) + pontosDaPedra(p) + Math.max(p.a, p.b) / 10;
      if (!m || f > m.f) m = { jogador, id: p.id, f };
    }
  });
  return { jogador: m.jogador, id: m.id };
}

export class PartidaDomino {
  constructor({ jogadores, rng = Math.random, opcoes = {}, aoEvento = null }) {
    if (jogadores.length < 2 || jogadores.length > 4) throw new Error('Dominó é para 2 a 4 jogadores.');
    this.rng = rng;
    this.opcoes = { meta: 6, ...opcoes };
    this.aoEvento = aoEvento;
    const nTimes = jogadores.length === 4 ? 2 : jogadores.length;
    this.jogadores = jogadores.map((j, indice) => ({ indice, nome: j.nome, agente: j.agente, mao: [], time: indice % nTimes, faltas: new Set(), eliminado: false }));
    this.times = Array.from({ length: nTimes }, (_, t) => ({ indice: t, membros: this.jogadores.filter((p) => p.time === t).map((p) => p.indice), pontos: 0 }));
    this.numeroMao = 0;
    this.fase = 'inicio';
    this.saida = null; // quem começa a próxima mão
    this.vencedores = null;
    this.zerarMao();
  }

  zerarMao() {
    this.mesa = []; // da esquerda para a direita: { id, a, b, esq, dir, jogador }
    this.centro = null; // id da primeira pedra jogada
    this.monte = [];
    this.vez = null;
    this.obrigatoria = null;
    this.resultado = null;
  }

  ativos() {
    return this.jogadores;
  }

  pontas() {
    return this.mesa.length ? [this.mesa[0].esq, this.mesa[this.mesa.length - 1].dir] : null;
  }

  legais(i) {
    return legaisDe(this.jogadores[i].mao, this.pontas(), this.obrigatoria);
  }

  visaoDe(i) {
    const eu = this.jogadores[i];
    const fim = this.fase !== 'jogo';
    return {
      jogo: 'domino',
      eu: i,
      time: eu.time,
      mao: eu.mao.slice(),
      mesa: this.mesa.slice(),
      centro: this.centro,
      pontas: this.pontas(),
      nMonte: this.monte.length,
      obrigatoria: this.vez === i ? this.obrigatoria : null,
      legais: this.vez === i ? this.legais(i) : [],
      vez: this.vez,
      fase: this.fase,
      numeroMao: this.numeroMao,
      resultado: this.resultado,
      times: this.times.map((t) => ({ ...t, membros: t.membros.slice() })),
      jogadores: this.jogadores.map((p) => ({
        indice: p.indice,
        nome: p.nome,
        nCartas: p.mao.length,
        time: p.time,
        eliminado: false,
        pontos: this.times[p.time].pontos,
        faltas: [...p.faltas], // números que todos viram que ele não tem
        abertas: fim ? p.mao.slice() : null, // no fim da mão todos mostram as pedras
      })),
      opcoes: { ...this.opcoes },
    };
  }

  async emitir(tipo, dados = {}) {
    const evento = Object.freeze({ tipo, mao: this.numeroMao, ...dados });
    for (const p of this.jogadores) if (p.agente && typeof p.agente.observar === 'function') await p.agente.observar(evento, p.indice);
    if (this.aoEvento) await this.aoEvento(evento, this);
  }

  async jogar() {
    await this.emitir('partidaInicio');
    while (this.times.every((t) => t.pontos < this.opcoes.meta)) await this.jogarMao();
    this.vencedores = this.times.find((t) => t.pontos >= this.opcoes.meta).membros.slice();
    this.fase = 'fimPartida';
    await this.emitir('partidaFim', { vencedores: this.vencedores.slice() });
    return this.vencedores;
  }

  colocar(i, pedra, lado) {
    const p = this.jogadores[i];
    const pontas = this.pontas();
    let nova = { id: pedra.id, a: pedra.a, b: pedra.b, esq: pedra.a, dir: pedra.b, jogador: i };
    if (!pontas) this.centro = pedra.id;
    else if (lado === 'E') nova = { ...nova, dir: pontas[0], esq: pedra.a === pontas[0] ? pedra.b : pedra.a };
    else nova = { ...nova, esq: pontas[1], dir: pedra.a === pontas[1] ? pedra.b : pedra.a };
    p.mao = p.mao.filter((x) => x !== pedra);
    if (lado === 'E') this.mesa.unshift(nova);
    else this.mesa.push(nova);
  }

  // Fechado: nenhuma pedra das mãos nem do monte cabe nas pontas.
  fechado() {
    const pontas = this.pontas();
    return !legaisDe([...this.monte, ...this.jogadores.flatMap((p) => p.mao)], pontas).length;
  }

  async jogarMao() {
    const n = this.jogadores.length;
    this.numeroMao++;
    this.zerarMao();
    const pedras = embaralhar(criarPedras(), this.rng);
    for (const p of this.jogadores) {
      p.mao = pedras.splice(0, 7);
      p.faltas = new Set();
    }
    this.monte = pedras;
    this.fase = 'jogo';
    let i = this.saida;
    if (i === null) {
      const s = quemSai(this.jogadores.map((p) => p.mao));
      i = s.jogador;
      this.obrigatoria = s.id;
    }
    await this.emitir('maoInicio', { saida: i, obrigatoria: this.obrigatoria });

    for (;;) {
      const p = this.jogadores[i];
      this.vez = i;
      await this.emitir('vez', { jogador: i });
      if (!this.legais(i).length) {
        const falta = this.pontas();
        falta.forEach((x) => p.faltas.add(x));
        while (this.monte.length && !this.legais(i).length) {
          p.mao = [...p.mao, this.monte.pop()];
          // Se a comprada não serviu, ela ficou na mão: só se sabe o que falta nas pontas de agora.
          if (!this.legais(i).length) p.faltas = new Set(falta);
          await this.emitir('comprou', { jogador: i });
        }
      }
      if (!this.legais(i).length) {
        await this.emitir('passou', { jogador: i });
        i = (i + 1) % n;
        continue;
      }
      const acao = await p.agente.escolherPedra(this.visaoDe(i));
      const ok = acao && this.legais(i).find((l) => l.id === acao.id && (!this.mesa.length || l.lado === acao.lado));
      if (!ok) throw new Error(`${p.nome} jogou uma pedra que não pode.`);
      const pedra = p.mao.find((x) => x.id === ok.id);
      const antes = this.pontas();
      this.colocar(i, pedra, ok.lado);
      this.obrigatoria = null;
      this.vez = null;
      await this.emitir('jogada', { jogador: i, pedra, lado: ok.lado });
      if (!p.mao.length) return this.fimDaMao(p.time, formaDaBatida(pedra, antes), i);
      if (this.fechado()) return this.trancar();
      i = (i + 1) % n;
    }
  }

  // Jogo fechado: ganha quem tem menos pontos na mão (na dupla, somam as duas).
  trancar() {
    const somas = this.times.map((t) => t.membros.reduce((s, m) => s + somaDaMao(this.jogadores[m].mao), 0));
    const min = Math.min(...somas);
    const quais = somas.flatMap((s, t) => (s === min ? [t] : []));
    if (quais.length > 1) return this.fimDaMao(null, 'trancado', null, somas);
    const m = this.times[quais[0]].membros;
    const quem = m.slice().sort((x, y) => somaDaMao(this.jogadores[x].mao) - somaDaMao(this.jogadores[y].mao))[0];
    return this.fimDaMao(quais[0], 'trancado', quem, somas);
  }

  async fimDaMao(time, forma, jogador, somas = null) {
    this.vez = null;
    const valor = time === null ? 0 : FORMAS[forma].valor;
    if (time !== null) this.times[time].pontos = Math.min(this.opcoes.meta, this.times[time].pontos + valor);
    this.saida = jogador; // quem ganhou sai na próxima; no empate, volta a sair a maior dupla
    this.fase = 'fimMao';
    this.resultado = { time, forma, jogador, valor, somas };
    if (forma !== 'trancado') await this.emitir('bateu', { jogador, forma });
    await this.emitir('maoFim', { time, valor, forma, jogador, somas, pontos: this.times.map((t) => t.pontos) });
  }
}

// ---------------------------------------------------------------------------
// Bots. Fácil: joga quase no chute. Médio: larga as pesadas e guarda variedade.
// Difícil: lembra o que cada um não tem e simula a mão até o fim.
// ---------------------------------------------------------------------------
export function criarBotDomino(nivel, opcoes = {}) {
  return new BotDomino(nivel, opcoes);
}

const SORTEIOS = 90;

class BotDomino {
  constructor(nivel, { rng = Math.random, escalaTempo = 1 } = {}) {
    this.nivel = nivel;
    this.rng = rng;
    this.escalaTempo = escalaTempo;
  }

  esperar(min, max) {
    const ms = (min + this.rng() * (max - min)) * this.escalaTempo;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  // Nota de uma jogada só pela própria mão.
  nota(mao, pedra, pontas, lado) {
    const resto = mao.filter((p) => p !== pedra);
    let ends;
    if (!pontas) ends = [pedra.a, pedra.b];
    else {
      const encaixe = lado === 'E' ? pontas[0] : pontas[1];
      const sobra = pedra.a === encaixe ? pedra.b : pedra.a;
      ends = lado === 'E' ? [sobra, pontas[1]] : [pontas[0], sobra];
    }
    const servem = resto.filter((p) => tem(p, ends[0]) || tem(p, ends[1])).length;
    return pontosDaPedra(pedra) * 0.5 + (ehDupla(pedra) ? 4 : 0) + servem * 2;
  }

  async escolherPedra(v) {
    await this.esperar(900, 1800);
    const porId = new Map(v.mao.map((p) => [p.id, p]));
    const ops = v.pontas && v.pontas[0] === v.pontas[1] ? v.legais.filter((l) => l.lado === 'D') : v.legais;
    if (ops.length === 1) return ops[0];
    if (this.nivel === 1) return ops[Math.floor(this.rng() * ops.length)];
    if (this.nivel === 2) {
      const notas = ops.map((l) => this.nota(v.mao, porId.get(l.id), v.pontas, l.lado) + this.rng() * 1.5);
      return ops[notas.indexOf(Math.max(...notas))];
    }
    const soma = ops.map((l) => this.nota(v.mao, porId.get(l.id), v.pontas, l.lado) * 0.004 * SORTEIOS);
    for (let k = 0; k < SORTEIOS; k++) {
      const { maos, monte } = this.sortear(v);
      ops.forEach((l, q) => (soma[q] += this.simular(v, maos, monte, l)));
    }
    return ops[soma.indexOf(Math.max(...soma))];
  }

  // Distribui as pedras escondidas respeitando o que cada um mostrou não ter.
  sortear(v) {
    const vistas = new Set([...v.mesa, ...v.mao].map((p) => p.id));
    const resto = criarPedras().filter((p) => !vistas.has(p.id));
    const outros = v.jogadores.filter((p) => p.indice !== v.eu);
    for (let t = 0; ; t++) {
      const maos = v.jogadores.map((p) => (p.indice === v.eu ? v.mao.slice() : []));
      const monte = [];
      const pode = (p, x) => t >= 12 || !p.faltas.some((f) => tem(x, f));
      // Primeiro as pedras que cabem em menos gente.
      const fila = embaralhar(resto, this.rng)
        .map((x) => ({ x, q: outros.filter((p) => pode(p, x)).length }))
        .sort((a, b) => a.q - b.q);
      let certo = true;
      for (const { x } of fila) {
        const vagas = outros.filter((p) => pode(p, x)).map((p) => [maos[p.indice], p.nCartas - maos[p.indice].length]);
        vagas.push([monte, v.nMonte - monte.length]);
        let r = this.rng() * vagas.reduce((s, [, k]) => s + k, 0);
        const alvo = vagas.find(([, k]) => k > 0 && (r -= k) < 0) || vagas.find(([, k]) => k > 0);
        if (!alvo) {
          certo = false;
          break;
        }
        alvo[0].push(x);
      }
      if (certo) return { maos, monte };
    }
  }

  // Joga a mão até o fim e devolve quanto ela rende para o meu lado.
  simular(v, maosDe, monteDe, primeira) {
    const n = v.jogadores.length;
    const maos = maosDe.map((m) => m.slice());
    const monte = monteDe.slice();
    const time = (j) => v.jogadores[j].time;
    let pontas = v.pontas;
    let i = v.eu;
    let jogada = primeira;
    let passes = 0;
    while (passes < n) {
      let l = jogada;
      jogada = null;
      if (!l) {
        let ops = legaisDe(maos[i], pontas);
        while (!ops.length && monte.length) {
          maos[i].push(monte.pop());
          ops = legaisDe(maos[i], pontas);
        }
        if (!ops.length) {
          passes++;
          i = (i + 1) % n;
          continue;
        }
        let melhor = -1;
        for (const o of ops) {
          const f = this.nota(maos[i], maos[i].find((p) => p.id === o.id), pontas, o.lado) + this.rng() * 3;
          if (f > melhor) [melhor, l] = [f, o];
        }
      }
      passes = 0;
      const pedra = maos[i].find((p) => p.id === l.id);
      maos[i] = maos[i].filter((p) => p !== pedra);
      if (!maos[i].length) {
        const valor = FORMAS[formaDaBatida(pedra, pontas)].valor;
        return time(i) === v.time ? valor : -valor;
      }
      if (!pontas) pontas = [pedra.a, pedra.b];
      else if (l.lado === 'E') pontas = [pedra.a === pontas[0] ? pedra.b : pedra.a, pontas[1]];
      else pontas = [pontas[0], pedra.a === pontas[1] ? pedra.b : pedra.a];
      i = (i + 1) % n;
    }
    const somas = v.times.map((t) => t.membros.reduce((s, m) => s + somaDaMao(maos[m]), 0));
    const min = Math.min(...somas);
    if (somas.filter((s) => s === min).length > 1) return 0;
    return somas[v.time] === min ? 1 : -1;
  }
}

// ---------------------------------------------------------------------------
// Desenho da fila: a primeira pedra fica no meio e cada ponta anda até a borda,
// faz a curva e volta. Uma ponta só desce, a outra só sobe. Unidade: meia pedra.
// ---------------------------------------------------------------------------
class Braco {
  // s: 1 para a ponta direita, -1 para a esquerda (o mesmo caminho, girado).
  constructor(s, borda, L) {
    Object.assign(this, { s, L, p: borda, linha: 0, dir: 1, curva: false });
  }

  proxima(dupla) {
    const { s, L } = this;
    let r;
    if (this.curva || (!dupla && this.p + 2 <= L - 2)) {
      // Deitada, seguindo a linha. Logo depois da curva até a dupla fica assim.
      r = { x: this.dir * (this.p + 1), y: this.linha, w: 2, h: 1 };
      this.p += 2;
      this.curva = false;
    } else if (dupla) {
      r = { x: this.dir * (this.p + 0.5), y: this.linha, w: 1, h: 2 };
      this.p += 1;
    } else {
      r = { x: this.dir * (this.p + 0.5), y: this.linha + 0.5, w: 1, h: 2, desce: true };
      this.p = -(this.p + 1);
      this.dir = -this.dir;
      this.linha += 2;
      this.curva = true;
      // O lado de dentro aponta para trás no caminho.
      return { x: r.x * s, y: r.y * s, w: 1, h: 2, dentroPrimeiro: s > 0 };
    }
    const anda = this.dir * s; // sentido real na tela
    return { x: r.x * s, y: r.y * s, w: r.w, h: r.h, dentroPrimeiro: anda > 0 };
  }
}

// Devolve { pedras: [{ id, x, y, w, h, a, b }], vagas: { E, D } }, com a = valor
// de cima ou da esquerda. As vagas são onde cairia a próxima pedra.
export function dispor(mesa, centro, L, vagaDupla = false) {
  if (!mesa.length) return { pedras: [], vagas: { D: { x: 0, y: 0, w: vagaDupla ? 1 : 2, h: vagaDupla ? 2 : 1 } } };
  const c = Math.max(0, mesa.findIndex((p) => p.id === centro));
  const m = mesa[c];
  const d = m.a === m.b;
  const pedras = [{ id: m.id, x: 0, y: 0, w: d ? 1 : 2, h: d ? 2 : 1, a: m.esq, b: m.dir }];
  const vagas = {};
  for (const [lado, s] of [['D', 1], ['E', -1]]) {
    const braco = new Braco(s, d ? 0.5 : 1, L);
    for (let k = c + s; k >= 0 && k < mesa.length; k += s) {
      const p = mesa[k];
      const [dentro, fora] = s > 0 ? [p.esq, p.dir] : [p.dir, p.esq];
      const { dentroPrimeiro, ...r } = braco.proxima(p.a === p.b);
      pedras.push({ id: p.id, ...r, a: dentroPrimeiro ? dentro : fora, b: dentroPrimeiro ? fora : dentro });
    }
    const { dentroPrimeiro, ...v } = braco.proxima(vagaDupla);
    vagas[lado] = v;
  }
  return { pedras, vagas };
}

export function limites(lista) {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of lista) {
    r.x0 = Math.min(r.x0, p.x - p.w / 2);
    r.x1 = Math.max(r.x1, p.x + p.w / 2);
    r.y0 = Math.min(r.y0, p.y - p.h / 2);
    r.y1 = Math.max(r.y1, p.y + p.h / 2);
  }
  return r;
}

// Meia largura da fila que deixa as pedras maiores num espaço W x H, olhando
// uma mesa quase cheia.
export function melhorLargura(W, H) {
  const cheia = Array.from({ length: 24 }, (_, k) => ({ id: k, a: 0, b: k % 4 ? 1 : 0, esq: 0, dir: 0 }));
  let melhor = { L: 6, u: 0 };
  for (let L = 4.5; L <= 20; L += 0.5) {
    const { pedras, vagas } = dispor(cheia, 12, L);
    const b = limites([...pedras, vagas.E, vagas.D]);
    const u = Math.min(W / (b.x1 - b.x0), H / (b.y1 - b.y0));
    if (u > melhor.u) melhor = { L, u };
  }
  return melhor.L;
}
