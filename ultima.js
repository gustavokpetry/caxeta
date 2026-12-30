// ultima.js — Última!: descarte por cor e número, para 2 a 6 (ou 4 em duplas).
// Regras (motor) e bots. O modo muda o baralho; as regras da casa mudam o jogo.
//
// Uma carta tem uma face (ou duas, no modo Dois lados):
//   { cor: 0..3 ou null (curinga), tipo, num? , qt? }
// tipos: n (número), pula, volta, mais (qt), todos, limpa, vira, tiro (canhão),
//        coringa, ateCor (compra até sair a cor), troca, voltaMais (qt)
import { embaralhar } from './engine.js';

export const MODOS = {
  classico: { nome: 'Clássico', texto: 'Cor ou número, com pula, volta, +2 e curinga +4.' },
  semdo: { nome: 'Sem dó', texto: 'Tem +6 e +10, o castigo acumula e quem chega a 25 cartas está fora.' },
  lados: { nome: 'Dois lados', texto: 'Cada carta tem duas faces. A carta Vira muda o jogo inteiro para o lado pesado.' },
  canhao: { nome: 'Canhão', texto: 'Em vez de comprar, você aciona o canhão: pode não vir nada, ou vir um monte.' },
  curingas: { nome: 'Só curingas', texto: 'Toda carta serve sempre. Curto e caótico.' },
};
export const LIMITE_SEMDO = 25;
const PADRAO = { modo: 'classico', acumula: true, sete: false, corte: false, ateServir: false, duplas: false, vitorias: 1, cartas: 7, janelaMs: 2600 };

// Regras da casa que cada modo aceita; as outras são fixas nele.
export const REGRAS_LIVRES = {
  classico: ['acumula', 'sete', 'corte', 'ateServir'],
  semdo: ['corte'],
  lados: ['acumula', 'corte', 'ateServir'],
  canhao: ['sete', 'corte'],
  curingas: ['acumula'],
};
export function opcoesValidas(o = {}) {
  const r = { ...PADRAO, ...o };
  if (!MODOS[r.modo]) r.modo = 'classico';
  const livres = REGRAS_LIVRES[r.modo];
  for (const k of ['acumula', 'sete', 'corte', 'ateServir']) r[k] = livres.includes(k) ? !!r[k] : r.modo === 'semdo' && k !== 'corte';
  r.vitorias = [1, 2, 3].includes(r.vitorias) ? r.vitorias : 1;
  r.duplas = !!r.duplas;
  return r;
}

const rep = (n, f) => Array.from({ length: n }, (_, k) => f(k));
const nas4 = (f) => [0, 1, 2, 3].flatMap(f);

function facesDe(modo) {
  const num = (cor, a, b, vezes) => rep(vezes, () => rep(b - a + 1, (k) => ({ cor, tipo: 'n', num: a + k }))).flat();
  if (modo === 'curingas') {
    const c = (n, face) => rep(n, () => ({ cor: null, ...face }));
    return [...c(48, { tipo: 'coringa' }), ...c(12, { tipo: 'pula' }), ...c(10, { tipo: 'volta' }), ...c(16, { tipo: 'mais', qt: 2 }), ...c(8, { tipo: 'mais', qt: 4 }), ...c(8, { tipo: 'troca' }), ...c(6, { tipo: 'todos' })];
  }
  if (modo === 'semdo') {
    return [
      ...nas4((cor) => [
        ...num(cor, 0, 9, 2),
        ...rep(2, () => [{ cor, tipo: 'pula' }, { cor, tipo: 'volta' }, { cor, tipo: 'mais', qt: 2 }, { cor, tipo: 'mais', qt: 4 }, { cor, tipo: 'todos' }, { cor, tipo: 'limpa' }]).flat(),
      ]),
      ...rep(5, () => ({ cor: null, tipo: 'voltaMais', qt: 4 })),
      ...rep(4, () => ({ cor: null, tipo: 'mais', qt: 6 })),
      ...rep(3, () => ({ cor: null, tipo: 'mais', qt: 10 })),
      ...rep(5, () => ({ cor: null, tipo: 'ateCor' })),
    ];
  }
  if (modo === 'canhao') {
    return [
      ...nas4((cor) => [...num(cor, 0, 0, 1), ...num(cor, 1, 9, 2), ...rep(2, () => [{ cor, tipo: 'pula' }, { cor, tipo: 'volta' }, { cor, tipo: 'tiro', qt: 2 }]).flat()]),
      ...rep(4, () => ({ cor: null, tipo: 'coringa' })),
      ...rep(4, () => ({ cor: null, tipo: 'tiro', qt: 3 })),
    ];
  }
  return [
    ...nas4((cor) => [...num(cor, 0, 0, 1), ...num(cor, 1, 9, 2), ...rep(2, () => [{ cor, tipo: 'pula' }, { cor, tipo: 'volta' }, { cor, tipo: 'mais', qt: 2 }]).flat()]),
    ...rep(4, () => ({ cor: null, tipo: 'coringa' })),
    ...rep(4, () => ({ cor: null, tipo: 'mais', qt: 4 })),
  ];
}

