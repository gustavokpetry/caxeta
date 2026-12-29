// vinteum.js — 21 (blackjack): regras (motor) e bots. 2 a 6 jogadores contra a banca.
// Cada um começa com 100 fichas; depois de 10 rodadas ganha quem tiver mais.
import { NAIPES, embaralhar } from './engine.js';

export const FICHAS = [10, 20, 50, 100];
export const APOSTA_MINIMA = 10;

export function criarSapato(baralhos = 2) {
  const cartas = [];
  let id = 0;
  for (let k = 0; k < baralhos; k++) for (const naipe of NAIPES) for (let valor = 1; valor <= 13; valor++) cartas.push(Object.freeze({ id: id++, valor, naipe, coringa: false }));
  return cartas;
}

// Total da mão; macia = há um ás valendo 11.
export function totalDe(cartas) {
  let total = 0;
  let ases = 0;
  for (const c of cartas) {
    total += Math.min(10, c.valor);
    if (c.valor === 1) ases++;
  }
  const macia = ases > 0 && total + 10 <= 21;
  return { total: macia ? total + 10 : total, macia };
}
export const ehNatural = (cartas) => cartas.length === 2 && totalDe(cartas).total === 21;

// Quanto volta para o jogador (a aposta já saiu das fichas dele).
export function pagamento(mao, banca, aposta) {
  const eu = totalDe(mao).total;
  const ela = totalDe(banca).total;
  if (eu > 21) return { volta: 0, motivo: 'estourou' };
  if (ehNatural(mao)) return ehNatural(banca) ? { volta: aposta, motivo: 'empate' } : { volta: aposta + Math.ceil(aposta * 1.5), motivo: 'natural' };
  if (ehNatural(banca)) return { volta: 0, motivo: 'perdeu' };
  if (ela > 21 || eu > ela) return { volta: aposta * 2, motivo: 'ganhou' };
  return eu === ela ? { volta: aposta, motivo: 'empate' } : { volta: 0, motivo: 'perdeu' };
}

// Aposta válida: entre o mínimo e o que a pessoa tem (quem tem menos que o mínimo aposta tudo).
export function ajustarAposta(x, fichas) {
  const n = Math.floor(Number(x));
  return Math.min(fichas, Math.max(APOSTA_MINIMA, Number.isFinite(n) ? n : APOSTA_MINIMA));
}

export class PartidaVinteum {
  constructor({ jogadores, rng = Math.random, opcoes = {}, aoEvento = null }) {
    if (jogadores.length < 2 || jogadores.length > 6) throw new Error('O 21 é para 2 a 6 jogadores.');
    this.rng = rng;
    this.opcoes = { rodadas: 10, fichasIniciais: 100, ...opcoes };
    this.aoEvento = aoEvento;
    this.jogadores = jogadores.map((j, indice) => ({ indice, nome: j.nome, agente: j.agente, pontos: this.opcoes.fichasIniciais, mao: [], aposta: 0, dobrou: false, resultado: null, eliminado: false, saiu: null }));
    this.rodada = 0;
    this.primeiro = Math.floor(rng() * jogadores.length);
    this.fase = 'inicio';
    this.banca = [];
    this.aberta = false; // a segunda carta da banca já virou?
    this.sapato = [];
    this.vez = null;
    this.vencedores = null;
  }

  ativos() {
    return this.jogadores.filter((p) => !p.eliminado);
  }

  podeDobrar(p) {
    return p.mao.length === 2 && p.pontos >= p.aposta;
  }

  visaoDe(i) {
    const eu = this.jogadores[i];
    return {
      jogo: 'vinteum',
      eu: i,
      mao: eu.mao.slice(),
      banca: this.aberta ? this.banca.slice() : this.banca.slice(0, 1),
      bancaFechada: !this.aberta && this.banca.length > 1,
      podeDobrar: this.vez === i && this.podeDobrar(eu),
      fase: this.fase,
      rodada: this.rodada,
      vez: this.vez,
      // Enquanto apostam, ninguém vê a aposta dos outros.
      jogadores: this.jogadores.map((p) => ({ indice: p.indice, nome: p.nome, pontos: p.pontos, mao: p.mao.slice(), aposta: this.fase === 'apostas' && p.indice !== i ? 0 : p.aposta, dobrou: p.dobrou, resultado: p.resultado, eliminado: p.eliminado })),
      opcoes: { ...this.opcoes },
    };
  }

