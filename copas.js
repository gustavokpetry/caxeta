// copas.js — Copas: regras (motor) e bots. 4 jogadores, 52 cartas.
// Pontos: cada copa vale 1 e a dama de espadas vale 13. Quem chegar a 100
// encerra a partida; vence quem tiver menos pontos.
import { NAIPES, embaralhar } from './engine.js';

export const forca = (c) => (c.valor === 1 ? 14 : c.valor);
export const ehCopas = (c) => c.naipe === 'C';
export const ehDama = (c) => c.naipe === 'E' && c.valor === 12;
export const ehDoisPaus = (c) => c.naipe === 'P' && c.valor === 2;
export const pontosCarta = (c) => (ehCopas(c) ? 1 : ehDama(c) ? 13 : 0);
export const DIRECOES = ['esquerda', 'direita', 'frente', 'nenhuma'];

export function criarBaralhoCopas() {
  const cartas = [];
  let id = 0;
  for (const naipe of NAIPES) {
    for (let valor = 1; valor <= 13; valor++) cartas.push(Object.freeze({ id: id++, valor, naipe, coringa: false }));
  }
  return cartas;
}

export function alvoDoPasse(i, direcao, n = 4) {
  if (direcao === 'esquerda') return (i + 1) % n;
  if (direcao === 'direita') return (i + n - 1) % n;
  if (direcao === 'frente') return (i + 2) % n;
  return null;
}

// Cartas que podem ser jogadas agora.
export function cartasValidas(mao, { vaza, copasQuebradas, primeiraVaza }) {
  if (vaza.length === 0) {
    if (primeiraVaza) {
      const dois = mao.filter(ehDoisPaus);
      if (dois.length) return dois;
    }
    if (!copasQuebradas) {
      const semCopas = mao.filter((c) => !ehCopas(c));
      if (semCopas.length) return semCopas;
    }
    return mao.slice();
  }
  const naipe = vaza[0].carta.naipe;
  const mesmo = mao.filter((c) => c.naipe === naipe);
  if (mesmo.length) return mesmo;
  if (primeiraVaza) {
    const semPontos = mao.filter((c) => pontosCarta(c) === 0);
    if (semPontos.length) return semPontos;
  }
  return mao.slice();
}

export function vencedorDaVaza(vaza) {
  const naipe = vaza[0].carta.naipe;
  let melhor = vaza[0];
  for (const j of vaza) if (j.carta.naipe === naipe && forca(j.carta) > forca(melhor.carta)) melhor = j;
  return melhor.jogador;
}

const OPCOES_PADRAO = { limite: 100, janelaMs: 0 };

export class PartidaCopas {
  constructor({ jogadores, rng = Math.random, opcoes = {}, aoEvento = null }) {
    if (jogadores.length !== 4) throw new Error('Copas precisa de 4 jogadores.');
    this.rng = rng;
    this.opcoes = { ...OPCOES_PADRAO, ...opcoes };
    this.aoEvento = aoEvento;
    this.jogadores = jogadores.map((j, indice) => ({
      indice,
      nome: j.nome,
      agente: j.agente,
      pontos: 0,
      pontosMao: 0,
      mao: [],
      eliminado: false,
    }));
    this.numeroMao = 0;
    this.fase = 'inicio';
    this.vaza = [];
    this.vez = null;
    this.copasQuebradas = false;
    this.primeiraVaza = true;
    this.jogadas = [];
    this.passes = [];
    this.direcao = 'nenhuma';
    this.vencedores = null;
    this.historico = [];
  }

  ativos() {
    return this.jogadores;
  }

  visaoDe(i) {
    const eu = this.jogadores[i];
    return {
      jogo: 'copas',
      eu: i,
      mao: eu.mao.slice(),
      fase: this.fase,
      numeroMao: this.numeroMao,
      direcao: this.direcao,
      vaza: this.vaza.slice(),
      vez: this.vez,
      copasQuebradas: this.copasQuebradas,
      primeiraVaza: this.primeiraVaza,
      jogadas: this.jogadas.slice(),
      passe: this.passes[i] || null,
      jogadores: this.jogadores.map((p) => ({
        indice: p.indice,
        nome: p.nome,
        pontos: p.pontos,
        pontosMao: p.pontosMao,
        nCartas: p.mao.length,
        eliminado: false,
      })),
      opcoes: { ...this.opcoes },
    };
  }

  async emitir(tipo, dados = {}) {
    const evento = Object.freeze({ tipo, mao: this.numeroMao, ...dados });
    this.historico.push(evento);
    for (const p of this.jogadores) {
      if (p.agente && typeof p.agente.observar === 'function') await p.agente.observar(evento, p.indice);
    }
    if (this.aoEvento) await this.aoEvento(evento, this);
  }

  async jogar() {
    await this.emitir('partidaInicio', {});
    for (;;) {
      await this.jogarMao();
      if (Math.max(...this.jogadores.map((p) => p.pontos)) >= this.opcoes.limite) break;
    }
    const menor = Math.min(...this.jogadores.map((p) => p.pontos));
    this.vencedores = this.jogadores.filter((p) => p.pontos === menor).map((p) => p.indice);
    this.fase = 'fimPartida';
    await this.emitir('partidaFim', { vencedores: this.vencedores.slice() });
    return this.vencedores;
  }

