// engine.js — Motor da Cacheta: regras puras e fluxo da partida.
// Não acessa a tela e não sabe quem é humano ou bot: só conversa com "agentes"
// que implementam a mesma interface:
//   decidirJogarOuCorrer(visao)          -> 'jogar' | 'correr'
//   escolherCompra(visao)                -> 'monte' | 'lixo'
//   escolherDescarte(visao)              -> { tipo: 'bater' } | { tipo: 'descartar', cartaId }
//   quererFurar(visao, sinal)            -> true | false (Promise; quem resolver true primeiro ganha)
//   observar(evento, meuIndice)          -> opcional; recebe só eventos públicos
// Todos os métodos podem ser assíncronos.

// ---------------------------------------------------------------------------
// Cartas
// ---------------------------------------------------------------------------

export const NAIPES = ['P', 'C', 'E', 'O']; // paus, copas, espadas, ouros
export const SIMBOLO_NAIPE = { P: '♣', C: '♥', E: '♠', O: '♦' };
export const NOME_VALOR = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

export function nomeCarta(c) {
  if (c.coringa) return 'Coringa';
  return (NOME_VALOR[c.valor] || String(c.valor)) + SIMBOLO_NAIPE[c.naipe];
}

// 2 baralhos: 104 cartas normais + 4 coringas = 108 (ou 104 sem coringas).
export function criarBaralho(comCoringas = true) {
  const cartas = [];
  let id = 0;
  for (let b = 0; b < 2; b++) {
    for (const naipe of NAIPES) {
      for (let valor = 1; valor <= 13; valor++) {
        cartas.push(Object.freeze({ id: id++, valor, naipe, coringa: false }));
      }
    }
    for (let k = 0; k < (comCoringas ? 2 : 0); k++) {
      cartas.push(Object.freeze({ id: id++, valor: 0, naipe: null, coringa: true }));
    }
  }
  return cartas;
}

