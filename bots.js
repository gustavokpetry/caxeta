// bots.js — avaliação de mão e os 3 níveis de bot.
// Os bots só usam o que recebem do motor (a própria mão, o topo do lixo e os
// eventos públicos). Nunca veem a mão de ninguém nem a ordem do monte.
import { NAIPES, batidaFurando, ehJogo } from './engine.js';

export const NOMES_NIVEL = { 1: 'Fácil', 2: 'Médio', 3: 'Difícil' };

export const chaveCarta = (c) => (c.coringa ? 'X' : c.valor + c.naipe);

function contar(cartas) {
  const m = new Map();
  for (const c of cartas) {
    const k = chaveCarta(c);
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

// Quantas cópias de uma carta ainda podem aparecer, sabendo só a própria mão.
export function disponibilidadeBasica(mao, comCoringas = true) {
  const naMao = contar(mao);
  return (k) => Math.max(0, (k === 'X' ? (comCoringas ? 4 : 0) : 2) - (naMao.get(k) || 0));
}

// Distância entre valores, com o Ás valendo 1 ou 14.
function distancia(a, b) {
  const d = Math.abs(a - b);
  const aa = a === 1 ? 14 : a;
  const bb = b === 1 ? 14 : b;
  return Math.min(d, Math.abs(aa - bb));
}

// ---------------------------------------------------------------------------
// Grupos: um conjunto de cartas que pode virar jogo (trinca ou sequência).
// custo = tamanho mínimo do jogo final; ajuda = cartas que completam/avançam.
// ---------------------------------------------------------------------------
function analisarGrupo(g) {
  const naturais = [];
  let coringas = 0;
  for (const c of g) (c.coringa ? coringas++ : naturais.push(c));
  if (coringas > 1) return null;
  if (naturais.length === 0) return { custo: 3, completo: false, ajuda: [], tipo: 'coringa' };

  let res = null;
  const considerar = (op) => {
    if (!res || op.custo < res.custo || (op.custo === res.custo && op.completo && !res.completo)) {
      res = op;
    } else if (op.custo === res.custo && op.completo === res.completo) {
      res = { ...res, ajuda: [...new Set([...res.ajuda, ...op.ajuda])] };
    }
  };

  // Trinca: mesmo valor, naipes diferentes, até 4 cartas.
  const v = naturais[0].valor;
  if (g.length <= 4 && naturais.every((c) => c.valor === v)) {
    const naipes = new Set(naturais.map((c) => c.naipe));
    if (naipes.size === naturais.length) {
      const completo = g.length >= 3;
      considerar({
        custo: Math.max(3, g.length),
        completo,
        ajuda: completo ? [] : NAIPES.filter((n) => !naipes.has(n)).map((n) => v + n),
        tipo: 'trinca',
      });
    }
  }

  // Sequência: mesmo naipe, valores distintos, Ás baixo ou alto.
  const naipe = naturais[0].naipe;
  if (naturais.every((c) => c.naipe === naipe)) {
    const temAs = naturais.some((c) => c.valor === 1);
    for (const asAlto of temAs ? [false, true] : [false]) {
      const vals = naturais.map((c) => (c.valor === 1 && asAlto ? 14 : c.valor)).sort((a, b) => a - b);
      let repetido = false;
      for (let i = 1; i < vals.length; i++) if (vals[i] === vals[i - 1]) repetido = true;
      if (repetido) continue;
      const lo = asAlto ? 2 : 1;
      const hi = asAlto ? 14 : 13;
      const min = vals[0];
      const max = vals[vals.length - 1];
      const extensao = max - min + 1;
      const tamanho = Math.max(3, extensao, g.length);
      if (tamanho > 13) continue;
      const buracos = extensao - naturais.length;
      const completo = g.length >= 3 && buracos <= coringas;
      const ajuda = [];
      if (!completo) {
        for (let x = min + 1; x < max; x++) if (!vals.includes(x)) ajuda.push(x);
        if (buracos <= coringas) {
          if (min - 1 >= lo) ajuda.push(min - 1);
          if (max + 1 <= hi) ajuda.push(max + 1);
        }
      }
      considerar({
        custo: tamanho,
        completo,
        ajuda: ajuda.map((x) => (x === 14 ? 1 : x) + naipe),
        tipo: 'sequencia',
      });
    }
  }
  return res;
}

// ---------------------------------------------------------------------------
// Avaliação de mão
// Procura a melhor forma de dividir a mão em grupos (jogos completos ou
// parciais) que caibam em 9 cartas. "mantidas" = cartas da mão que servem;
// faltam = 9 - mantidas = quantas cartas faltam para bater.
// outs = quantas cartas ainda podem completar os grupos parciais.
// ---------------------------------------------------------------------------
const VAZIO = Object.freeze({ kept: 0, outs: 0, grupo: 0, resto: null });

export function avaliarMao(entrada, disp = disponibilidadeBasica(entrada)) {
  const cartas = [...entrada].sort((a, b) => a.coringa - b.coringa); // coringas por último
  const n = cartas.length;
  const cacheGrupo = new Map();
  const memo = new Map();

  const info = (mascara) => {
    if (cacheGrupo.has(mascara)) return cacheGrupo.get(mascara);
    const g = [];
    for (let i = 0; i < n; i++) if (mascara & (1 << i)) g.push(cartas[i]);
    let r = analisarGrupo(g);
    if (r) {
      let outs = 0;
      if (!r.completo && g.length >= 2) {
        for (const k of r.ajuda) outs += disp(k);
        if (!g.some((c) => c.coringa)) outs += disp('X');
        if (outs === 0) r = null; // jogo "morto": nada mais pode completá-lo
      }
      if (r) r = { ...r, tamanho: g.length, outs };
    }
    cacheGrupo.set(mascara, r);
    return r;
  };

  const parceiros = (i, mascara) => {
    const c = cartas[i];
    const mesmoValor = [];
    const mesmoNaipe = [];
    for (let j = 0; j < n; j++) {
      if (j === i || !(mascara & (1 << j))) continue;
      const o = cartas[j];
      if (o.coringa) {
        mesmoValor.push(j);
        mesmoNaipe.push(j);
      } else if (!c.coringa) {
        if (o.valor === c.valor && o.naipe !== c.naipe) mesmoValor.push(j);
        else if (o.naipe === c.naipe && o.valor !== c.valor) mesmoNaipe.push(j);
      }
    }
    return [mesmoValor, mesmoNaipe];
  };

  const melhor = (mascara, cap) => {
    if (mascara === 0) return VAZIO;
    const chave = mascara * 16 + cap;
    const salvo = memo.get(chave);
    if (salvo) return salvo;
    const i = 31 - Math.clz32(mascara & -mascara);
    const bit = 1 << i;
    let best = melhor(mascara & ~bit, cap); // opção: a carta i fica de fora
    if (cap >= 3) {
      for (const lista of parceiros(i, mascara)) {
        const L = lista.length;
        for (let s = 0; s < 1 << L; s++) {
          let gm = bit;
          for (let k = 0; k < L; k++) if (s & (1 << k)) gm |= 1 << lista[k];
          const g = info(gm);
          if (!g || g.custo > cap) continue;
          const r = melhor(mascara & ~gm, cap - g.custo);
          const kept = r.kept + g.tamanho;
          const outs = r.outs + g.outs;
          if (kept > best.kept || (kept === best.kept && outs > best.outs)) {
            best = { kept, outs, grupo: gm, resto: r };
          }
        }
      }
    }
    memo.set(chave, best);
    return best;
  };

  const r = melhor((1 << n) - 1, 9);
  const grupos = [];
  for (let no = r; no && no.grupo; no = no.resto) {
    const g = info(no.grupo);
    const cs = cartas.filter((_, i) => no.grupo & (1 << i));
    grupos.push({ cartas: cs, completo: g.completo, tipo: g.tipo });
  }
  const usadas = new Set(grupos.flatMap((g) => g.cartas));
  return {
    mantidas: r.kept,
    faltam: Math.max(0, 9 - r.kept),
    outs: r.outs,
    grupos,
    soltas: cartas.filter((c) => !usadas.has(c)),
  };
}

// O Ás vale 14 quando a sequência não tem 2 nem 3.
const asEhAlto = (naturais) => naturais.some((c) => c.valor === 1) && !naturais.some((c) => c.valor === 2 || c.valor === 3);

// Ordena as cartas de um grupo para exibição (coringa no lugar que ele ocupa).
export function ordenarGrupo(cartas) {
  const naturais = cartas.filter((c) => !c.coringa);
  const coringas = cartas.filter((c) => c.coringa);
  if (naturais.length === 0) return cartas.slice();
  const mesmoValor = naturais.every((c) => c.valor === naturais[0].valor);
  if (mesmoValor && naturais.length > 1) {
    const ordem = { P: 0, C: 1, E: 2, O: 3 };
    return [...naturais.sort((a, b) => ordem[a.naipe] - ordem[b.naipe]), ...coringas];
  }
  const alto = asEhAlto(naturais);
  const val = (c) => (c.valor === 1 && alto ? 14 : c.valor);
  const ord = naturais.sort((a, b) => val(a) - val(b));
  if (coringas.length === 0) return ord;
  for (let i = 1; i < ord.length; i++) {
    if (val(ord[i]) - val(ord[i - 1]) > 1) return [...ord.slice(0, i), ...coringas, ...ord.slice(i)];
  }
  // Depois do Ás alto não existe carta: o coringa vai para o começo.
  return val(ord[ord.length - 1]) === 14 ? [...coringas, ...ord] : [...ord, ...coringas];
}

// Que carta o coringa representa num jogo já ordenado por ordenarGrupo.
export function valeCoringa(ordenadas) {
  const i = ordenadas.findIndex((c) => c.coringa);
  const naturais = ordenadas.filter((c) => !c.coringa);
  if (i < 0 || naturais.length < 2) return null;
  if (naturais[0].valor === naturais[1].valor) return { valor: naturais[0].valor, naipe: null };
  const alto = asEhAlto(naturais);
  const viz = i > 0 ? ordenadas[i - 1] : ordenadas[1];
  const v = (viz.valor === 1 && alto ? 14 : viz.valor) + (i > 0 ? 1 : -1);
  return { valor: v === 14 ? 1 : v, naipe: viz.naipe };
}

// Distribui a mão em 3 trios. Confere todas as combinações possíveis: primeiro
// a batida, depois o maior número de jogos prontos e, no espaço que sobrar, os
// jogos quase prontos. Devolve { trios: [3 listas], soltas }.
export function organizarEmTrios(mao, comCoringas = true) {
  const n = mao.length;
  const pegar = (m) => mao.filter((_, i) => m & (1 << i));
  const jogos = [];
  for (let m = 1; m < 1 << n; m++) {
    const g = pegar(m);
    if (g.length >= 3 && ehJogo(g)) jogos.push(m);
  }
  const disp = disponibilidadeBasica(mao, comCoringas);
  const parciais = new Map(); // cartas usadas -> melhores grupos quase prontos do resto
  const quase = (usadas) => {
    if (!parciais.has(usadas)) {
      const resto = pegar(((1 << n) - 1) & ~usadas);
      const gs = avaliarMao(resto, disp).grupos.filter((g) => g.cartas.length >= 2);
      parciais.set(usadas, gs.sort((a, b) => b.cartas.length - a.cartas.length).map((g) => g.cartas));
    }
    return parciais.get(usadas);
  };
  let melhor = null;
  const testar = (lista, usadas) => {
    const cartas = pegar(usadas).length;
    const extras = quase(usadas).slice(0, 3 - lista.length);
    const nota = (cartas === 9 ? 10000 : 0) + lista.length * 1000 + (cartas + extras.flat().length) * 10 + cartas;
    if (!melhor || nota > melhor.nota) melhor = { nota, trios: [...lista.map(pegar), ...extras] };
  };
  const buscar = (ini, lista, usadas) => {
    testar(lista, usadas);
    if (lista.length === 3) return;
    for (let k = ini; k < jogos.length; k++) if (!(jogos[k] & usadas)) buscar(k + 1, [...lista, jogos[k]], usadas | jogos[k]);
  };
  buscar(0, [], 0);
  const trios = melhor.trios.map(ordenarGrupo);
  while (trios.length < 3) trios.push([]);
  const usadas = new Set(trios.flat());
  const naipe = { P: 0, C: 1, E: 2, O: 3 };
  const soltas = mao
    .filter((c) => !usadas.has(c))
    .sort((a, b) => a.coringa - b.coringa || naipe[a.naipe] - naipe[b.naipe] || a.valor - b.valor);
  return { trios, soltas };
}

// ---------------------------------------------------------------------------
// Bots
// ---------------------------------------------------------------------------
const REACAO = { 1: [1800, 2400], 2: [1200, 1700], 3: [600, 900] };

export function criarBot(nivel, opcoes = {}) {
  return new Bot(nivel, opcoes);
}

class Bot {
  constructor(nivel, { rng = Math.random, escalaTempo = 1, escalaReacao = 1 } = {}) {
    this.nivel = nivel;
    this.rng = rng;
    this.escalaTempo = escalaTempo;
    this.escalaReacao = escalaReacao;
    this.eu = null;
    this.comCoringas = true;
    this.limparMemoria();
  }

  limparMemoria() {
    this.mem = { lixo: [], pegou: new Map(), descartou: new Map(), turnos: new Map() };
  }

  lista(mapa, j) {
    if (!mapa.has(j)) mapa.set(j, []);
    return mapa.get(j);
  }

  esperar(min, max) {
    const ms = (min + this.rng() * (max - min)) * this.escalaTempo;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  // Memória: todos os níveis registram, mas só o difícil usa.
  observar(e, eu) {
    this.eu = eu;
    const m = this.mem;
    switch (e.tipo) {
      case 'rodadaInicio':
        this.limparMemoria();
        break;
      case 'compra':
        m.turnos.set(e.jogador, (m.turnos.get(e.jogador) || 0) + 1);
        if (e.origem === 'lixo') {
          m.lixo.pop();
          this.lista(m.pegou, e.jogador).push(e.carta);
        }
        break;
      case 'descarte': {
        m.lixo.push(e.carta);
        this.lista(m.descartou, e.jogador).push(e.carta);
        const p = this.lista(m.pegou, e.jogador);
        const k = p.indexOf(e.carta);
        if (k >= 0) p.splice(k, 1);
        break;
      }
      case 'monteReembaralhado':
        m.lixo = m.lixo.slice(-1);
        break;
    }
  }

  // Disponibilidade de cada carta. O difícil conta as cartas: desconta o que
  // está no lixo e o que os adversários pegaram e ainda não descartaram.
  disp(mao) {
    const base = contar(mao);
    const totalX = this.comCoringas ? 4 : 0;
    if (this.nivel < 3) return (k) => Math.max(0, (k === 'X' ? totalX : 2) - (base.get(k) || 0));
    const vistos = contar(this.mem.lixo);
    for (const [j, cartas] of this.mem.pegou) {
      if (j === this.eu) continue;
      for (const c of cartas) {
        const k = chaveCarta(c);
        vistos.set(k, (vistos.get(k) || 0) + 1);
      }
    }
    return (k) => Math.max(0, (k === 'X' ? totalX : 2) - (base.get(k) || 0) - (vistos.get(k) || 0));
  }

  // --- Jogar ou correr -------------------------------------------------------
  lerOpcoes(v) {
    this.comCoringas = !v.opcoes || v.opcoes.coringas !== false;
  }

  async decidirJogarOuCorrer(v) {
    this.lerOpcoes(v);
    await this.esperar(900, 2200);
    const { faltam } = avaliarMao(v.mao, this.disp(v.mao));
    const eu = v.jogadores[v.eu];

    if (this.nivel === 1) {
      if (faltam >= 5) return this.rng() < 0.7 ? 'correr' : 'jogar';
      if (faltam === 4) return this.rng() < 0.15 ? 'correr' : 'jogar';
      return 'jogar';
    }

    if (eu.pontos <= 1) return 'jogar'; // correr eliminaria; jogar ainda dá chance

    if (this.nivel === 2) {
      let limite = 3;
      if (eu.pontos === 2) limite = 2;
      if (faltam <= limite) return 'jogar';
      if (faltam === limite + 1 && this.rng() < 0.25) return 'jogar';
      return 'correr';
    }

    // Difícil: calibrado em simulações. Mano a mano aceita mãos piores;
    // com 2 pontos (perder elimina) fica mais exigente.
    const outros = v.jogadores.filter((p) => !p.eliminado && p.indice !== v.eu);
    const manoAMano = outros.length === 1;
    let limite = manoAMano ? 4 : 3;
    if (eu.pontos === 2) limite -= 1;
    // Adversários com 1 ponto são obrigados a jogar: mais concorrência.
    const forcados = outros.filter((o) => o.pontos <= 1).length;
    if (!manoAMano && forcados >= 2) limite -= 1;
    // Muito atrás no placar: arrisca um pouco mais.
    const maiorAdversario = Math.max(...outros.map((o) => o.pontos));
    if (eu.pontos <= maiorAdversario - 4 && faltam === limite + 1) return 'jogar';
    return faltam <= limite ? 'jogar' : 'correr';
  }

  // --- Comprar ----------------------------------------------------------------
  async escolherCompra(v) {
    this.lerOpcoes(v);
    await this.esperar(1000, 1800);
    const topo = v.lixoTopo;
    if (!topo) return 'monte';
    if (batidaFurando(v.mao, topo)) return 'lixo';
    if (this.nivel === 1) return this.completaJogoObvio(v.mao, topo) ? 'lixo' : 'monte';
    const disp = this.disp(v.mao);
    const atual = avaliarMao(v.mao, disp).mantidas;
    const comTopo = avaliarMao([...v.mao, topo], disp).mantidas;
    return comTopo > atual ? 'lixo' : 'monte';
  }

  completaJogoObvio(mao, topo) {
    for (let i = 0; i < mao.length; i++) {
      for (let j = i + 1; j < mao.length; j++) {
        if (ehJogo([mao[i], mao[j], topo])) return true;
      }
    }
    return false;
  }

  // --- Descartar ou bater -------------------------------------------------------
  async escolherDescarte(v) {
    this.lerOpcoes(v);
    await this.esperar(900, 1700);
    if (v.batida) return { tipo: 'bater' };
    const mao = v.mao;
    if (this.nivel === 1) return { tipo: 'descartar', cartaId: this.descarteFacil(mao).id };

    const disp = this.disp(mao);
    const perigo = this.nivel === 3 ? this.mapaPerigo(v) : null;
    const tipos = this.nivel === 3 ? this.cartasPossiveis(disp) : null;
    const notaPorChave = new Map();
    let escolhida = null;
    let melhorNota = -Infinity;
    for (const c of mao) {
      if (c.coringa) continue; // coringa vale ouro: nunca descarta
      const k = chaveCarta(c);
      let base = notaPorChave.get(k);
      if (base === undefined) {
        const resto = mao.filter((x) => x !== c);
        const a = avaliarMao(resto, disp);
        base = a.mantidas * 10 + a.outs * 0.3;
        if (tipos) base += this.olharAFrente(resto, tipos, disp);
        notaPorChave.set(k, base);
      }
      let nota = base + this.rng() * 0.05;
      if (perigo) nota -= perigo(c);
      if (nota > melhorNota) {
        melhorNota = nota;
        escolhida = c;
      }
    }
    return { tipo: 'descartar', cartaId: (escolhida || mao[0]).id };
  }

  // Difícil: todas as cartas que ainda podem sair, com o peso de quantas cópias restam.
  cartasPossiveis(disp) {
    const tipos = [];
    let id = -1;
    for (const naipe of NAIPES) {
      for (let valor = 1; valor <= 13; valor++) {
        const peso = disp(valor + naipe);
        if (peso > 0) tipos.push({ carta: { id: id--, valor, naipe, coringa: false }, peso });
      }
    }
    const pc = disp('X');
    if (pc > 0) tipos.push({ carta: { id: id--, valor: 0, naipe: null, coringa: true }, peso: pc });
    return tipos;
  }

  // Difícil: simula a próxima compra. Valoriza a mão que mais melhora, em média,
  // com a carta que vier, e a chance de bater já na próxima vez.
  olharAFrente(mao9, tipos, disp) {
    let soma = 0;
    let pesoTotal = 0;
    let bate = 0;
    for (const { carta, peso } of tipos) {
      const m = avaliarMao([...mao9, carta], disp).mantidas;
      soma += m * peso;
      if (m >= 9) bate += peso;
      pesoTotal += peso;
    }
    if (pesoTotal === 0) return 0;
    return (soma / pesoTotal) * 6 + (bate / pesoTotal) * 40;
  }

  descarteFacil(mao) {
    const naturais = mao.filter((c) => !c.coringa);
    const soltas = naturais.filter(
      (c) =>
        !naturais.some(
          (o) =>
            o !== c &&
            ((o.valor === c.valor && o.naipe !== c.naipe) ||
              (o.naipe === c.naipe && o.valor !== c.valor && distancia(o.valor, c.valor) <= 2))
        )
    );
    if (soltas.length) return soltas[Math.floor(this.rng() * soltas.length)];
    const disp = this.disp(mao);
    const notas = naturais.map((c) => ({ c, nota: avaliarMao(mao.filter((x) => x !== c), disp).mantidas }));
    notas.sort((a, b) => b.nota - a.nota);
    const top = notas.slice(0, 3);
    return (top[Math.floor(this.rng() * top.length)] || { c: mao[0] }).c;
  }

  // Jogo defensivo: quanto arrisca descartar cada carta, pelo que os
  // adversários pegaram do lixo e pelo que já descartaram.
  mapaPerigo(v) {
    const oponentes = v.jogadores.filter(
      (p) => p.indice !== v.eu && !p.eliminado && p.decisao === 'jogar'
    );
    let alguemPerto = false;
    const perfis = oponentes.map((o) => {
      const pegou = this.mem.pegou.get(o.indice) || [];
      const descartou = this.mem.descartou.get(o.indice) || [];
      const turnos = this.mem.turnos.get(o.indice) || 0;
      const perto = Math.min(1.5, turnos / 7) + pegou.length * 0.35;
      if (perto >= 1) alguemPerto = true;
      return { pegou, descartou, perto };
    });
    const peso = alguemPerto ? 2.2 : 0.8;
    return (c) => {
      let total = 0;
      for (const p of perfis) {
        let risco = 0;
        for (const k of p.pegou) {
          if (k.coringa) continue;
          if (k.valor === c.valor && k.naipe !== c.naipe) risco += 3;
          else if (k.naipe === c.naipe && k.valor !== c.valor && distancia(k.valor, c.valor) <= 2) risco += 2.5;
        }
        for (const k of p.descartou) {
          if (k.coringa) continue;
          if (k.valor === c.valor) risco -= 1;
          else if (k.naipe === c.naipe && distancia(k.valor, c.valor) <= 1) risco -= 0.6;
        }
        total += Math.max(0, risco) * (0.4 + p.perto);
      }
      return total * peso;
    };
  }

  // --- Furar a vez ---------------------------------------------------------------
  // O motor só pergunta quando a batida é válida. Responder false na hora
  // evita que o jogo pause (e entregue informação ao humano).
  quererFurar(v, sinal) {
    if (this.nivel === 1 && this.rng() < 0.3) return false; // "não percebeu"
    const [min, max] = REACAO[this.nivel];
    const ms = (min + this.rng() * (max - min)) * this.escalaReacao;
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(true), ms);
      if (sinal) {
        sinal.addEventListener(
          'abort',
          () => {
            clearTimeout(t);
            resolve(false);
          },
          { once: true }
        );
      }
    });
  }
}