export function criarBaralhoUltima(modo, rng = Math.random) {
  let faces;
  if (modo === 'lados') {
    const lado = (extra, ...coringas) =>
      [...nas4((cor) => [...rep(2, () => rep(9, (k) => ({ cor, tipo: 'n', num: k + 1 }))).flat(), ...rep(2, () => extra.map((x) => ({ cor, ...x }))).flat()]), ...coringas.flatMap((c) => rep(4, () => ({ cor: null, ...c })))];
    const claro = lado([{ tipo: 'mais', qt: 1 }, { tipo: 'pula' }, { tipo: 'volta' }, { tipo: 'vira' }], { tipo: 'coringa' }, { tipo: 'mais', qt: 2 });
    const escuro = embaralhar(lado([{ tipo: 'mais', qt: 5 }, { tipo: 'todos' }, { tipo: 'volta' }, { tipo: 'vira' }], { tipo: 'coringa' }, { tipo: 'ateCor' }), rng);
    faces = claro.map((f, k) => [f, escuro[k]]);
  } else faces = facesDe(modo).map((f) => [f]);
  return faces.map((f, id) => ({ id, faces: f }));
}

// Curinga pede cor, menos no modo em que tudo é curinga.
export const pedeCor = (f, modo) => f.cor === null && modo !== 'curingas';
export const pedeAlvo = (f, o) => f.tipo === 'troca' || (o.sete && f.tipo === 'n' && f.num === 7);
export const pontosDaFace = (f) => (f.tipo === 'n' ? f.num : f.cor === null ? 50 : 20);
const castigo = (f) => (f.tipo === 'mais' || f.tipo === 'voltaMais' ? f.qt : 0);
const igual = (a, b) => a.tipo === b.tipo && (a.tipo !== 'n' || a.num === b.num) && (a.qt || 0) === (b.qt || 0);

// A face f pode cair sobre o topo?
export function serve(f, topo, cor, pendente, o) {
  if (pendente) return o.acumula && castigo(f) >= castigo(topo);
  return f.cor === null || cor === null || f.cor === cor || (topo.cor !== null && igual(f, topo));
}

export class PartidaUltima {
  constructor({ jogadores, rng = Math.random, opcoes = {}, aoEvento = null }) {
    if (jogadores.length < 2 || jogadores.length > 6) throw new Error('Última! é para 2 a 6 jogadores.');
    this.rng = rng;
    this.opcoes = opcoesValidas(opcoes);
    if (jogadores.length !== 4) this.opcoes.duplas = false;
    this.aoEvento = aoEvento;
    const n = jogadores.length;
    this.jogadores = jogadores.map((j, indice) => ({ indice, nome: j.nome, agente: j.agente, mao: [], pontos: 0, time: this.opcoes.duplas ? indice % 2 : indice, eliminado: false, semCor: new Set(), saiu: null }));
    this.times = Array.from({ length: this.opcoes.duplas ? 2 : n }, (_, t) => ({ indice: t, membros: this.jogadores.filter((p) => p.time === t).map((p) => p.indice), pontos: 0 }));
    this.primeiro = Math.floor(rng() * n);
    this.numeroMao = 0;
    this.fase = 'inicio';
    this.vencedores = null;
    this.zerar();
  }

  zerar() {
    this.lado = 0;
    this.monte = [];
    this.descarte = [];
    this.cor = null;
    this.dir = 1;
    this.pendente = 0;
    this.vez = null;
    this.comprada = null; // id da carta que acabou de comprar e pode jogar
    this.exposto = null; // ficou com uma carta e não gritou
  }