  async jogarMao() {
    this.numeroMao++;
    this.historico = [];
    this.direcao = DIRECOES[(this.numeroMao - 1) % 4];
    const baralho = embaralhar(criarBaralhoCopas(), this.rng);
    this.jogadores.forEach((p, i) => {
      p.mao = baralho.slice(i * 13, i * 13 + 13);
      p.pontosMao = 0;
    });
    this.vaza = [];
    this.jogadas = [];
    this.passes = [];
    this.copasQuebradas = false;
    this.primeiraVaza = true;
    this.vez = null;

    // Passe: todos escolhem ao mesmo tempo.
    this.fase = 'passe';
    await this.emitir('maoInicio', { direcao: this.direcao, dealer: (this.numeroMao + 3) % 4, participantes: [0, 1, 2, 3] });
    if (this.direcao !== 'nenhuma') {
      const escolhas = await Promise.all(
        this.jogadores.map((p) => p.agente.escolherPasse(this.visaoDe(p.indice)))
      );
      const enviadas = escolhas.map((ids, i) => {
        const mao = this.jogadores[i].mao;
        const cartas = [...new Set(ids)].map((id) => mao.find((c) => c.id === id)).filter(Boolean);
        if (cartas.length !== 3) throw new Error(`${this.jogadores[i].nome} precisa passar 3 cartas.`);
        return cartas;
      });
      enviadas.forEach((cartas, i) => {
        const p = this.jogadores[i];
        p.mao = p.mao.filter((c) => !cartas.includes(c));
      });
      enviadas.forEach((cartas, i) => {
        const alvo = alvoDoPasse(i, this.direcao);
        this.jogadores[alvo].mao.push(...cartas);
        this.passes[i] = { ...(this.passes[i] || {}), enviou: cartas, para: alvo };
        this.passes[alvo] = { ...(this.passes[alvo] || {}), recebeu: cartas, de: i };
      });
      await this.emitir('passeFeito', { direcao: this.direcao });
    }

    // Vazas
    this.fase = 'jogo';
    let lider = this.jogadores.findIndex((p) => p.mao.some(ehDoisPaus));
    for (let v = 0; v < 13; v++) {
      this.vaza = [];
      let i = lider;
      for (let k = 0; k < 4; k++) {
        this.vez = i;
        await this.emitir('vez', { jogador: i });
        const p = this.jogadores[i];
        const validas = cartasValidas(p.mao, this);
        const id = await p.agente.escolherCarta({ ...this.visaoDe(i), validas });
        const carta = validas.find((c) => c.id === id);
        if (!carta) throw new Error(`${p.nome} jogou uma carta inválida.`);
        p.mao = p.mao.filter((c) => c !== carta);
        this.vaza.push({ jogador: i, carta });
        if (ehCopas(carta)) this.copasQuebradas = true;
        await this.emitir('jogada', { jogador: i, carta });
        i = (i + 1) % 4;
      }
      const vencedor = vencedorDaVaza(this.vaza);
      const pontos = this.vaza.reduce((s, j) => s + pontosCarta(j.carta), 0);
      this.jogadores[vencedor].pontosMao += pontos;
      this.jogadas.push(...this.vaza);
      this.vez = null;
      await this.emitir('vazaFim', { vencedor, cartas: this.vaza.slice(), pontos });
      this.vaza = [];
      this.primeiraVaza = false;
      lider = vencedor;
    }

    // "Chutar a lua": quem pega tudo zera e os outros levam 26.
    const lua = this.jogadores.findIndex((p) => p.pontosMao === 26);
    const ganhos = {};
    for (const p of this.jogadores) {
      ganhos[p.indice] = lua >= 0 ? (p.indice === lua ? 0 : 26) : p.pontosMao;
      p.pontos += ganhos[p.indice];
    }
    this.fase = 'fimMao';
    await this.emitir('maoFim', {
      lua: lua >= 0 ? lua : null,
      pontosMao: Object.fromEntries(this.jogadores.map((p) => [p.indice, p.pontosMao])),
      ganhos,
      pontos: Object.fromEntries(this.jogadores.map((p) => [p.indice, p.pontos])),
    });
  }
}

// ---------------------------------------------------------------------------
// Bots de Copas
// ---------------------------------------------------------------------------
export function criarBotCopas(nivel, opcoes = {}) {
  return new BotCopas(nivel, opcoes);
}

const maior = (cartas) => cartas.reduce((a, c) => (forca(c) > forca(a) ? c : a));
const menor = (cartas) => cartas.reduce((a, c) => (forca(c) < forca(a) ? c : a));

class BotCopas {
  constructor(nivel, { rng = Math.random, escalaTempo = 1 } = {}) {
    this.nivel = nivel;
    this.rng = rng;
    this.escalaTempo = escalaTempo;
  }

