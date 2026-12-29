// truco.js — Truco Paulista: regras (motor) e bots. 2 jogadores ou 4 em duplas.
// 40 cartas (sem 8, 9 e 10), 3 para cada um. A carta seguinte à "vira" é a
// manilha. Melhor de 3 vazas; a mão vale 1 e pode subir para 3, 6, 9 e 12.
import { NAIPES, embaralhar } from './engine.js';

export const ORDEM = [4, 5, 6, 7, 12, 11, 13, 1, 2, 3]; // da mais fraca à mais forte
const NAIPE_MANILHA = { O: 0, E: 1, C: 2, P: 3 };
export const VALORES = [1, 3, 6, 9, 12];
export const NOME_PEDIDO = { 3: 'Truco', 6: 'Seis', 9: 'Nove', 12: 'Doze' };
export const proximoValor = (v) => VALORES[VALORES.indexOf(v) + 1] || null;

export function criarBaralhoTruco() {
  const cartas = [];
  let id = 0;
  for (const naipe of NAIPES) for (const valor of ORDEM) cartas.push(Object.freeze({ id: id++, valor, naipe, coringa: false }));
  return cartas;
}

export const manilhaDe = (vira) => ORDEM[(ORDEM.indexOf(vira.valor) + 1) % ORDEM.length];
export const forcaTruco = (c, manilha) => (c.valor === manilha ? 20 + NAIPE_MANILHA[c.naipe] : ORDEM.indexOf(c.valor));

// Quem levou a vaza: { jogador, time } — time null se empatou entre duplas.
export function resultadoVaza(vaza, manilha, timeDe) {
  const max = Math.max(...vaza.map((j) => forcaTruco(j.carta, manilha)));
  const tops = vaza.filter((j) => forcaTruco(j.carta, manilha) === max);
  const times = new Set(tops.map((j) => timeDe(j.jogador)));
  return { jogador: tops[0].jogador, time: times.size === 1 ? timeDe(tops[0].jogador) : null };
}

// vazas: times que levaram (null = empate). Devolve o time, 'nada' ou null (segue).
export function vencedorDaMao(vazas) {
  const [a, b, c] = vazas;
  if (vazas.length < 2) return null;
  if (a === null) {
    if (b !== null) return b;
    if (vazas.length < 3) return null;
    return c === null ? 'nada' : c;
  }
  if (b === null || b === a) return a;
  if (vazas.length < 3) return null;
  return c === null ? a : c;
}

export class PartidaTruco {
  constructor({ jogadores, rng = Math.random, opcoes = {}, aoEvento = null }) {
    if (jogadores.length !== 2 && jogadores.length !== 4) throw new Error('Truco é para 2 ou 4 jogadores.');
    this.rng = rng;
    this.opcoes = { meta: 12, ...opcoes };
    this.aoEvento = aoEvento;
    this.jogadores = jogadores.map((j, indice) => ({ indice, nome: j.nome, agente: j.agente, mao: [], time: indice % 2, eliminado: false }));
    this.times = [0, 1].map((t) => ({ indice: t, membros: this.jogadores.filter((p) => p.time === t).map((p) => p.indice), pontos: 0 }));
    this.dealer = Math.floor(rng() * jogadores.length);
    this.numeroMao = 0;
    this.fase = 'inicio';
    this.vira = null;
    this.vencedores = null;
    this.zerarMao();
  }

  zerarMao() {
    this.valor = 1;
    this.ultimoPedido = null; // time que pediu por último
    this.pedido = null; // { jogador, time, valor } esperando resposta
    this.travada = false; // alguém com 11: não se pede truco
    this.onze = null; // time decidindo a mão de onze
    this.vaza = [];
    this.vazas = [];
    this.jogadas = [];
    this.vez = null;
  }

  ativos() {
    return this.jogadores;
  }

  podePedir(i) {
    return !this.travada && !this.pedido && this.valor < 12 && this.ultimoPedido !== this.jogadores[i].time;
  }