  ativos() {
    return this.jogadores.filter((p) => !p.eliminado);
  }

  face(c) {
    return c.faces[this.lado] || c.faces[0];
  }
  topo() {
    return this.descarte.length ? this.face(this.descarte[this.descarte.length - 1]) : null;
  }
  carta(c) {
    return { id: c.id, ...this.face(c) };
  }

  legais(i) {
    const topo = this.topo();
    return this.jogadores[i].mao.filter((c) => (this.comprada === null || c.id === this.comprada) && serve(this.face(c), topo, this.cor, this.pendente, this.opcoes)).map((c) => c.id);
  }

  visaoDe(i) {
    const eu = this.jogadores[i];
    const minha = this.vez === i;
    const topo = this.descarte[this.descarte.length - 1];
    const legais = minha ? this.legais(i) : [];
    return {
      jogo: 'ultima',
      eu: i,
      time: eu.time,
      mao: eu.mao.map((c) => this.carta(c)),
      topo: topo ? this.carta(topo) : null,
      cor: this.cor,
      dir: this.dir,
      lado: this.lado,
      pendente: this.pendente,
      nMonte: this.monte.length,
      legais,
      podeComprar: minha && this.comprada === null,
      podePassar: minha && this.comprada !== null && !this.opcoes.ateServir,
      vez: this.vez,
      fase: this.fase,
      exposto: this.exposto,
      numeroMao: this.numeroMao,
      times: this.times.map((t) => ({ ...t, membros: t.membros.slice() })),
      jogadores: this.jogadores.map((p) => ({
        indice: p.indice,
        nome: p.nome,
        nCartas: p.mao.length,
        time: p.time,
        eliminado: p.eliminado,
        pontos: this.times[p.time].pontos,
        semCor: [...p.semCor], // cores que ele parece não ter (comprou em vez de jogar)
        // Dois lados: as costas das cartas dos outros ficam à vista.
        costas: this.opcoes.modo === 'lados' && p.indice !== i ? p.mao.map((c) => c.faces[1 - this.lado]) : null,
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
    while (this.times.every((t) => t.pontos < this.opcoes.vitorias)) await this.jogarMao();
    this.vencedores = this.times.find((t) => t.pontos >= this.opcoes.vitorias).membros.slice();
    this.fase = 'fimPartida';
    await this.emitir('partidaFim', { vencedores: this.vencedores.slice() });
    return this.vencedores;
  }

  // Grupos do primeiro ao último: vitórias, depois menos pontos na mão; eliminados no fim.
  colocacao() {
    const pts = (p) => p.mao.reduce((s, c) => s + pontosDaFace(this.face(c)), 0);
    const nota = (p) => p.pontos * 1e6 - (p.eliminado ? 1e5 - p.saiu : pts(p));
    const ps = this.jogadores.map((p) => ({ ...p, pontos: this.times[p.time].pontos }));
    const notas = [...new Set(ps.map(nota))].sort((a, b) => b - a);
    return notas.map((x) => ps.filter((p) => nota(p) === x).map((p) => p.indice));
  }

  proximo(i, passos = 1) {
    const n = this.jogadores.length;
    let k = i;
    for (let s = 0; s < passos; s++) do k = (k + this.dir + n) % n;
    while (this.jogadores[k].eliminado);
    return k;
  }

  tirar() {
    if (!this.monte.length && this.descarte.length > 1) {
      const topo = this.descarte.pop();
      this.monte = embaralhar(this.descarte, this.rng);
      this.descarte = [topo];
    }
    return this.monte.pop() || null;
  }

  // Dá n cartas a alguém. Devolve quantas couberam.
  dar(p, n) {
    let k = 0;
    for (; k < n; k++) {
      const c = this.tirar();
      if (!c) break;
      p.mao.push(c);
    }
    if (k) p.semCor.clear();
    return k;
  }

  // Aciona o canhão: quase metade das vezes não sai nada.
  canhao() {
    const r = this.rng();
    return r < 0.45 ? 0 : 1 + Math.floor(this.rng() ** 1.7 * 7);
  }

  async comprar(p, n, motivo) {
    const semdo = this.opcoes.modo === 'semdo';
    const k = this.dar(p, semdo ? Math.min(n, LIMITE_SEMDO - p.mao.length) : n);
    await this.emitir('comprou', { jogador: p.indice, n: k, motivo });
    if (semdo && p.mao.length >= LIMITE_SEMDO) {
      p.eliminado = true;
      p.saiu = this.numeroMao * 1000 - this.ativos().length;
      this.monte = embaralhar([...this.monte, ...p.mao], this.rng);
      p.mao = [];
      await this.emitir('eliminado', { jogador: p.indice });
    }
    return k;
  }

  async jogarMao() {
    this.numeroMao++;
    this.zerar();
    this.monte = embaralhar(criarBaralhoUltima(this.opcoes.modo, this.rng), this.rng);
    for (const p of this.jogadores) {
      p.eliminado = false;
      p.saiu = null;
      p.semCor.clear();
      p.mao = this.monte.splice(0, this.opcoes.cartas);
    }
    // Começa com um número (ou curinga simples, se só há curingas).
    const k = this.monte.findIndex((c) => this.face(c).tipo === (this.opcoes.modo === 'curingas' ? 'coringa' : 'n'));
    this.descarte = this.monte.splice(k, 1);
    this.cor = this.topo().cor;
    this.fase = 'jogo';
    this.primeiro = (this.primeiro + 1) % this.jogadores.length;
    let i = this.primeiro;
    await this.emitir('maoInicio', { comeca: i });

    for (let turno = 0; turno < 3000; turno++) {
      if (this.ativos().length === 1) return this.fimDaMao(this.ativos()[0], 'sobrou');
      if (this.opcoes.duplas) {
        const t = new Set(this.ativos().map((p) => p.time));
        if (t.size === 1) return this.fimDaMao(this.ativos()[0], 'sobrou');
      }
      i = await this.turno(i);
      const v = this.ativos().find((p) => !p.mao.length);
      if (v) return this.fimDaMao(v, 'bateu');
    }
    return this.fimDaMao(this.ativos().sort((a, b) => a.mao.length - b.mao.length)[0], 'sobrou');
  }

  // Um turno inteiro. Devolve de quem é o próximo.
  async turno(i) {
    const p = this.jogadores[i];
    this.vez = i;
    this.comprada = null;
    await this.emitir('vez', { jogador: i });
    let acao = await p.agente.jogarUltima(this.visaoDe(i));

    if (!acao || acao.tipo !== 'carta') {
      if (this.pendente) {
        const n = this.pendente;
        this.pendente = 0;
        this.vez = null;
        await this.comprar(p, n, 'castigo');
        return this.proximo(i);
      }
      if (this.cor !== null) p.semCor.add(this.cor);
      if (this.opcoes.modo === 'canhao') {
        this.vez = null;
        await this.comprar(p, this.canhao(), 'canhao');
        return this.proximo(i);
      }
      const topo = this.topo();
      let n = 0;
      let serviu = null;
      do {
        const antes = p.mao.length;
        if (!this.dar(p, 1)) break;
        n++;
        const c = p.mao[antes];
        if (serve(this.face(c), topo, this.cor, 0, this.opcoes)) serviu = c.id;
      } while (serviu === null && this.opcoes.ateServir && !(this.opcoes.modo === 'semdo' && p.mao.length >= LIMITE_SEMDO));
      if (serviu === null && n === 1 && this.cor !== null) p.semCor.add(this.cor);
      this.vez = null;
      // As cartas já entraram: aqui só avisa (e confere o limite do Sem dó).
      await this.emitir('comprou', { jogador: i, n, motivo: 'vez' });
      if (this.opcoes.modo === 'semdo' && p.mao.length >= LIMITE_SEMDO) {
        await this.comprar(p, 0, 'limite');
        return this.proximo(i);
      }
      if (serviu === null) return this.proximo(i);
      this.vez = i;
      this.comprada = serviu;
      acao = await p.agente.jogarUltima(this.visaoDe(i));
      if (!acao || acao.tipo !== 'carta') {
        if (this.opcoes.ateServir) acao = { tipo: 'carta', id: serviu, cor: this.corMaisComum(p), alvo: this.proximo(i) };
        else {
          this.vez = null;
          this.comprada = null;
          await this.emitir('passou', { jogador: i });
          return this.proximo(i);
        }
      }
    }
    if (!this.legais(i).includes(acao.id)) throw new Error(`${p.nome} jogou uma carta que não pode.`);
    return this.baixar(i, acao);
  }

  corMaisComum(p) {
    const n = [0, 0, 0, 0];
    for (const c of p.mao) if (this.face(c).cor !== null) n[this.face(c).cor]++;
    return n.indexOf(Math.max(...n));
  }

  async baixar(i, acao, cortou = false) {
    const p = this.jogadores[i];
    const c = p.mao.find((x) => x.id === acao.id);
    const f = this.face(c);
    const { modo } = this.opcoes;
    p.mao = p.mao.filter((x) => x !== c);
    this.descarte.push(c);
    this.cor = pedeCor(f, modo) ? ([0, 1, 2, 3].includes(acao.cor) ? acao.cor : this.corMaisComum(p)) : f.cor;
    if (f.cor === null && this.cor !== null) p.semCor.delete(this.cor);
    this.comprada = null;
    this.vez = null;
    const gritou = p.mao.length === 1 && !!acao.gritou;
    await this.emitir('jogada', { jogador: i, carta: { id: c.id, ...f }, cor: this.cor, pediuCor: pedeCor(f, modo), gritou, cortou });
    if (!p.mao.length) return i;
    if (p.mao.length === 1 && !gritou) this.exposto = i;
    const corte = await this.janela(i, f);
    if (corte) return this.baixar(corte.jogador, { id: corte.id }, true);
    return this.efeito(i, f, acao);
  }

  async efeito(i, f, acao) {
    const p = this.jogadores[i];
    const { modo, acumula } = this.opcoes;
    const outros = this.ativos().filter((x) => x.indice !== i);
    const castigar = async (qt) => {
      const alvo = this.proximo(i);
      if (acumula) {
        this.pendente += qt;
        return alvo;
      }
      await this.comprar(this.jogadores[alvo], qt, 'castigo');
      return this.proximo(alvo);
    };
    const trocar = async () => {
      const alvo = outros.find((x) => x.indice === acao.alvo) || outros.slice().sort((a, b) => a.mao.length - b.mao.length)[0];
      [p.mao, alvo.mao] = [alvo.mao, p.mao];
      [p.semCor, alvo.semCor] = [alvo.semCor, p.semCor];
      this.exposto = null;
      await this.emitir('trocou', { jogador: i, alvo: alvo.indice });
      return this.proximo(i);
    };
    switch (f.tipo) {
      case 'pula': {
        const alvo = this.proximo(i);
        await this.emitir('pulou', { jogador: alvo });
        return this.proximo(alvo);
      }
      case 'volta':
        this.dir = -this.dir;
        await this.emitir('inverteu', {});
        return outros.length === 1 ? i : this.proximo(i);
      case 'todos':
        await this.emitir('pulouTodos', { jogador: i });
        return i;
      case 'mais':
        return castigar(f.qt);
      case 'voltaMais':
        this.dir = -this.dir;
        await this.emitir('inverteu', {});
        return castigar(f.qt);
      case 'limpa': {
        const vao = p.mao.filter((c) => this.face(c).cor === f.cor);
        if (vao.length) {
          p.mao = p.mao.filter((c) => !vao.includes(c));
          this.descarte.splice(this.descarte.length - 1, 0, ...vao);
          p.semCor.add(f.cor);
          await this.emitir('limpou', { jogador: i, n: vao.length });
        }
        return this.proximo(i);
      }
      case 'vira': {
        this.lado = 1 - this.lado;
        for (const x of this.jogadores) x.semCor.clear();
        this.cor = this.topo().cor; // se virar um curinga, vale qualquer cor
        await this.emitir('virou', { lado: this.lado });
        return this.proximo(i);
      }
      case 'ateCor': {
        const alvo = this.jogadores[this.proximo(i)];
        const cor = this.cor;
        let n = 0;
        while (this.dar(alvo, 1)) {
          n++;
          if (this.face(alvo.mao[alvo.mao.length - 1]).cor === cor || (modo === 'semdo' && alvo.mao.length >= LIMITE_SEMDO)) break;
        }
        await this.emitir('comprou', { jogador: alvo.indice, n, motivo: 'ateCor' });
        if (modo === 'semdo' && alvo.mao.length >= LIMITE_SEMDO) await this.comprar(alvo, 0, 'limite');
        return this.proximo(i, alvo.eliminado ? 1 : 2);
      }
      case 'tiro': {
        const alvo = this.proximo(i);
        let n = 0;
        for (let k = 0; k < f.qt; k++) n += this.canhao();
        await this.comprar(this.jogadores[alvo], n, 'canhao');
        return this.proximo(alvo);
      }
      case 'troca':
        return trocar();
      case 'n':
        if (this.opcoes.sete && f.num === 7) return trocar();
        if (this.opcoes.sete && f.num === 0) {
          const v = this.ativos();
          const maos = new Map(v.map((x) => [this.proximo(x.indice), [x.mao, x.semCor]]));
          for (const x of v) [x.mao, x.semCor] = maos.get(x.indice);
          this.exposto = null;
          await this.emitir('girou', {});
        }
        return this.proximo(i);
      default:
        return this.proximo(i);
    }
  }

  // Depois de cada carta: quem tem uma igual pode cortar, e quem ficou com uma
  // carta sem gritar pode ser pego. O primeiro a reagir vale.
  async janela(i, f) {
    const cortavel = this.opcoes.corte && f.cor !== null && !this.pendente && ['n', 'pula', 'volta'].includes(f.tipo);
    const exposto = this.exposto;
    const quem = [];
    for (const p of this.ativos()) {
      const cortes = cortavel && p.indice !== i ? p.mao.filter((c) => this.face(c).cor === f.cor && igual(this.face(c), f)).map((c) => c.id) : [];
      const pegar = exposto !== null && p.indice !== exposto && !(this.opcoes.duplas && p.time === this.jogadores[exposto].time);
      const gritar = exposto === p.indice;
      if (cortes.length || pegar || gritar) quem.push({ p, reacao: { cortes, pegar, gritar, exposto, ms: this.opcoes.janelaMs } });
    }
    if (!quem.length) return null;
    const ctrl = new AbortController();
    const r = await new Promise((fim) => {
      let faltam = quem.length;
      let feito = false;
      const encerrar = (valor) => {
        if (feito) return;
        feito = true;
        clearTimeout(tempo);
        ctrl.abort();
        fim(valor);
      };
      const tempo = setTimeout(() => encerrar(null), this.opcoes.janelaMs + 400);
      for (const { p, reacao } of quem) {
        const resposta = typeof p.agente.reagirUltima === 'function' ? p.agente.reagirUltima({ ...this.visaoDe(p.indice), reacao }, ctrl.signal) : null;
        Promise.resolve(resposta).then(
          (x) => {
            if (x && ((x.tipo === 'cortar' && reacao.cortes.includes(x.id)) || (x.tipo === 'pegar' && reacao.pegar) || (x.tipo === 'gritar' && reacao.gritar))) encerrar({ jogador: p.indice, ...x });
            else if (--faltam === 0) encerrar(null);
          },
          () => --faltam === 0 && encerrar(null)
        );
      }
    });
    this.exposto = null;
    if (!r) return null;
    if (r.tipo === 'gritar') await this.emitir('gritou', { jogador: r.jogador });
    else if (r.tipo === 'pegar') {
      await this.emitir('pegou', { jogador: r.jogador, alvo: exposto });
      await this.comprar(this.jogadores[exposto], 2, 'pego');
    } else return r;
    return null;
  }

  async fimDaMao(p, motivo) {
    this.vez = null;
    this.exposto = null;
    this.pendente = 0;
    this.times[p.time].pontos++;
    this.fase = 'fimMao';
    if (motivo === 'bateu') await this.emitir('bateu', { jogador: p.indice });
    await this.emitir('maoFim', { jogador: p.indice, time: p.time, motivo, maos: this.jogadores.map((x) => x.mao.map((c) => this.carta(c))) });
  }
}

// ---------------------------------------------------------------------------
// Bots
// ---------------------------------------------------------------------------
export function criarBotUltima(nivel, opcoes = {}) {
  return new BotUltima(nivel, opcoes);
}

const NIVEL = { 1: { grita: 0.6, pega: 0.25, corta: 0.3, distrai: 1 }, 2: { grita: 0.88, pega: 0.55, corta: 0.65, distrai: 0.3 }, 3: { grita: 0.98, pega: 0.85, corta: 0.95, distrai: 0 } };

class BotUltima {
  constructor(nivel, { rng = Math.random, escalaTempo = 1 } = {}) {
    this.nivel = nivel;
    this.rng = rng;
    this.escalaTempo = escalaTempo;
  }

  esperar(min, max) {
    const ms = (min + this.rng() * (max - min)) * this.escalaTempo;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  seguinte(v) {
    const n = v.jogadores.length;
    let k = v.eu;
    do k = (k + v.dir + n) % n;
    while (v.jogadores[k].eliminado);
    return v.jogadores[k];
  }

  melhorCor(v, fora = null) {
    const nota = [0, 1, 2, 3].map((c) => v.mao.filter((x) => x.cor === c && x.id !== fora).length + this.rng() * 0.5);
    if (this.nivel === 3) {
      const s = this.seguinte(v);
      const peso = s.nCartas <= 3 ? 3 : 1;
      if (s.time !== v.time) for (const c of s.semCor) nota[c] += peso;
    }
    return nota.indexOf(Math.max(...nota));
  }

  alvo(v) {
    const outros = v.jogadores.filter((p) => p.indice !== v.eu && !p.eliminado && p.time !== v.time);
    return outros.sort((a, b) => a.nCartas - b.nCartas)[0].indice;
  }

  nota(v, f) {
    const s = this.seguinte(v);
    const inimigo = s.time !== v.time;
    const aperto = inimigo && s.nCartas <= (this.nivel === 3 ? 3 : 2);
    const mesmas = v.mao.filter((c) => c.cor === f.cor && c.id !== f.id).length;
    let n = f.cor === null ? -6 : mesmas * 0.8;
    if (f.tipo === 'n') n += f.num * 0.12;
    else if (['pula', 'mais', 'voltaMais', 'tiro', 'ateCor'].includes(f.tipo)) n += (inimigo ? 1.5 : -3) + (aperto ? 8 : 0);
    else if (f.tipo === 'todos') n += 4;
    else if (f.tipo === 'limpa') n += mesmas * 1.6;
    if (v.mao.length <= 2 && f.cor === null) n += this.nivel === 3 ? -4 : 0; // guarda o curinga para bater
    const troca = pedeAlvo(f, v.opcoes);
    if (troca || (v.opcoes.sete && f.tipo === 'n' && f.num === 0)) {
      const ref = troca ? v.jogadores[this.alvo(v)].nCartas : this.seguinte({ ...v, dir: -v.dir }).nCartas;
      n += (v.mao.length - 1 - ref) * (this.nivel === 3 ? 3 : 1.5);
    }
    // Difícil: evita deixar na cor que o próximo com certeza tem de sobra.
    if (this.nivel === 3 && inimigo && f.cor !== null && s.semCor.includes(f.cor)) n += 1.5;
    return n + this.rng() * 0.6;
  }

  async jogarUltima(v) {
    await this.esperar(800, 1600);
    if (!v.legais.length) return { tipo: 'comprar' };
    const ops = v.mao.filter((c) => v.legais.includes(c.id));
    // Distração: joga a primeira que servir, sem pensar.
    const distraido = this.rng() < NIVEL[this.nivel].distrai;
    const notas = ops.map((f) => (distraido ? this.rng() : this.nota(v, f)));
    const f = ops[notas.indexOf(Math.max(...notas))];
    return { tipo: 'carta', id: f.id, cor: distraido ? Math.floor(this.rng() * 4) : this.melhorCor(v, f.id), alvo: this.alvo(v), gritou: this.rng() < NIVEL[this.nivel].grita };
  }

  reagirUltima(v, sinal) {
    const { cortes, pegar, gritar } = v.reacao;
    const k = NIVEL[this.nivel];
    let r = null;
    if (gritar) r = this.rng() < 0.7 ? { tipo: 'gritar' } : null;
    else if (cortes.length && this.rng() < k.corta) r = { tipo: 'cortar', id: cortes[0] };
    else if (pegar && this.rng() < k.pega) r = { tipo: 'pegar' };
    if (!r) return Promise.resolve(null);
    if (this.escalaTempo === 0) return Promise.resolve(r);
    // O tempo de reação não muda com a velocidade: a pessoa precisa ter chance.
    const ms = [0, 1700, 1350, 1000][this.nivel] + this.rng() * 800;
    return new Promise((ok) => {
      const t = setTimeout(() => ok(r), ms);
      sinal?.addEventListener('abort', () => {
        clearTimeout(t);
        ok(null);
      }, { once: true });
    });
  }
}