  esperar(min, max) {
    const ms = (min + this.rng() * (max - min)) * this.escalaTempo;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  // --- Passe ------------------------------------------------------------------
  async escolherPasse(v) {
    await this.esperar(900, 1800);
    const mao = v.mao;
    if (this.nivel === 1) {
      return mao
        .slice()
        .sort((a, b) => forca(b) - forca(a) + (this.rng() - 0.5) * 6)
        .slice(0, 3)
        .map((c) => c.id);
    }
    const espadas = mao.filter((c) => c.naipe === 'E');
    const baixasEspadas = espadas.filter((c) => forca(c) < 12).length;
    const temDama = mao.some(ehDama);
    const porNaipe = (n) => mao.filter((c) => c.naipe === n).length;
    const perigo = (c) => {
      if (ehDama(c)) return baixasEspadas >= 4 ? 10 : 100;
      if (c.naipe === 'E' && forca(c) > 12) return baixasEspadas >= 4 ? 12 : temDama ? 95 : 85;
      if (ehCopas(c)) return 30 + forca(c) * 3;
      if (ehDoisPaus(c)) return -50;
      // Esvaziar um naipe curto ajuda a descartar pontos depois.
      const curto = porNaipe(c.naipe) <= 2 && c.naipe !== 'E' ? 18 : 0;
      return forca(c) * 2 + curto;
    };
    return mao
      .slice()
      .sort((a, b) => perigo(b) - perigo(a))
      .slice(0, 3)
      .map((c) => c.id);
  }

  // --- Jogar ------------------------------------------------------------------
  async escolherCarta(v) {
    await this.esperar(800, 1500);
    const validas = v.validas;
    if (validas.length === 1) return validas[0].id;
    if (this.nivel === 1) {
      if (this.rng() < 0.45) return validas[Math.floor(this.rng() * validas.length)].id;
      return menor(validas).id;
    }
    return (v.vaza.length === 0 ? this.abrir(v) : this.seguir(v)).id;
  }

  damaJaSaiu(v) {
    return v.jogadas.some((j) => ehDama(j.carta)) || v.vaza.some((j) => ehDama(j.carta));
  }

  abrir(v) {
    const validas = v.validas;
    const mao = v.mao;
    const temDama = mao.some(ehDama);
    const damaFora = this.damaJaSaiu(v);
    let opcoes = validas.filter((c) => !ehDama(c));
    // Sem a dama e com ela ainda em jogo: não abre A/K de espadas.
    if (!damaFora) {
      const seguras = opcoes.filter((c) => !(c.naipe === 'E' && forca(c) > 12));
      if (seguras.length) opcoes = seguras;
    }
    if (!opcoes.length) opcoes = validas;
    // Difícil: "caça" a dama abrindo espadas baixas.
    if (this.nivel === 3 && !temDama && !damaFora) {
      const baixas = opcoes.filter((c) => c.naipe === 'E' && forca(c) < 12);
      if (baixas.length) return menor(baixas);
    }
    // Difícil: evita abrir naipes em que algum adversário já não tem cartas
    // (ele descartaria pontos em cima).
    if (this.nivel === 3) {
      const vazios = this.naipesVazios(v);
      const seguras = opcoes.filter((c) => !vazios.has(c.naipe));
      if (seguras.length) opcoes = seguras;
    }
    return menor(opcoes);
  }

  naipesVazios(v) {
    const vazios = new Set();
    for (let k = 0; k + 4 <= v.jogadas.length; k += 4) {
      const vaza = v.jogadas.slice(k, k + 4);
      const naipe = vaza[0].carta.naipe;
      for (const j of vaza) if (j.jogador !== v.eu && j.carta.naipe !== naipe) vazios.add(naipe);
    }
    return vazios;
  }

  seguir(v) {
    const validas = v.validas;
    const naipe = v.vaza[0].carta.naipe;
    const doNaipe = v.vaza.filter((j) => j.carta.naipe === naipe).map((j) => j.carta);
    const maiorMesa = Math.max(...doNaipe.map(forca));
    const pontosMesa = v.vaza.reduce((s, j) => s + pontosCarta(j.carta), 0);
    const ultimo = v.vaza.length === 3;
    const segue = validas[0].naipe === naipe;

    if (segue) {
      const semDama = validas.filter((c) => !ehDama(c));
      if (ultimo && pontosMesa === 0) return maior(semDama.length ? semDama : validas);
      const abaixo = validas.filter((c) => forca(c) < maiorMesa);
      if (abaixo.length) {
        const dama = abaixo.find(ehDama);
        if (dama) return dama; // A ou K de espadas na mesa: entrega a dama
        return maior(abaixo);
      }
      if (ultimo) return maior(semDama.length ? semDama : validas);
      return menor(semDama.length ? semDama : validas);
    }

    // Sem o naipe: hora de se livrar de pontos e cartas perigosas.
    const dama = validas.find(ehDama);
    if (dama) return dama;
    if (!this.damaJaSaiu(v)) {
      const altasEspadas = validas.filter((c) => c.naipe === 'E' && forca(c) > 12);
      if (altasEspadas.length) return maior(altasEspadas);
    }
    const copas = validas.filter(ehCopas);
    if (copas.length) return maior(copas);
    return maior(validas);
  }
}