  visaoDe(i) {
    const eu = this.jogadores[i];
    return {
      jogo: 'truco',
      eu: i,
      time: eu.time,
      mao: eu.mao.slice(),
      // Na mão de onze a dupla vê as cartas uma da outra antes de decidir.
      maoParceiro: this.onze === eu.time ? this.jogadores.filter((p) => p.time === eu.time && p.indice !== i).flatMap((p) => p.mao) : null,
      vira: this.vira,
      manilha: this.vira ? manilhaDe(this.vira) : null,
      valor: this.valor,
      podePedir: this.podePedir(i),
      pedido: this.pedido,
      onze: this.onze,
      vaza: this.vaza.slice(),
      vazas: this.vazas.slice(),
      jogadas: this.jogadas.slice(),
      vez: this.vez,
      fase: this.fase,
      numeroMao: this.numeroMao,
      dealer: this.dealer,
      times: this.times.map((t) => ({ ...t, membros: t.membros.slice() })),
      jogadores: this.jogadores.map((p) => ({ indice: p.indice, nome: p.nome, nCartas: p.mao.length, time: p.time, eliminado: false, pontos: this.times[p.time].pontos })),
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

  async jogarMao() {
    const n = this.jogadores.length;
    this.numeroMao++;
    this.dealer = (this.dealer + 1) % n;
    this.zerarMao();
    const baralho = embaralhar(criarBaralhoTruco(), this.rng);
    for (const p of this.jogadores) p.mao = baralho.splice(0, 3);
    this.vira = baralho.pop();
    this.fase = 'jogo';
    await this.emitir('maoInicio', { dealer: this.dealer, vira: this.vira });

    const naBoca = this.times.filter((t) => t.pontos === this.opcoes.meta - 1);
    this.travada = naBoca.length > 0;
    if (naBoca.length === 1) {
      // Mão de onze: a dupla olha as cartas e escolhe jogar (vale 3) ou correr.
      const t = naBoca[0].indice;
      this.onze = t;
      const quem = this.jogadores[this.primeiroDoTime(t)];
      this.vez = quem.indice;
      await this.emitir('maoOnze', { time: t, jogador: quem.indice });
      const r = await quem.agente.decidirOnze(this.visaoDe(quem.indice));
      this.onze = null;
      this.vez = null;
      if (r !== 'jogar') return this.fimDaMao(1 - t, 1, 'correuOnze');
      this.valor = 3;
      await this.emitir('jogaOnze', { time: t, jogador: quem.indice });
    }

    let lider = (this.dealer + 1) % n;
    for (;;) {
      this.vaza = [];
      for (let k = 0; k < n; k++) {
        const i = (lider + k) % n;
        const p = this.jogadores[i];
        this.vez = i;
        await this.emitir('vez', { jogador: i });
        let acao = await p.agente.escolherTruco(this.visaoDe(i));
        if (acao && acao.tipo === 'truco' && this.podePedir(i)) {
          const fugiu = await this.negociar(i);
          if (fugiu !== null) return this.fimDaMao(1 - fugiu, this.valor, 'correu');
          this.vez = i;
          acao = await p.agente.escolherTruco({ ...this.visaoDe(i), podePedir: false });
        }
        const carta = acao && p.mao.find((c) => c.id === acao.id);
        if (!carta) throw new Error(`${p.nome} jogou uma carta que não tem.`);
        p.mao = p.mao.filter((c) => c !== carta);
        this.vaza.push({ jogador: i, carta });
        this.jogadas.push({ jogador: i, carta });
        await this.emitir('jogada', { jogador: i, carta });
      }
      const r = resultadoVaza(this.vaza, manilhaDe(this.vira), (j) => this.jogadores[j].time);
      this.vazas.push(r.time);
      this.vez = null;
      await this.emitir('vazaFim', { vencedor: r.time === null ? null : r.jogador, time: r.time });
      this.vaza = [];
      lider = r.jogador;
      const fim = vencedorDaMao(this.vazas);
      if (fim === 'nada') return this.fimDaMao(null, 0, 'empate');
      if (fim !== null) return this.fimDaMao(fim, this.valor, 'ganhou');
    }
  }

  primeiroDoTime(t) {
    const n = this.jogadores.length;
    for (let k = 1; k <= n; k++) if (this.jogadores[(this.dealer + k) % n].time === t) return (this.dealer + k) % n;
    return 0;
  }

  // Pedido de truco e as respostas. Devolve o time que correu, ou null.
  async negociar(i) {
    const n = this.jogadores.length;
    let quem = i;
    let responde = (i + 1) % n;
    for (;;) {
      const valor = proximoValor(this.valor);
      const time = this.jogadores[quem].time;
      this.pedido = { jogador: quem, time, valor };
      this.vez = responde;
      await this.emitir('truco', { jogador: quem, valor });
      const p = this.jogadores[responde];
      const r = await p.agente.responderTruco(this.visaoDe(responde));
      if (r === 'aumentar' && proximoValor(valor)) {
        this.valor = valor;
        [quem, responde] = [responde, quem];
        continue;
      }
      this.pedido = null;
      if (r !== 'aceitar' && r !== 'aumentar') {
        await this.emitir('correu', { jogador: responde });
        return p.time;
      }
      this.valor = valor;
      this.ultimoPedido = time;
      await this.emitir('aceitou', { jogador: responde, valor });
      return null;
    }
  }

  async fimDaMao(time, valor, motivo) {
    this.pedido = null;
    this.vez = null;
    if (time !== null) this.times[time].pontos = Math.min(this.opcoes.meta, this.times[time].pontos + valor);
    this.fase = 'fimMao';
    await this.emitir('maoFim', { time, valor, motivo, pontos: this.times.map((t) => t.pontos) });
    this.vaza = [];
  }
}

// ---------------------------------------------------------------------------
// Bots: estimam a chance de ganhar a mão sorteando as cartas que não viram.
// ---------------------------------------------------------------------------
export function criarBotTruco(nivel, opcoes = {}) {
  return new BotTruco(nivel, opcoes);
}

const SORTEIOS = { 1: 6, 2: 24, 3: 120 };
// corte: chance para pedir truco; margem: folga para aceitar; ruido: erro de leitura.
export const PERFIL = {
  1: { corte: 0.9, blefe: 0.03, margem: 0.12, sobe: 0.97, ruido: 0.3, distrai: 0.35 },
  2: { corte: 0.78, blefe: 0.04, margem: 0.1, sobe: 0.88, ruido: 0.1, distrai: 0.08 },
  3: { corte: 0.77, blefe: 0.03, margem: 0.07, sobe: 0.8, ruido: 0, distrai: 0, desconfia: 0.8 },
};

class BotTruco {
  constructor(nivel, { rng = Math.random, escalaTempo = 1 } = {}) {
    this.nivel = nivel;
    this.rng = rng;
    this.escalaTempo = escalaTempo;
  }

  esperar(min, max) {
    const ms = (min + this.rng() * (max - min)) * this.escalaTempo;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  // Joga a mão até o fim com uma política simples e devolve o time que ganha.
  simular(v, maos, primeira) {
    const n = v.jogadores.length;
    const f = (c) => forcaTruco(c, v.manilha);
    const time = (j) => j % 2;
    const vazas = v.vazas.slice();
    let vaza = v.vaza.slice();
    let vez = v.eu;
    let jogar = primeira;
    for (;;) {
      while (vaza.length < n) {
        const mao = maos[vez];
        let c = jogar;
        jogar = null;
        if (!c) {
          const ord = mao.slice().sort((a, b) => f(a) - f(b));
          if (!vaza.length) c = ord[ord.length - 1];
          else {
            const max = Math.max(...vaza.map((x) => f(x.carta)));
            const dono = vaza.find((x) => f(x.carta) === max).jogador;
            c = time(dono) === time(vez) ? ord[0] : ord.find((x) => f(x) > max) || ord[0];
          }
        }
        maos[vez] = mao.filter((x) => x !== c);
        vaza.push({ jogador: vez, carta: c });
        vez = (vez + 1) % n;
      }
      const r = resultadoVaza(vaza, v.manilha, time);
      vazas.push(r.time);
      const fim = vencedorDaMao(vazas);
      if (fim !== null) return fim;
      vaza = [];
      vez = r.jogador;
    }
  }

  ler(p) {
    return p + (this.rng() - 0.5) * 2 * PERFIL[this.nivel].ruido;
  }

  chance(v, carta = null) {
    const vistas = new Set([v.vira.id, ...v.mao.map((c) => c.id), ...v.jogadas.map((j) => j.carta.id), ...(v.maoParceiro || []).map((c) => c.id)]);
    const resto = criarBaralhoTruco().filter((c) => !vistas.has(c.id));
    const N = SORTEIOS[this.nivel];
    let s = 0;
    for (let k = 0; k < N; k++) {
      const b = embaralhar(resto, this.rng);
      const maos = v.jogadores.map((p) => {
        if (p.indice === v.eu) return v.mao.slice();
        if (v.maoParceiro && p.time === v.time) return v.maoParceiro.slice();
        return b.splice(0, p.nCartas);
      });
      const fim = this.simular(v, maos, carta);
      s += fim === 'nada' ? 0.5 : fim === v.time ? 1 : 0;
    }
    return s / N;
  }

  async escolherTruco(v) {
    await this.esperar(900, 1700);
    let melhor = null;
    for (const c of v.mao) {
      const p = this.chance(v, c);
      // Entre chances parecidas, guarda a carta mais forte.
      const nota = p - forcaTruco(c, v.manilha) * 0.002;
      if (!melhor || nota > melhor.nota) melhor = { c, p, nota };
    }
    if (v.podePedir) {
      const { corte, blefe } = PERFIL[this.nivel];
      const p = this.ler(melhor.p);
      if ((p > corte + (v.valor > 1 ? 0.06 : 0) && this.rng() < 0.8) || (p < 0.3 && this.rng() < blefe)) return { tipo: 'truco' };
    }
    if (this.rng() < PERFIL[this.nivel].distrai) return { tipo: 'carta', id: v.mao[Math.floor(this.rng() * v.mao.length)].id };
    return { tipo: 'carta', id: melhor.c.id };
  }

  async responderTruco(v) {
    await this.esperar(1100, 2200);
    const p = this.ler(this.chanceResposta(v));
    const { valor } = v.pedido;
    // Correr custa o valor atual; aceitar arrisca o novo. Quem pede costuma ter carta.
    const minimo = (valor - v.valor) / (2 * valor) + PERFIL[this.nivel].margem;
    if (proximoValor(valor) && p > PERFIL[this.nivel].sobe && this.rng() < 0.7) return 'aumentar';
    return p >= minimo ? 'aceitar' : 'correr';
  }

  // Quem pediu é o próximo a jogar: a simulação parte dele.
  chanceResposta(v) {
    const vez = this.quemJoga(v);
    return this.chanceDe({ ...v, eu: vez }, v);
  }

  // Depois de um aumento, quem joga continua sendo quem pediu primeiro.
  quemJoga(v) {
    const n = v.jogadores.length;
    if (v.vaza.length) return (v.vaza[v.vaza.length - 1].jogador + 1) % n;
    const total = Math.max(...v.jogadores.map((p) => p.nCartas));
    return total === v.mao.length && v.pedido.jogador !== v.eu ? v.pedido.jogador : v.eu;
  }

  // Sorteia as mãos escondidas e simula a partir de quem está para jogar.
  chanceDe(vis, v) {
    const vistas = new Set([v.vira.id, ...v.mao.map((c) => c.id), ...v.jogadas.map((j) => j.carta.id)]);
    const resto = criarBaralhoTruco().filter((c) => !vistas.has(c.id));
    const N = SORTEIOS[this.nivel];
    let s = 0;
    for (let k = 0; k < N; k++) {
      const b = embaralhar(resto, this.rng);
      const maos = v.jogadores.map((p) => (p.indice === v.eu ? v.mao.slice() : b.splice(0, p.nCartas)));
      // O difícil supõe que quem pediu truco costuma ter mão boa: sorteia de novo
      // e fica com a melhor das duas.
      const q = v.pedido && v.pedido.jogador;
      if (this.nivel === 3 && v.pedido && this.rng() < PERFIL[3].desconfia) {
        const outra = b.splice(0, maos[q].length);
        const forca = (m) => m.reduce((t, c) => t + forcaTruco(c, v.manilha), 0);
        if (forca(outra) > forca(maos[q])) maos[q] = outra;
      }
      const fim = this.simular(vis, maos, null);
      s += fim === 'nada' ? 0.5 : fim === v.time ? 1 : 0;
    }
    return s / N;
  }

  async decidirOnze(v) {
    await this.esperar(1200, 2200);
    // Correr entrega 1 ponto; jogar e perder entrega 3.
    return this.ler(this.chance(v)) > 0.36 ? 'jogar' : 'correr';
  }
}