// Gerador pseudoaleatório com semente (útil para testes e para repetir partidas).
export function criarRng(semente) {
  let a = semente >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function embaralhar(lista, rng = Math.random) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------------------
// Validação de jogos
// Regras: no máximo 1 coringa por jogo; trinca com naipes diferentes;
// sequência do mesmo naipe, Ás baixo (A-2-3) ou alto (Q-K-A), sem dar a volta.
// ---------------------------------------------------------------------------

export function ehTrinca(cartas) {
  if (cartas.length < 3 || cartas.length > 4) return false;
  const naturais = cartas.filter((c) => !c.coringa);
  if (cartas.length - naturais.length > 1) return false;
  const valor = naturais[0].valor;
  const naipes = new Set();
  for (const c of naturais) {
    if (c.valor !== valor || naipes.has(c.naipe)) return false;
    naipes.add(c.naipe);
  }
  return true;
}

export function ehSequencia(cartas) {
  if (cartas.length < 3 || cartas.length > 13) return false;
  const naturais = cartas.filter((c) => !c.coringa);
  const coringas = cartas.length - naturais.length;
  if (coringas > 1) return false;
  const naipe = naturais[0].naipe;
  if (naturais.some((c) => c.naipe !== naipe)) return false;
  const temAs = naturais.some((c) => c.valor === 1);
  for (const asAlto of temAs ? [false, true] : [false]) {
    const valores = naturais
      .map((c) => (c.valor === 1 && asAlto ? 14 : c.valor))
      .sort((x, y) => x - y);
    if (cabeNaSequencia(valores, coringas)) return true;
  }
  return false;
}

// valores ordenados, todos dentro de 1..13 (Ás baixo) ou 2..14 (Ás alto).
function cabeNaSequencia(valores, coringas) {
  for (let i = 1; i < valores.length; i++) {
    if (valores[i] === valores[i - 1]) return false;
  }
  const extensao = valores[valores.length - 1] - valores[0] + 1;
  const buracos = extensao - valores.length;
  if (buracos > coringas) return false;
  const coringasNasPontas = coringas - buracos;
  return extensao + coringasNasPontas <= 13;
}

export function tipoDeJogo(cartas) {
  if (ehTrinca(cartas)) return 'trinca';
  if (ehSequencia(cartas)) return 'sequencia';
  return null;
}

export function ehJogo(cartas) {
  return tipoDeJogo(cartas) !== null;
}

// Tenta dividir TODAS as cartas em jogos válidos. Retorna a lista de jogos ou null.
export function dividirEmJogos(cartas) {
  if (cartas.length === 0) return [];
  if (cartas.length < 3) return null;
  const primeira = cartas[0];
  const resto = cartas.slice(1);
  const n = resto.length;
  for (let mascara = 1; mascara < 1 << n; mascara++) {
    const tamanho = contarBits(mascara) + 1;
    if (tamanho < 3) continue;
    const sobram = cartas.length - tamanho;
    if (sobram === 1 || sobram === 2) continue;
    const grupo = [primeira];
    const fora = [];
    for (let i = 0; i < n; i++) (mascara & (1 << i) ? grupo : fora).push(resto[i]);
    if (!ehJogo(grupo)) continue;
    const outros = dividirEmJogos(fora);
    if (outros) return [grupo, ...outros];
  }
  return null;
}

function contarBits(x) {
  let n = 0;
  while (x) {
    x &= x - 1;
    n++;
  }
  return n;
}

// Mão de 10 cartas: bate se 9 delas formam jogos; a que sobra é descartada.
export function encontrarBatida(mao) {
  if (mao.length !== 10) return null;
  for (let i = 0; i < mao.length; i++) {
    const nove = mao.filter((_, j) => j !== i);
    const jogos = dividirEmJogos(nove);
    if (jogos) return { jogos, descarte: mao[i] };
  }
  return null;
}

// Batida do jeito que o jogador arrumou (listas de ids). Null se não valer.
export function batidaArrumada(mao, jogos) {
  if (mao.length !== 10 || !Array.isArray(jogos)) return null;
  const usadas = new Set();
  const lista = [];
  for (const ids of jogos) {
    if (!Array.isArray(ids)) return null;
    const cartas = ids.map((id) => mao.find((c) => c.id === id));
    if (!cartas.every(Boolean) || !ehJogo(cartas)) return null;
    for (const c of cartas) {
      if (usadas.has(c)) return null;
      usadas.add(c);
    }
    lista.push(cartas);
  }
  if (usadas.size !== 9) return null;
  return { jogos: lista, descarte: mao.find((c) => !usadas.has(c)) };
}

// Por que um grupo de 3+ cartas não é um jogo (texto curto para a tela).
export function motivoInvalido(cartas) {
  const naturais = cartas.filter((c) => !c.coringa);
  if (cartas.length - naturais.length > 1) return 'Só 1 coringa';
  if (naturais.every((c) => c.valor === naturais[0].valor)) return cartas.length > 4 ? 'Máximo 4' : 'Naipe repetido';
  if (naturais.every((c) => c.naipe === naturais[0].naipe)) return 'Fora de sequência';
  return 'Não combina';
}

// Furar a vez: mão de 9 + a carta descartada. A carta pega precisa entrar
// num jogo (não vale furar só para trocar por uma carta inútil).
export function batidaFurando(mao9, carta) {
  if (mao9.length !== 9) return null;
  for (let i = 0; i < mao9.length; i++) {
    const nove = mao9.filter((_, j) => j !== i).concat([carta]);
    const jogos = dividirEmJogos(nove);
    if (jogos) return { jogos, descarte: mao9[i] };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Partida
// ---------------------------------------------------------------------------

const OPCOES_PADRAO = {
  pontosIniciais: 10,
  cartasPorJogador: 9,
  janelaFurarMs: 2500,
  perdaCorrer: 1,
  perdaPerder: 2,
  coringas: true,
};

export class Partida {
  // jogadores: [{ nome, agente }]
  constructor({ jogadores, rng = Math.random, opcoes = {}, aoEvento = null }) {
    if (jogadores.length < 2 || jogadores.length > 6) {
      throw new Error('A partida precisa de 2 a 6 jogadores.');
    }
    this.rng = rng;
    this.opcoes = { ...OPCOES_PADRAO, ...opcoes };
    this.aoEvento = aoEvento;
    this.jogadores = jogadores.map((j, indice) => ({
      indice,
      nome: j.nome,
      agente: j.agente,
      pontos: this.opcoes.pontosIniciais,
      eliminado: false,
      mao: [],
      decisao: null, // 'jogar' | 'correr' | null (só preenchida depois da revelação)
    }));
    this.rodada = 0;
    this.dealer = Math.floor(rng() * this.jogadores.length);
    this.monte = [];
    this.lixo = [];
    this.vez = null;
    this.fase = 'inicio'; // inicio | decisao | jogo | fimRodada | fimPartida
    this.historico = []; // eventos públicos da rodada atual
    this.vencedores = null;
  }

  ativos() {
    return this.jogadores.filter((p) => !p.eliminado);
  }

  // Próximo jogador em ordem de assento (depois de i) que satisfaz o filtro.
  proximo(i, filtro) {
    const n = this.jogadores.length;
    for (let k = 1; k <= n; k++) {
      const p = this.jogadores[(i + k) % n];
      if (filtro(p)) return p.indice;
    }
    return null;
  }

  // Quem correu ou foi eliminado assiste: vê as mãos de quem está na rodada.
  // Para quem ainda joga, devolve null.
  maosVistasPor(i) {
    const eu = this.jogadores[i];
    const assiste = (this.fase === 'jogo' || this.fase === 'fimRodada') && (eu.eliminado || eu.decisao === 'correr');
    if (!assiste) return null;
    return Object.fromEntries(
      this.jogadores.filter((p) => p.indice !== i && p.decisao === 'jogar').map((p) => [p.indice, p.mao.slice()])
    );
  }

  // Tudo o que o jogador `i` pode saber agora. Nunca inclui o monte; mãos
  // alheias, só para quem está de fora (maosVistas).
  visaoDe(i) {
    const eu = this.jogadores[i];
    return {
      eu: i,
      mao: eu.mao.slice(),
      lixoTopo: this.lixo.length ? this.lixo[this.lixo.length - 1] : null,
      tamanhoLixo: this.lixo.length,
      tamanhoMonte: this.monte.length,
      maosVistas: this.maosVistasPor(i),
      rodada: this.rodada,
      dealer: this.dealer,
      vez: this.vez,
      fase: this.fase,
      jogadores: this.jogadores.map((p) => ({
        indice: p.indice,
        nome: p.nome,
        pontos: p.pontos,
        eliminado: p.eliminado,
        decisao: p.decisao,
        nCartas: p.mao.length,
      })),
      historico: this.historico.slice(),
      opcoes: { ...this.opcoes },
    };
  }

  async emitir(tipo, dados = {}) {
    const evento = Object.freeze({ tipo, rodada: this.rodada, ...dados });
    this.historico.push(evento);
    for (const p of this.jogadores) {
      if (p.agente && typeof p.agente.observar === 'function') {
        await p.agente.observar(evento, p.indice);
      }
    }
    if (this.aoEvento) await this.aoEvento(evento, this);
  }

  async jogar() {
    await this.emitir('partidaInicio', {
      jogadores: this.jogadores.map((p) => ({ indice: p.indice, nome: p.nome, pontos: p.pontos })),
    });
    while (this.ativos().length > 1) {
      await this.jogarRodada();
    }
    if (!this.vencedores) this.vencedores = this.ativos().map((p) => p.indice);
    this.fase = 'fimPartida';
    await this.emitir('partidaFim', { vencedores: this.vencedores.slice() });
    return this.vencedores;
  }

  async jogarRodada() {
    this.rodada++;
    this.historico = [];
    const ativos = this.ativos();
    this.dealer = this.proximo(this.dealer, (p) => !p.eliminado);
    for (const p of this.jogadores) {
      p.mao = [];
      p.decisao = null;
    }
    this.monte = embaralhar(criarBaralho(this.opcoes.coringas), this.rng);
    this.lixo = [];
    this.vez = null;

    // Distribui uma carta por vez, começando por quem está depois do dealer.
    for (let k = 0; k < this.opcoes.cartasPorJogador; k++) {
      let i = this.dealer;
      for (let n = 0; n < ativos.length; n++) {
        i = this.proximo(i, (p) => !p.eliminado);
        this.jogadores[i].mao.push(this.monte.pop());
      }
    }

    // Decisão simultânea: ninguém vê a escolha dos outros até a revelação.
    this.fase = 'decisao';
    await this.emitir('rodadaInicio', {
      dealer: this.dealer,
      participantes: ativos.map((p) => p.indice),
    });
    const visoes = ativos.map((p) => this.visaoDe(p.indice));
    const respostas = await Promise.all(
      ativos.map((p, k) => p.agente.decidirJogarOuCorrer(visoes[k]))
    );
    ativos.forEach((p, k) => {
      p.decisao = respostas[k] === 'jogar' ? 'jogar' : 'correr';
    });
    this.fase = 'jogo';
    await this.emitir('decisoes', {
      decisoes: Object.fromEntries(ativos.map((p) => [p.indice, p.decisao])),
    });

    const jogando = ativos.filter((p) => p.decisao === 'jogar');
    let resultado;
    if (jogando.length === 0) {
      resultado = { vencedor: null, motivo: 'todosCorreram' };
    } else if (jogando.length === 1) {
      resultado = { vencedor: jogando[0], motivo: 'unicoJogando' };
    } else {
      resultado = await this.jogarMaos();
    }

    // Pontuação
    const perdas = {};
    for (const p of ativos) {
      let perda;
      if (p.decisao === 'correr') perda = this.opcoes.perdaCorrer;
      else if (p === resultado.vencedor) perda = 0;
      else if (resultado.motivo === 'semCartas') perda = 0;
      else perda = this.opcoes.perdaPerder;
      p.pontos -= perda;
      perdas[p.indice] = perda;
    }
    const eliminados = ativos.filter((p) => p.pontos <= 0);
    for (const p of eliminados) p.eliminado = true;

    const restantes = this.ativos();
    if (restantes.length === 1) {
      this.vencedores = [restantes[0].indice];
    } else if (restantes.length === 0) {
      // Todos zeraram juntos: vence quem ficou com mais pontos (pode haver empate).
      const melhor = Math.max(...eliminados.map((p) => p.pontos));
      this.vencedores = eliminados.filter((p) => p.pontos === melhor).map((p) => p.indice);
    }

    this.fase = 'fimRodada';
    this.vez = null;
    await this.emitir('rodadaFim', {
      motivo: resultado.motivo,
      vencedor: resultado.vencedor ? resultado.vencedor.indice : null,
      jogos: resultado.batida ? resultado.batida.jogos : null,
      furou: resultado.motivo === 'furou',
      perdas,
      pontos: Object.fromEntries(this.jogadores.map((p) => [p.indice, p.pontos])),
      eliminados: eliminados.map((p) => p.indice),
    });
  }

  async jogarMaos() {
    const emJogo = (p) => !p.eliminado && p.decisao === 'jogar';
    let i = this.proximo(this.dealer, emJogo);

    for (;;) {
      this.vez = i;
      const p = this.jogadores[i];
      await this.emitir('vez', { jogador: i });

      // Monte acabou: o lixo (menos o topo) é reembaralhado e vira o novo monte.
      if (this.monte.length === 0) {
        if (this.lixo.length <= 1) return { vencedor: null, motivo: 'semCartas' };
        const topo = this.lixo.pop();
        this.monte = embaralhar(this.lixo, this.rng);
        this.lixo = [topo];
        await this.emitir('monteReembaralhado', { tamanhoMonte: this.monte.length });
      }

      // 1. Compra
      let origem = await p.agente.escolherCompra(this.visaoDe(i));
      if (origem !== 'lixo' || this.lixo.length === 0) origem = 'monte';
      const comprada = origem === 'lixo' ? this.lixo.pop() : this.monte.pop();
      p.mao.push(comprada);
      await this.emitir('compra', {
        jogador: i,
        origem,
        carta: origem === 'lixo' ? comprada : null, // carta do monte é secreta
      });

      // 2. Bate ou descarta
      let batida = encontrarBatida(p.mao);
      const acao = await p.agente.escolherDescarte({ ...this.visaoDe(i), batida });
      if (acao && acao.tipo === 'bater') {
        if (!batida) throw new Error(`${p.nome} tentou bater sem ter jogo.`);
        batida = batidaArrumada(p.mao, acao.jogos) || batida;
        p.mao = p.mao.filter((c) => c !== batida.descarte);
        this.lixo.push(batida.descarte);
        await this.emitir('bateu', {
          jogador: i,
          jogos: batida.jogos,
          descarte: batida.descarte,
          furou: false,
        });
        return { vencedor: p, motivo: 'bateu', batida };
      }
      const pos = acao ? p.mao.findIndex((c) => c.id === acao.cartaId) : -1;
      if (pos < 0) throw new Error(`${p.nome} tentou descartar uma carta que não tem.`);
      const [descartada] = p.mao.splice(pos, 1);
      this.lixo.push(descartada);
      await this.emitir('descarte', { jogador: i, carta: descartada });

      // 3. Janela para furar a vez
      const furo = await this.janelaFurar(i, descartada, emJogo);
      if (furo) return furo;

      i = this.proximo(i, emJogo);
    }
  }

  // Só quem bateria com a carta é consultado; ninguém mais fica sabendo.
  // Agentes que não querem furar devem responder false logo, para o jogo seguir.
  async janelaFurar(quemDescartou, carta, emJogo) {
    const candidatos = [];
    for (const p of this.jogadores) {
      if (p.indice === quemDescartou || !emJogo(p)) continue;
      const batida = batidaFurando(p.mao, carta);
      if (batida) candidatos.push({ p, batida });
    }
    if (candidatos.length === 0) return null;

    const janelaMs = this.opcoes.janelaFurarMs;
    const controle = new AbortController();
    const escolhido = await new Promise((resolver) => {
      let pendentes = candidatos.length;
      let encerrado = false;
      const encerrar = (valor) => {
        if (encerrado) return;
        encerrado = true;
        clearTimeout(timer);
        controle.abort();
        resolver(valor);
      };
      const timer = setTimeout(() => encerrar(null), janelaMs);
      const recusou = () => {
        pendentes--;
        if (pendentes === 0) encerrar(null);
      };
      for (const c of candidatos) {
        const visao = { ...this.visaoDe(c.p.indice), cartaFurar: carta, janelaMs };
        const agente = c.p.agente;
        const resposta =
          typeof agente.quererFurar === 'function'
            ? agente.quererFurar(visao, controle.signal)
            : false;
        Promise.resolve(resposta).then(
          (quer) => (quer ? encerrar(c) : recusou()),
          recusou
        );
      }
    });
    if (!escolhido) return null;

    const { p, batida } = escolhido;
    this.lixo.pop(); // a carta disputada sai do lixo
    p.mao = p.mao.filter((c) => c !== batida.descarte);
    p.mao.push(carta);
    this.lixo.push(batida.descarte);
    this.vez = p.indice;
    await this.emitir('bateu', {
      jogador: p.indice,
      jogos: batida.jogos,
      descarte: batida.descarte,
      furou: true,
      carta,
    });
    return { vencedor: p, motivo: 'furou', batida };
  }
}
