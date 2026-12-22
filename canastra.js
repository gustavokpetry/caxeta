// canastra.js — Canastra no estilo mais comum no Brasil (parecido com Buraco).
// 2 baralhos + 4 coringas; o 2 também é curinga. 11 cartas para cada um e
// 2 mortos. Jogos são sequências do mesmo naipe (no máximo 1 curinga).
// Canastra = 7+ cartas: limpa 200, suja 100. Bater exige ter pegado o morto
// e ter uma canastra limpa. Partida até 3.000 pontos.
import { criarBaralho, embaralhar } from './engine.js';

export const ehCuringa = (c) => c.coringa || c.valor === 2;

export function valorCarta(c) {
  if (c.coringa) return 20;
  if (c.valor === 1) return 15;
  if (c.valor === 2) return 10;
  if (c.valor >= 8) return 10;
  return 5;
}

// Encaixa valores naturais numa sequência com `curingas` coringas sobrando.
function encaixa(vals, curingas) {
  for (let i = 1; i < vals.length; i++) if (vals[i] === vals[i - 1]) return false;
  const extensao = vals[vals.length - 1] - vals[0] + 1;
  const buracos = extensao - vals.length;
  if (buracos > curingas) return false;
  return extensao + (curingas - buracos) <= 13;
}

// Analisa um jogo. Retorna null se inválido, ou { limpa, canastra, bonus, ordem }.
export function analisarJogo(cartas) {
  if (cartas.length < 3) return null;
  const coringas = cartas.filter((c) => c.coringa);
  const doises = cartas.filter((c) => !c.coringa && c.valor === 2);
  const normais = cartas.filter((c) => !c.coringa && c.valor !== 2);
  if (normais.length === 0) return null;
  const naipe = normais[0].naipe;
  if (normais.some((c) => c.naipe !== naipe)) return null;

  // O 2 do próprio naipe pode valer como 2 natural (A-2-3...).
  const opcoes = [{ nat: normais, wild: [...coringas, ...doises] }];
  const doisDoNaipe = doises.find((c) => c.naipe === naipe);
  if (doisDoNaipe) opcoes.push({ nat: [...normais, doisDoNaipe], wild: [...coringas, ...doises.filter((c) => c !== doisDoNaipe)] });

  let melhor = null;
  for (const o of opcoes) {
    if (o.wild.length > 1) continue;
    const temAs = o.nat.some((c) => c.valor === 1);
    for (const asAlto of temAs ? [false, true] : [false]) {
      const val = (c) => (c.valor === 1 && asAlto ? 14 : c.valor);
      const vals = o.nat.map(val).sort((a, b) => a - b);
      if (!encaixa(vals, o.wild.length)) continue;
      const limpa = o.wild.length === 0;
      if (!melhor || (limpa && !melhor.limpa)) melhor = { limpa, nat: o.nat, wild: o.wild, val };
    }
  }
  if (!melhor) return null;

  // Ordem para exibir: naturais em sequência, curinga no buraco (ou na ponta).
  const nat = melhor.nat.slice().sort((a, b) => melhor.val(a) - melhor.val(b));
  let ordem = nat;
  if (melhor.wild.length) {
    const w = melhor.wild[0];
    let pos = nat.length;
    for (let i = 1; i < nat.length; i++) {
      if (melhor.val(nat[i]) - melhor.val(nat[i - 1]) > 1) {
        pos = i;
        break;
      }
    }
    ordem = [...nat.slice(0, pos), w, ...nat.slice(pos)];
  }
  const canastra = cartas.length >= 7;
  return { limpa: melhor.limpa, canastra, bonus: canastra ? (melhor.limpa ? 200 : 100) : 0, ordem, naipe };
}

const OPCOES_PADRAO = { meta: 3000, cartasPorJogador: 11, maxVezes: 400 };