  async emitir(tipo, dados = {}) {
    const evento = Object.freeze({ tipo, rodada: this.rodada, ...dados });
    for (const p of this.jogadores) if (p.agente && typeof p.agente.observar === 'function') await p.agente.observar(evento, p.indice);
    if (this.aoEvento) await this.aoEvento(evento, this);
  }

  // Grupos do primeiro ao último: mais fichas na frente; quem zerou depois fica acima.
  colocacao() {
    const nota = (p) => (p.eliminado ? p.saiu - 1000 : p.pontos);
    const notas = [...new Set(this.jogadores.map(nota))].sort((a, b) => b - a);
    return notas.map((n) => this.jogadores.filter((p) => nota(p) === n).map((p) => p.indice));
  }

  async jogar() {
    await this.emitir('partidaInicio');
    while (this.rodada < this.opcoes.rodadas && this.ativos().length > 1) await this.jogarRodada();
    this.vencedores = this.colocacao()[0];
    this.fase = 'fimPartida';
    await this.emitir('partidaFim', { vencedores: this.vencedores.slice() });
    return this.vencedores;
  }

  // Ordem de jogo desta rodada (quem começa roda a cada vez).
  ordem() {
    const n = this.jogadores.length;
    return Array.from({ length: n }, (_, k) => (this.primeiro + k) % n).filter((i) => !this.jogadores[i].eliminado);
  }

  async jogarRodada() {
    this.rodada++;
    this.primeiro = (this.primeiro + 1) % this.jogadores.length;
    this.sapato = embaralhar(criarSapato(), this.rng);
    this.banca = [];
    this.aberta = false;
    this.vez = null;
    for (const p of this.jogadores) Object.assign(p, { mao: [], aposta: 0, dobrou: false, resultado: null });
    this.fase = 'apostas';
    await this.emitir('rodadaInicio');

    const vivos = this.ordem().map((i) => this.jogadores[i]);
    await Promise.all(
      vivos.map(async (p) => {
        const x = ajustarAposta(await p.agente.apostar21(this.visaoDe(p.indice)), p.pontos);
        p.aposta = x;
      })
    );
    for (const p of vivos) p.pontos -= p.aposta;
    this.fase = 'jogo';
    await this.emitir('apostas', { apostas: vivos.map((p) => [p.indice, p.aposta]) });

    for (let k = 0; k < 2; k++) {
      for (const p of vivos) p.mao.push(this.sapato.pop());
      this.banca.push(this.sapato.pop());
    }
    await this.emitir('distribuiu', { ordem: vivos.map((p) => p.indice), naturais: vivos.filter((p) => ehNatural(p.mao)).map((p) => p.indice) });

    // Com 21 de saída da banca, ninguém chega a jogar.
    if (!ehNatural(this.banca)) for (const p of vivos) if (!ehNatural(p.mao)) await this.jogarVez(p);
    this.vez = null;

    this.aberta = true;
    await this.emitir('bancaVirou', { natural: ehNatural(this.banca) });
    // A banca só compra se alguém ainda depende disso. Para no 17.
    const depende = vivos.some((p) => totalDe(p.mao).total <= 21 && !ehNatural(p.mao));
    while (depende && totalDe(this.banca).total < 17) {
      this.banca.push(this.sapato.pop());
      await this.emitir('bancaPediu');
    }

    const eliminados = [];
    for (const p of vivos) {
      const { volta, motivo } = pagamento(p.mao, this.banca, p.aposta);
      p.pontos += volta;
      p.resultado = { motivo, saldo: volta - p.aposta };
      if (p.pontos <= 0) {
        p.eliminado = true;
        p.saiu = this.rodada;
        eliminados.push(p.indice);
      }
    }
    this.fase = 'fimRodada';
    await this.emitir('rodadaFim', { eliminados, resultados: vivos.map((p) => ({ jogador: p.indice, ...p.resultado })) });
  }