export class PartidaCanastra {
  // 2 jogadores (um contra o outro) ou 4 (duplas: 0 e 2 contra 1 e 3).
  constructor({ jogadores, rng = Math.random, opcoes = {}, aoEvento = null }) {
    if (jogadores.length !== 2 && jogadores.length !== 4) throw new Error('Canastra é para 2 ou 4 jogadores.');
    this.rng = rng;
    this.opcoes = { ...OPCOES_PADRAO, ...opcoes };
    this.aoEvento = aoEvento;
    this.jogadores = jogadores.map((j, indice) => ({ indice, nome: j.nome, agente: j.agente, mao: [], time: indice % 2, eliminado: false }));
    this.times = [0, 1].map((t) => ({
      indice: t,
      membros: this.jogadores.filter((p) => p.time === t).map((p) => p.indice),
      pontos: 0,
      jogos: [],
      pegouMorto: false,
    }));
    this.numeroMao = 0;
    this.dealer = Math.floor(rng() * jogadores.length);
    this.monte = [];
    this.lixo = [];
    this.mortos = [];
    this.vez = null;
    this.fase = 'inicio';
    this.comprou = false;
    this.proximoJogo = 1;
    this.vencedores = null;
    this.historico = [];
  }

  ativos() {
    return this.jogadores;
  }

  podeBater(t) {
    const time = this.times[t];
    return time.pegouMorto && time.jogos.some((j) => j.limpa && j.cartas.length >= 7);
  }

  podePegarMorto(t) {
    return !this.times[t].pegouMorto && this.mortos.length > 0;
  }

  visaoDe(i) {
    const eu = this.jogadores[i];
    return {
      jogo: 'canastra',
      eu: i,
      time: eu.time,
      mao: eu.mao.slice(),
      lixo: this.lixo.slice(),
      lixoTopo: this.lixo.length ? this.lixo[this.lixo.length - 1] : null,
      tamanhoMonte: this.monte.length,
      mortos: this.mortos.length,
      vez: this.vez,
      fase: this.fase,
      comprou: this.comprou,
      numeroMao: this.numeroMao,
      dealer: this.dealer,
      podeBater: this.podeBater(eu.time),
      podePegarMorto: this.podePegarMorto(eu.time),
      times: this.times.map((t) => ({
        indice: t.indice,
        membros: t.membros.slice(),
        pontos: t.pontos,
        pegouMorto: t.pegouMorto,
        jogos: t.jogos.map((j) => ({ ...j, cartas: j.cartas.slice() })),
      })),
      jogadores: this.jogadores.map((p) => ({ indice: p.indice, nome: p.nome, nCartas: p.mao.length, time: p.time, eliminado: false, pontos: this.times[p.time].pontos })),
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
      const max = Math.max(...this.times.map((t) => t.pontos));
      if (max >= this.opcoes.meta) {
        const empatados = this.times.filter((t) => t.pontos === max);
        if (empatados.length === 1) break;
      }
    }
    const max = Math.max(...this.times.map((t) => t.pontos));
    this.vencedores = this.times.find((t) => t.pontos === max).membros.slice();
    this.fase = 'fimPartida';
    await this.emitir('partidaFim', { vencedores: this.vencedores.slice() });
    return this.vencedores;
  }

  async jogarMao() {
    this.numeroMao++;
    this.historico = [];
    this.dealer = (this.dealer + 1) % this.jogadores.length;
    const baralho = embaralhar(criarBaralho(true), this.rng);
    const n = this.opcoes.cartasPorJogador;
    for (const p of this.jogadores) p.mao = baralho.splice(0, n);
    this.mortos = [baralho.splice(0, n), baralho.splice(0, n)];
    this.lixo = [baralho.pop()];
    this.monte = baralho;
    for (const t of this.times) {
      t.jogos = [];
      t.pegouMorto = false;
    }
    this.fase = 'jogo';
    const participantes = this.jogadores.map((p) => p.indice);
    await this.emitir('maoInicio', { dealer: this.dealer, participantes });

    let i = (this.dealer + 1) % this.jogadores.length;
    let quemBateu = null;
    for (let vezes = 0; vezes < this.opcoes.maxVezes; vezes++) {
      this.vez = i;
      this.comprou = false;
      await this.emitir('vez', { jogador: i });
      const p = this.jogadores[i];

      // Monte acabou: um morto que sobrou vira monte; sem morto, a mão termina.
      if (this.monte.length === 0) {
        if (this.mortos.length) {
          this.monte = this.mortos.pop();
          await this.emitir('mortoVirouMonte', {});
        } else break;
      }

      let origem = await p.agente.escolherCompra(this.visaoDe(i));
      if (origem !== 'lixo' || this.lixo.length === 0) origem = 'monte';
      if (origem === 'lixo') {
        const cartas = this.lixo.splice(0);
        p.mao.push(...cartas);
        await this.emitir('compra', { jogador: i, origem, cartas });
      } else {
        p.mao.push(this.monte.pop());
        await this.emitir('compra', { jogador: i, origem, cartas: null });
      }
      this.comprou = true;

      let erro = null;
      let fim = null;
      for (let guarda = 0; guarda < 200 && !fim; guarda++) {
        const acao = await p.agente.escolherAcao({ ...this.visaoDe(i), erro });
        const r = await this.aplicar(i, acao || {});
        erro = r.erro || null;
        fim = r.fim || null;
      }
      if (!fim) throw new Error(`${p.nome} não terminou a vez.`);
      if (fim === 'bateu') {
        quemBateu = i;
        break;
      }
      i = (i + 1) % this.jogadores.length;
    }
    this.vez = null;
    await this.pontuarMao(quemBateu);
  }

  // Ao zerar a mão: pega o morto, bate, ou a jogada é recusada.
  async maoVazia(i, descartou) {
    const p = this.jogadores[i];
    if (this.podePegarMorto(p.time)) {
      p.mao = this.mortos.shift();
      this.times[p.time].pegouMorto = true;
      await this.emitir('pegouMorto', { jogador: i, time: p.time, continua: !descartou });
      return descartou ? 'vez' : null;
    }
    if (this.podeBater(p.time)) {
      await this.emitir('bateu', { jogador: i, time: p.time });
      return 'bateu';
    }
    return 'erro';
  }