  async jogarVez(p) {
    this.vez = p.indice;
    await this.emitir('vez', { jogador: p.indice });
    while (totalDe(p.mao).total < 21) {
      const acao = await p.agente.jogar21(this.visaoDe(p.indice));
      if (acao === 'dobrar' && this.podeDobrar(p)) {
        p.pontos -= p.aposta;
        p.aposta *= 2;
        p.dobrou = true;
        p.mao.push(this.sapato.pop());
        await this.emitir('pediu', { jogador: p.indice, dobrou: true });
        break;
      }
      if (acao !== 'pedir') {
        await this.emitir('parou', { jogador: p.indice });
        break;
      }
      p.mao.push(this.sapato.pop());
      await this.emitir('pediu', { jogador: p.indice, dobrou: false });
    }
  }
}

// ---------------------------------------------------------------------------
// Bots
// ---------------------------------------------------------------------------
export function criarBotVinteum(nivel, opcoes = {}) {
  return new BotVinteum(nivel, opcoes);
}

// Estratégia básica (banca para em todo 17, sem dividir).
export function estrategiaBasica(mao, cartaBanca, podeDobrar) {
  const { total, macia } = totalDe(mao);
  const b = cartaBanca.valor === 1 ? 11 : Math.min(10, cartaBanca.valor);
  if (podeDobrar) {
    if (!macia && ((total === 11 && b < 11) || (total === 10 && b < 10) || (total === 9 && b >= 3 && b <= 6))) return 'dobrar';
    if (macia && ((total >= 17 && total <= 18 && b >= 3 && b <= 6) || (total >= 13 && total <= 16 && b >= 5 && b <= 6))) return 'dobrar';
  }
  if (macia) return total >= 19 || (total === 18 && b <= 8) ? 'parar' : 'pedir';
  if (total >= 17) return 'parar';
  if (total >= 13) return b <= 6 ? 'parar' : 'pedir';
  if (total === 12) return b >= 4 && b <= 6 ? 'parar' : 'pedir';
  return 'pedir';
}

class BotVinteum {
  constructor(nivel, { rng = Math.random, escalaTempo = 1 } = {}) {
    this.nivel = nivel;
    this.rng = rng;
    this.escalaTempo = escalaTempo;
  }

  esperar(min, max) {
    const ms = (min + this.rng() * (max - min)) * this.escalaTempo;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  async apostar21(v) {
    await this.esperar(400, 1200);
    const eu = v.jogadores[v.eu];
    const dezenas = (x) => Math.max(APOSTA_MINIMA, Math.round(x / 10) * 10);
    if (this.nivel === 1) return dezenas(eu.pontos * (0.1 + this.rng() * 0.6));
    if (this.nivel === 2) return dezenas(eu.pontos * (0.1 + this.rng() * 0.15));
    // Difícil: aposta pouco e só arrisca no fim, se estiver atrás.
    const outros = v.jogadores.filter((p) => p.indice !== v.eu && !p.eliminado);
    const lider = Math.max(...outros.map((p) => p.pontos));
    const faltam = v.opcoes.rodadas - v.rodada + 1;
    if (eu.pontos <= lider && faltam <= 3) return dezenas((lider - eu.pontos) / Math.max(1, faltam - 0.5) + 20);
    if (eu.pontos > lider && faltam <= 2) return dezenas(Math.min(lider * 0.4, eu.pontos * 0.3));
    return dezenas(eu.pontos * 0.15);
  }

  async jogar21(v) {
    await this.esperar(700, 1400);
    const { total, macia } = totalDe(v.mao);
    if (this.nivel === 1) return total < 14 + Math.floor(this.rng() * 5) ? 'pedir' : 'parar';
    if (this.nivel === 2) return total < (macia ? 18 : 17) && !(total >= 13 && v.banca[0].valor >= 2 && v.banca[0].valor <= 6) ? 'pedir' : 'parar';
    return estrategiaBasica(v.mao, v.banca[0], v.podeDobrar);
  }
}