  async aplicar(i, acao) {
    const p = this.jogadores[i];
    const time = this.times[p.time];
    const pegar = (ids) => {
      const cartas = [...new Set(ids || [])].map((id) => p.mao.find((c) => c.id === id));
      return cartas.every(Boolean) ? cartas : null;
    };
    const proibidoZerar = () => !this.podePegarMorto(p.time) && !this.podeBater(p.time);

    if (acao.tipo === 'baixar' || acao.tipo === 'adicionar') {
      const cartas = pegar(acao.cartas);
      if (!cartas || !cartas.length) return { erro: 'Cartas inválidas.' };
      let jogo = null;
      let todas = cartas;
      if (acao.tipo === 'adicionar') {
        jogo = time.jogos.find((j) => j.id === acao.jogo);
        if (!jogo) return { erro: 'Esse jogo não é seu.' };
        todas = [...jogo.cartas, ...cartas];
      }
      const analise = analisarJogo(todas);
      if (!analise) return { erro: acao.tipo === 'baixar' ? 'Isso não forma um jogo.' : 'Essas cartas não entram nesse jogo.' };
      const sobram = p.mao.length - cartas.length;
      if (sobram === 0) {
        // Zerar a mão baixando: só se puder pegar o morto ou bater (com o jogo novo contando).
        const limpaNova = analise.limpa && todas.length >= 7;
        const bateria = time.pegouMorto && (limpaNova || time.jogos.some((j) => j !== jogo && j.limpa && j.cartas.length >= 7));
        if (!this.podePegarMorto(p.time) && !bateria) return { erro: 'Guarde uma carta para descartar.' };
      }
      if (sobram === 1 && proibidoZerar()) {
        // Ficaria com 1 carta e, ao descartar, zeraria sem poder.
        const limpaNova = analise.limpa && todas.length >= 7;
        if (!(time.pegouMorto && limpaNova)) return { erro: 'Sem canastra limpa você não pode ficar com 1 carta.' };
      }
      p.mao = p.mao.filter((c) => !cartas.includes(c));
      if (jogo) {
        Object.assign(jogo, { cartas: analise.ordem, limpa: analise.limpa, canastra: analise.canastra, bonus: analise.bonus });
        await this.emitir('adicionou', { jogador: i, time: p.time, jogo: jogo.id, cartas });
      } else {
        jogo = { id: this.proximoJogo++, time: p.time, cartas: analise.ordem, limpa: analise.limpa, canastra: analise.canastra, bonus: analise.bonus };
        time.jogos.push(jogo);
        await this.emitir('baixou', { jogador: i, time: p.time, jogo: jogo.id, cartas });
      }
      if (p.mao.length === 0) {
        const r = await this.maoVazia(i, false);
        if (r === 'bateu') return { fim: 'bateu' };
      }
      return {};
    }

    if (acao.tipo === 'descartar') {
      const carta = p.mao.find((c) => c.id === acao.cartaId);
      if (!carta) return { erro: 'Escolha uma carta para descartar.' };
      if (p.mao.length === 1 && proibidoZerar()) return { erro: 'Para bater você precisa de uma canastra limpa.' };
      p.mao = p.mao.filter((c) => c !== carta);
      this.lixo.push(carta);
      await this.emitir('descarte', { jogador: i, carta });
      if (p.mao.length === 0) {
        const r = await this.maoVazia(i, true);
        if (r === 'bateu') return { fim: 'bateu' };
      }
      return { fim: 'vez' };
    }
    return { erro: 'Ação desconhecida.' };
  }

  async pontuarMao(quemBateu) {
    const detalhes = this.times.map((t) => {
      const mesa = t.jogos.reduce((s, j) => s + j.cartas.reduce((a, c) => a + valorCarta(c), 0), 0);
      const canastras = t.jogos.reduce((s, j) => s + j.bonus, 0);
      const batida = quemBateu !== null && this.jogadores[quemBateu].time === t.indice ? 100 : 0;
      const naMao = t.membros.reduce((s, m) => s + this.jogadores[m].mao.reduce((a, c) => a + valorCarta(c), 0), 0);
      const morto = t.pegouMorto ? 0 : 100;
      const total = mesa + canastras + batida - naMao - morto;
      t.pontos += total;
      return { time: t.indice, mesa, canastras, batida, naMao: -naMao, morto: -morto, total, pontos: t.pontos };
    });
    this.fase = 'fimMao';
    await this.emitir('maoFim', { quemBateu, detalhes, pontos: this.times.map((t) => t.pontos) });
  }
}

// ---------------------------------------------------------------------------
// Bots de Canastra
// ---------------------------------------------------------------------------
export function criarBotCanastra(nivel, opcoes = {}) {
  return new BotCanastra(nivel, opcoes);
}

// Maior sequência de naturais (sem curinga) de um naipe na mão.
function sequenciasNaturais(mao) {
  const porNaipe = new Map();
  for (const c of mao) {
    if (ehCuringa(c)) continue;
    if (!porNaipe.has(c.naipe)) porNaipe.set(c.naipe, new Map());
    const m = porNaipe.get(c.naipe);
    if (!m.has(c.valor)) m.set(c.valor, c);
  }
  const seqs = [];
  for (const m of porNaipe.values()) {
    // valores 1..14 (Ás também no fim)
    const tem = (v) => m.get(v === 14 ? 1 : v);
    let atual = [];
    for (let v = 1; v <= 14; v++) {
      const c = tem(v);
      if (c && !(v === 14 && atual.length && atual[0].valor === 1)) atual.push(c);
      else {
        if (atual.length >= 3) seqs.push(atual);
        atual = c ? [c] : [];
      }
    }
    if (atual.length >= 3) seqs.push(atual);
  }
  return seqs.sort((a, b) => b.length - a.length);
}

class BotCanastra {
  constructor(nivel, { rng = Math.random, escalaTempo = 1 } = {}) {
    this.nivel = nivel;
    this.rng = rng;
    this.escalaTempo = escalaTempo;
    this.pegouDoLixo = new Map(); // jogador -> cartas que pegou do lixo
  }

  esperar(min, max) {
    const ms = (min + this.rng() * (max - min)) * this.escalaTempo;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  observar(e, eu) {
    if (e.tipo === 'maoInicio') this.pegouDoLixo = new Map();
    if (e.tipo === 'compra') this.doLixoAgora = e.jogador === eu && e.origem === 'lixo' ? new Set(e.cartas) : new Set();
    if (e.tipo === 'compra' && e.origem === 'lixo') {
      const l = this.pegouDoLixo.get(e.jogador) || [];
      l.push(...e.cartas);
      this.pegouDoLixo.set(e.jogador, l);
    }
  }

  meusJogos(v) {
    return v.times[v.time].jogos;
  }

  jogosDeles(v) {
    return v.times[1 - v.time].jogos;
  }

  // Quanto uma carta "conversa" com o resto da mão (mesmo naipe, perto).
  ligacoes(c, mao) {
    if (ehCuringa(c)) return 100;
    let n = 0;
    for (const o of mao) {
      if (o === c || ehCuringa(o) || o.naipe !== c.naipe) continue;
      const d = Math.min(Math.abs(o.valor - c.valor), Math.abs((o.valor === 1 ? 14 : o.valor) - (c.valor === 1 ? 14 : c.valor)));
      if (d === 1) n += 3;
      else if (d === 2) n += 1.5;
      else if (d === 0) n += 0.2;
    }
    return n;
  }

  cabeEmJogo(c, jogos) {
    return jogos.some((j) => analisarJogo([...j.cartas, c]));
  }

  async escolherCompra(v) {
    await this.esperar(900, 1700);
    const topo = v.lixoTopo;
    if (!topo) return 'monte';
    const meus = this.meusJogos(v);
    if (!ehCuringa(topo) && this.cabeEmJogo(topo, meus)) return 'lixo';
    if (ehCuringa(topo) && this.nivel >= 2) return 'lixo';
    const comTopo = sequenciasNaturais([...v.mao, topo]);
    const forma = comTopo.some((s) => s.includes(topo));
    if (forma) return 'lixo';
    const minimo = this.nivel === 3 ? [3, 2] : [5, 3];
    if (this.nivel >= 2 && v.lixo.length >= minimo[0]) {
      const uteis = v.lixo.filter((c) => ehCuringa(c) || this.cabeEmJogo(c, meus) || this.ligacoes(c, v.mao) >= 3).length;
      if (uteis >= minimo[1]) return 'lixo';
    }
    return 'monte';
  }

  async escolherAcao(v) {
    await this.esperar(500, 1000);
    const mao = v.mao;
    const meus = this.meusJogos(v);
    const sobraOk = (resto) => resto >= 2 || v.podePegarMorto || (resto === 1 && v.podeBater) || (resto === 0 && (v.podePegarMorto || v.podeBater));

    if (!v.erro) {
      // 1. Aumentar jogos com naturais.
      for (const c of mao) {
        if (ehCuringa(c)) continue;
        for (const j of meus) {
          const a = analisarJogo([...j.cartas, c]);
          if (!a) continue;
          if (j.limpa && !a.limpa) continue;
          if (sobraOk(mao.length - 1)) return { tipo: 'adicionar', jogo: j.id, cartas: [c.id] };
        }
      }
      // 2. Baixar sequências naturais.
      for (const s of sequenciasNaturais(mao)) {
        const usar = s.slice(0, Math.min(s.length, 13));
        if (sobraOk(mao.length - usar.length)) return { tipo: 'baixar', cartas: usar.map((c) => c.id) };
        if (usar.length > 3 && sobraOk(mao.length - 3)) return { tipo: 'baixar', cartas: usar.slice(0, 3).map((c) => c.id) };
      }
      // 3. Curingas: completar canastra (todos) ou formar jogos (fácil usa à vontade).
      const curingas = mao.filter(ehCuringa);
      if (curingas.length) {
        const w = curingas[0];
        for (const j of meus) {
          if (j.cartas.length === 6 || (this.nivel === 1 && !j.limpa)) {
            const a = analisarJogo([...j.cartas, w]);
            if (a && (!j.limpa || this.nivel === 1 || this.temLimpa(meus)) && sobraOk(mao.length - 1)) {
              return { tipo: 'adicionar', jogo: j.id, cartas: [w.id] };
            }
          }
        }
        // Difícil: com a batida liberada, usa curingas à vontade para sair logo.
        const correndo = this.nivel === 3 && v.podeBater;
        if (correndo) {
          for (const j of meus) {
            if (j.limpa && j.cartas.length >= 7 && meus.filter((x) => x.limpa && x.cartas.length >= 7).length === 1) continue;
            if (analisarJogo([...j.cartas, w]) && sobraOk(mao.length - 1)) return { tipo: 'adicionar', jogo: j.id, cartas: [w.id] };
          }
        }
        const limiteSujos = this.nivel === 1 || correndo ? 99 : this.nivel === 2 ? 2 : 1;
        if (meus.filter((j) => !j.limpa).length < limiteSujos) {
          const naturais = mao.filter((c) => !ehCuringa(c));
          for (let a = 0; a < naturais.length; a++) {
            for (let b = a + 1; b < naturais.length; b++) {
              const trio = [naturais[a], naturais[b], w];
              if (analisarJogo(trio) && sobraOk(mao.length - 3)) return { tipo: 'baixar', cartas: trio.map((c) => c.id) };
            }
          }
        }
      }
    }
    // 4. Descartar.
    return { tipo: 'descartar', cartaId: this.escolherDescarte(v).id };
  }

  temLimpa(jogos) {
    return jogos.some((j) => j.limpa && j.cartas.length >= 7);
  }

  escolherDescarte(v) {
    const mao = v.mao;
    const deles = this.jogosDeles(v);
    let candidatas = mao.filter((c) => !ehCuringa(c));
    if (!candidatas.length) return mao[0];
    // Não devolve ao lixo o que acabou de pegar dele (evita troca sem fim).
    const recentes = this.doLixoAgora || new Set();
    if (candidatas.some((c) => !recentes.has(c))) candidatas = candidatas.filter((c) => !recentes.has(c));
    if (this.nivel === 1) {
      const soltas = candidatas.filter((c) => this.ligacoes(c, mao) < 2);
      const lista = soltas.length ? soltas : candidatas;
      return lista[Math.floor(this.rng() * lista.length)];
    }
    let melhor = candidatas[0];
    let nota = Infinity;
    for (const c of candidatas) {
      let n = this.ligacoes(c, mao) * 2 + valorCarta(c) * 0.05;
      if (this.cabeEmJogo(c, deles)) n += 40; // não alimentar o adversário
      if (this.nivel === 3) {
        for (const [j, cartas] of this.pegouDoLixo) {
          if (v.jogadores[j].time === v.time) continue;
          for (const k of cartas) {
            if (!ehCuringa(k) && k.naipe === c.naipe && Math.abs(k.valor - c.valor) <= 2) n += 6;
          }
        }
        n += Math.min(v.lixo.length, 10) * 0.3 * this.ligacoes(c, mao); // lixo grande: segura cartas úteis
      }
      n += this.rng() * 0.1;
      if (n < nota) {
        nota = n;
        melhor = c;
      }
    }
    return melhor;
  }
}
