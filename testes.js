// testes.js — testes do motor. Abra testes.html no navegador para rodar.
import {
  criarBaralho,
  criarRng,
  ehTrinca,
  ehSequencia,
  ehJogo,
  encontrarBatida,
  batidaFurando,
  batidaArrumada,
  Partida,
} from './engine.js';
import { avaliarMao, organizarEmTrios, ordenarGrupo, valeCoringa, criarBot } from './bots.js';
import { PartidaCopas, criarBotCopas, cartasValidas, vencedorDaVaza, criarBaralhoCopas } from './copas.js';
import { PartidaTruco, criarBotTruco, manilhaDe, forcaTruco, resultadoVaza, vencedorDaMao, criarBaralhoTruco } from './truco.js';
import { PartidaDomino, criarBotDomino, criarPedras, formaDaBatida, legaisDe, quemSai, dispor } from './domino.js';
import { PartidaVinteum, criarBotVinteum, totalDe, pagamento, ehNatural, ajustarAposta, estrategiaBasica } from './vinteum.js';
import { PartidaUltima, criarBotUltima, criarBaralhoUltima, MODOS, serve, opcoesValidas } from './ultima.js';
import { PartidaLeilao, criarBotLeilao, criarAnimais, criarDinheiro, classificarLances } from './leilao.js';
import { PartidaCanastra, criarBotCanastra, analisarJogo } from './canastra.js';

// Cartas por texto: "7C" = 7 de copas, "AE" = Ás de espadas, "10O", "KP", "X" = coringa.
// Naipes: P paus, C copas, E espadas, O ouros.
let proximoId = 1000;
function c(texto) {
  if (texto === 'X') return { id: proximoId++, valor: 0, naipe: null, coringa: true };
  const naipe = texto.slice(-1);
  const v = texto.slice(0, -1);
  const valor = { A: 1, J: 11, Q: 12, K: 13 }[v] || Number(v);
  return { id: proximoId++, valor, naipe, coringa: false };
}
const cs = (texto) => texto.trim().split(/\s+/).map(c);

export async function rodarTestes(relatar) {
  let total = 0;
  let falhas = 0;
  const checar = (grupo, nome, ok, detalhe = '') => {
    total++;
    if (!ok) falhas++;
    relatar({ grupo, nome, ok: !!ok, detalhe });
  };

  // --- Baralho -------------------------------------------------------------
  const baralho = criarBaralho();
  checar('Baralho', '108 cartas', baralho.length === 108, `${baralho.length}`);
  checar('Baralho', '4 coringas', baralho.filter((x) => x.coringa).length === 4);
  checar('Baralho', 'ids únicos', new Set(baralho.map((x) => x.id)).size === 108);
  const seteCopas = baralho.filter((x) => x.valor === 7 && x.naipe === 'C').length;
  checar('Baralho', '2 cópias de cada carta (7♥)', seteCopas === 2);
  checar('Baralho', 'sem coringas: 104 cartas', criarBaralho(false).length === 104 && !criarBaralho(false).some((x) => x.coringa));

  // --- Trincas -------------------------------------------------------------
  const trincas = [
    ['7C 7E 7O', true, 'trinca simples'],
    ['7C 7E 7O 7P', true, 'trinca de 4'],
    ['7C 7C 7E', false, 'naipe repetido'],
    ['7C 7E X', true, 'com 1 coringa'],
    ['7C 7E 7O X', true, '4 cartas com coringa'],
    ['7C X X', false, '2 coringas'],
    ['7C 7E 7O 7P X', false, '5 cartas'],
    ['7C 7E 8O', false, 'valores diferentes'],
    ['7C 7E', false, 'só 2 cartas'],
  ];
  for (const [t, esperado, nome] of trincas) {
    checar('Trinca', `${nome}: ${t}`, ehTrinca(cs(t)) === esperado);
  }

  // --- Sequências ----------------------------------------------------------
  const sequencias = [
    ['4C 5C 6C', true, 'simples'],
    ['6C 4C 5C', true, 'fora de ordem'],
    ['AC 2C 3C', true, 'Ás baixo'],
    ['QC KC AC', true, 'Ás alto'],
    ['KC AC 2C', false, 'não dá a volta'],
    ['4C X 6C', true, 'coringa no meio'],
    ['4C 5C X', true, 'coringa na ponta'],
    ['X 2C 3C', true, 'coringa antes do 2 (vira Ás)'],
    ['AC X 3C', true, 'A ? 3'],
    ['KC X AC', true, 'K ? A (vira Q-K-A)'],
    ['4C 5C 7C', false, 'buraco sem coringa'],
    ['3C X 6C', false, 'dois buracos, um coringa'],
    ['4C X X', false, '2 coringas'],
    ['4C 5O 6C', false, 'naipes misturados'],
    ['4C 4C 5C', false, 'carta repetida'],
    ['5C 6C 7C 8C 9C 10C', true, 'sequência de 6'],
    ['AC 2C 3C 4C 5C 6C 7C 8C 9C 10C JC QC KC', true, 'A até K'],
    ['4C 5C', false, 'só 2 cartas'],
  ];
  for (const [t, esperado, nome] of sequencias) {
    checar('Sequência', `${nome}: ${t}`, ehSequencia(cs(t)) === esperado);
  }
  checar('Jogo', 'trinca é jogo', ehJogo(cs('9P 9C 9O')));
  checar('Jogo', 'sequência é jogo', ehJogo(cs('9P 10P JP')));
  checar('Jogo', 'lixo não é jogo', !ehJogo(cs('9P 10C JP')));

  // --- Batida (10 cartas: 9 em jogos + 1 descarte) -------------------------
  const batidas = [
    ['7C 7E 7O  4O 5O 6O  9P 10P JP  KC', true, '3 jogos + sobra'],
    ['4O 5O 6O 7O  9P 10P JP QP KP  2C', true, 'seq de 4 + seq de 5 + sobra'],
    ['7C 7E X  4O 5O X  9P 10P JP  KC', true, 'coringas em jogos diferentes'],
    ['7C X X  4O 5O 6O  9P 10P JP  KC', false, '2 coringas no mesmo jogo'],
    ['7C 7E 7O  4O 5O 6O  9P 10P  KC 2E', false, 'falta uma carta'],
    ['7C 7C 7E  4O 5O 6O  9P 10P JP  KC', false, 'trinca com naipe repetido'],
    ['3C 4C 5C 6C 7C 8C 9C 10C JC  2P', true, 'uma sequência de 9'],
  ];
  for (const [t, esperado, nome] of batidas) {
    const r = encontrarBatida(cs(t));
    let ok = !!r === esperado;
    if (r) ok = ok && r.jogos.flat().length === 9 && r.jogos.every(ehJogo);
    checar('Batida', nome, ok);
  }
  checar('Batida', 'só aceita 10 cartas', encontrarBatida(cs('7C 7E 7O')) === null);

  {
    const mao = cs('4C 5C 6C 7C  9P 10P JP  2E 2O 2C');
    const id = (...n) => n.map((k) => mao[k].id);
    const b1 = batidaArrumada(mao, [id(1, 2, 3), id(4, 5, 6), id(7, 8, 9)]);
    checar('Batida', 'vale a arrumação do jogador (descarta o 4♥)', b1 && b1.descarte === mao[0]);
    checar('Batida', 'arrumação incompleta ou repetida não vale', !batidaArrumada(mao, [id(1, 2, 3)]) && !batidaArrumada(mao, [id(1, 2, 3), id(1, 2, 3), id(7, 8, 9)]));
  }

  // --- Furar a vez -----------------------------------------------------------
  const mao9 = cs('7C 7E  4O 5O 6O  9P 10P JP  KC');
  checar('Furar', 'carta que completa (7♦) permite furar', !!batidaFurando(mao9, c('7O')));
  checar('Furar', 'coringa completa', !!batidaFurando(mao9, c('X')));
  checar('Furar', 'carta inútil (8♦) não permite', !batidaFurando(mao9, c('8O')));
  checar('Furar', '7♥ repetido não completa a trinca', !batidaFurando(mao9, c('7C')));
  const pronta = cs('7C 7E 7O  8C 8E 8O  9C 9E 9O');
  checar(
    'Furar',
    'mão já pronta não fura com carta que não entra em jogo',
    !batidaFurando(pronta, c('2P'))
  );
  const r7 = batidaFurando(mao9, c('7O'));
  checar(
    'Furar',
    'a carta pega entra nos jogos',
    r7 && r7.jogos.flat().some((x) => x.valor === 7 && x.naipe === 'O')
  );

  // --- Fluxo: pontuação -----------------------------------------------------
  {
    let viuDecisaoAlheia = false;
    const correr = {
      decidirJogarOuCorrer(v) {
        if (v.jogadores.some((p) => p.decisao !== null)) viuDecisaoAlheia = true;
        return 'correr';
      },
    };
    const partida = new Partida({
      jogadores: [0, 1, 2].map((i) => ({ nome: `J${i}`, agente: correr })),
      rng: criarRng(1),
    });
    const vencedores = await partida.jogar();
    checar('Pontuação', 'todos correm sempre: 10 rodadas', partida.rodada === 10, `${partida.rodada}`);
    checar('Pontuação', 'todos zeram juntos: empate entre os 3', vencedores.length === 3);
    checar('Pontuação', 'decisão é simultânea (ninguém vê a dos outros)', !viuDecisaoAlheia);
  }
  {
    const partida = new Partida({
      jogadores: [
        { nome: 'Joga', agente: { decidirJogarOuCorrer: () => 'jogar' } },
        { nome: 'Corre1', agente: { decidirJogarOuCorrer: () => 'correr' } },
        { nome: 'Corre2', agente: { decidirJogarOuCorrer: () => 'correr' } },
      ],
      rng: criarRng(2),
    });
    const vencedores = await partida.jogar();
    checar('Pontuação', 'só um joga: ele vence sem perder pontos', vencedores[0] === 0 && partida.jogadores[0].pontos === 10);
    checar('Pontuação', 'quem corre perde 1 por rodada', partida.jogadores[1].pontos === 0);
  }

  // --- Monte acaba e o lixo vira monte ----------------------------------------
  {
    // Ninguém bate: compra do monte e descarta a carta comprada, até o monte acabar.
    const enrolador = {
      decidirJogarOuCorrer: () => 'jogar',
      escolherCompra: () => 'monte',
      escolherDescarte: (v) => ({ tipo: 'descartar', cartaId: v.mao[v.mao.length - 1].id }),
      quererFurar: () => false,
    };
    let topoAntes = null;
    let info = null;
    const partida = new Partida({
      jogadores: [0, 1].map((i) => ({ nome: `J${i}`, agente: enrolador })),
      rng: criarRng(3),
      opcoes: { janelaFurarMs: 0 },
      aoEvento: (e, pt) => {
        if (e.tipo === 'descarte') topoAntes = pt.lixo[pt.lixo.length - 1];
        if (e.tipo === 'monteReembaralhado') {
          info = { lixo: pt.lixo.slice(), monte: pt.monte.length };
          throw new Error('PARAR');
        }
      },
    });
    try { await partida.jogar(); } catch (err) { if (err.message !== 'PARAR') throw err; }
    checar('Monte', 'lixo é reembaralhado quando o monte acaba', !!info);
    checar('Monte', 'a carta do topo do lixo fica no lixo', info && info.lixo.length === 1 && info.lixo[0] === topoAntes);
    checar('Monte', 'o resto do lixo vira o novo monte', info && info.monte === 108 - 18 - 1, info ? `${info.monte} cartas` : '');
  }

  // --- Avaliação de mão (bots) ---------------------------------------------
  checar('Avaliação', 'mão pronta: faltam 0', avaliarMao(cs('7C 7E 7O  4O 5O 6O  9P 10P JP')).faltam === 0);
  checar('Avaliação', '3 pares + 3 soltas: faltam 3', avaliarMao(cs('7C 7E  4O 5O  9P 10P  KC 2E QO')).faltam === 3);
  checar('Avaliação', '1 jogo + 3 pares: faltam 2', avaliarMao(cs('7C 7E 7O  4O 5O  9P 10P  KC KE')).faltam === 2);
  checar('Avaliação', 'coringa conta como curinga', avaliarMao(cs('7C 7E X  4O 5O 6O  9P 10P JP')).faltam === 0);
  {
    const mao = cs('KC 2E 7C 4O 9P 7E 5O 10P X QO');
    const org = organizarEmTrios(mao);
    const todas = [...org.trios.flat(), ...org.soltas];
    checar('Trios', 'Organizar mantém as mesmas cartas', todas.length === 10 && mao.every((x) => todas.includes(x)));
  }
  {
    // Confere o Organizar contra uma busca independente, em mãos sorteadas.
    const rng = criarRng(77);
    let ruins = 0;
    let batidasRuins = 0;
    for (let k = 0; k < 250; k++) {
      const bar = criarBaralho();
      for (let i2 = bar.length - 1; i2 > 0; i2--) {
        const j2 = Math.floor(rng() * (i2 + 1));
        [bar[i2], bar[j2]] = [bar[j2], bar[i2]];
      }
      const cor = bar[0].naipe;
      const mao = (k % 2 ? [...bar.filter((x) => x.naipe === cor).slice(0, 7), ...bar.filter((x) => x.coringa).slice(0, 2), ...bar.filter((x) => !x.coringa && x.naipe !== cor)] : bar).slice(0, 10);
      const js = [];
      for (let m = 1; m < 1024; m++) if (ehJogo(mao.filter((_, b) => (m >> b) & 1))) js.push(m);
      let max = 0;
      const rec = (ini, u, n) => {
        max = Math.max(max, n);
        for (let q = ini; q < js.length; q++) if (!(js[q] & u)) rec(q + 1, u | js[q], n + 1);
      };
      rec(0, 0, 0);
      const prontos = organizarEmTrios(mao).trios.filter((g) => g.length >= 3 && ehJogo(g));
      if (encontrarBatida(mao)) {
        if (prontos.flat().length !== 9) batidasRuins++;
      } else if (prontos.length !== max) ruins++;
    }
    checar('Trios', 'Organizar acha o máximo de jogos (250 mãos)', ruins === 0, `${ruins} erradas`);
    checar('Trios', 'Organizar monta a batida quando existe', batidasRuins === 0, `${batidasRuins} erradas`);
  }
  for (const [t, esperado, vale] of [
    ['X KC AC', 'X 13 1', '12C'],
    ['QC AC X', '12 X 1', '13C'],
    ['3C X AC', '1 X 3', '2C'],
    ['QC KC X', '12 13 X', '1C'],
    ['5C 6C X 8C', '5 6 X 8', '7C'],
    ['7C 7E X', '7 7 X', '7'],
  ]) {
    const o = ordenarGrupo(cs(t));
    const w = valeCoringa(o);
    checar('Trios', `coringa no lugar certo: ${t}`, o.map((x) => (x.coringa ? 'X' : x.valor)).join(' ') === esperado && w.valor + (w.naipe || '') === vale);
  }

  // --- Bots jogando partidas inteiras -------------------------------------
  {
    let erros = 0;
    let rodadas = 0;
    for (let s = 0; s < 6; s++) {
      const rng = criarRng(700 + s);
      const niveis = [1, 2, 3, 1, 2, 3].slice(0, 2 + (s % 4));
      try {
        const partida = new Partida({
          jogadores: niveis.map((n, i) => ({ nome: `B${i}`, agente: criarBot(n, { rng, escalaTempo: 0, escalaReacao: 0.01 }) })),
          rng,
          opcoes: { janelaFurarMs: 30 },
        });
        await partida.jogar();
        rodadas += partida.rodada;
      } catch (err) {
        erros++;
      }
    }
    checar('Bots', '6 partidas só de bots (fácil, médio e difícil) terminam', erros === 0, `${rodadas} rodadas`);
  }

  // --- Quem vê as mãos ---------------------------------------------------------
  {
    let vazou = false;
    let certo = true;
    let vistas = 0;
    const partida = new Partida({
      jogadores: [0, 1, 2, 3].map((i) => {
        const bot = criarBot(1, { rng: criarRng(i + 9), escalaTempo: 0, escalaReacao: 0.01 });
        return { nome: `J${i}`, agente: Object.assign(bot, { decidirJogarOuCorrer: (v) => (v.jogadores[i].pontos <= 1 || (v.rodada + i) % 3 ? 'jogar' : 'correr') }) };
      }),
      rng: criarRng(21),
      opcoes: { janelaFurarMs: 30 },
      aoEvento: (e, p) => {
        for (const j of p.jogadores) {
          const m = p.visaoDe(j.indice).maosVistas;
          const fora = j.eliminado || j.decisao === 'correr';
          if (!m) continue;
          vistas++;
          if (!fora || p.fase === 'decisao') vazou = true;
          for (const [k, mao] of Object.entries(m)) if (p.jogadores[k].decisao !== 'jogar' || mao.length !== p.jogadores[k].mao.length) certo = false;
        }
      },
    });
    await partida.jogar();
    checar('Assistir', 'quem está jogando nunca recebe a mão dos outros', !vazou);
    checar('Assistir', 'quem está de fora vê só as mãos da rodada', certo && vistas > 0, `${vistas} visões`);
  }

  // --- Simulação de partidas completas ------------------------------------
  const resumo = await simular(24);
  checar('Simulação', `${resumo.partidas} partidas terminaram`, resumo.erros.length === 0, resumo.erros.slice(0, 3).join(' | '));
  checar('Simulação', 'nenhuma carta some ou duplica (com e sem coringa)', resumo.cartasOk);
  checar('Simulação', 'toda batida tem 9 cartas em jogos válidos', resumo.batidasOk, `${resumo.batidas} batidas`);
  checar('Simulação', 'furar a vez acontece e usa a carta pega', resumo.furos > 0 && resumo.furosOk, `${resumo.furos} furos`);
  checar('Simulação', 'pontuação confere em todas as rodadas', resumo.pontosOk);

  // --- Copas ---------------------------------------------------------------
  checar('Copas', 'baralho de 52 cartas', criarBaralhoCopas().length === 52);
  {
    const mao = cs('2P 5P KC QE 3O');
    const v1 = cartasValidas(mao, { vaza: [], copasQuebradas: false, primeiraVaza: true });
    checar('Copas', 'primeira vaza abre com 2♣', v1.length === 1 && v1[0].valor === 2 && v1[0].naipe === 'P');
    const v2 = cartasValidas(cs('5C KC 3O'), { vaza: [], copasQuebradas: false, primeiraVaza: false });
    checar('Copas', 'não abre copas antes de quebrar', v2.length === 1 && v2[0].naipe === 'O');
    const v3 = cartasValidas(cs('5C KC 3O'), { vaza: [{ jogador: 0, carta: c('9O') }], copasQuebradas: false, primeiraVaza: false });
    checar('Copas', 'obrigado a seguir o naipe', v3.length === 1 && v3[0].naipe === 'O');
    const v4 = cartasValidas(cs('5C QE 3E'), { vaza: [{ jogador: 0, carta: c('9P') }], copasQuebradas: false, primeiraVaza: true });
    checar('Copas', 'sem o naipe na 1ª vaza: nada de pontos', v4.length === 1 && v4[0].valor === 3);
    const vaza = [
      { jogador: 0, carta: c('9P') },
      { jogador: 1, carta: c('AC') },
      { jogador: 2, carta: c('KP') },
      { jogador: 3, carta: c('10P') },
    ];
    checar('Copas', 'leva a maior do naipe que abriu', vencedorDaVaza(vaza) === 2);
  }
  {
    let erro = null;
    let somasOk = true;
    let fimOk = true;
    for (let s2 = 0; s2 < 8; s2++) {
      const rng = criarRng(40 + s2);
      try {
        const p = new PartidaCopas({
          jogadores: [1, 2, 3, 2].map((n, i) => ({ nome: `B${i}`, agente: criarBotCopas(n, { rng, escalaTempo: 0 }) })),
          rng,
          aoEvento: (e) => {
            if (e.tipo === 'maoFim') {
              const soma = Object.values(e.ganhos).reduce((a, b) => a + b, 0);
              if (soma !== 26 && soma !== 78) somasOk = false;
            }
          },
        });
        const v = await p.jogar();
        const menor = Math.min(...p.jogadores.map((j) => j.pontos));
        if (Math.max(...p.jogadores.map((j) => j.pontos)) < 100 || !v.every((i) => p.jogadores[i].pontos === menor)) fimOk = false;
      } catch (err) {
        erro = err.message;
      }
    }
    checar('Copas', '8 partidas de bots terminam', !erro, erro || '');
    checar('Copas', 'cada mão distribui 26 pontos (ou a lua)', somasOk);
    checar('Copas', 'termina aos 100 e vence o menor', fimOk);
  }

  // --- Canastra --------------------------------------------------------------
  const jogo = (t) => analisarJogo(cs(t));
  checar('Canastra', 'sequência simples é limpa', jogo('4C 5C 6C') && jogo('4C 5C 6C').limpa);
  checar('Canastra', 'com coringa fica suja', jogo('4C X 6C') && !jogo('4C X 6C').limpa);
  checar('Canastra', '2 como curinga', jogo('4C 2E 6C') && !jogo('4C 2E 6C').limpa);
  checar('Canastra', '2 do naipe no lugar é natural (A-2-3)', jogo('AC 2C 3C') && jogo('AC 2C 3C').limpa);
  checar('Canastra', 'dois curingas não pode', !jogo('4C X 2E'));
  checar('Canastra', 'naipes misturados não pode', !jogo('4C 5O 6C'));
  checar('Canastra', 'K-A-2 não pode', !jogo('KC AC 2C 3C'));
  checar('Canastra', 'Q-K-A vale', !!jogo('QC KC AC'));
  checar('Canastra', 'canastra limpa vale 200', jogo('3E 4E 5E 6E 7E 8E 9E').bonus === 200);
  checar('Canastra', 'canastra suja vale 100', jogo('3E 4E X 6E 7E 8E 9E').bonus === 100);
  {
    let erro = null;
    let cartasOk = true;
    let jogosOk = true;
    for (let s2 = 0; s2 < 6; s2++) {
      const rng = criarRng(60 + s2);
      const niveis = s2 % 2 ? [1, 3] : [2, 3, 1, 2];
      try {
        const p = new PartidaCanastra({
          jogadores: niveis.map((n, i) => ({ nome: `B${i}`, agente: criarBotCanastra(n, { rng, escalaTempo: 0 }) })),
          rng,
          aoEvento: (e, pt) => {
            if (e.tipo !== 'maoFim' && e.tipo !== 'descarte') return;
            const total =
              pt.jogadores.reduce((a, j) => a + j.mao.length, 0) +
              pt.monte.length +
              pt.lixo.length +
              pt.mortos.reduce((a, m) => a + m.length, 0) +
              pt.times.reduce((a, t) => a + t.jogos.reduce((b, j) => b + j.cartas.length, 0), 0);
            if (total !== 108) cartasOk = false;
            for (const t of pt.times) for (const j of t.jogos) if (!analisarJogo(j.cartas)) jogosOk = false;
          },
        });
        await p.jogar();
        if (Math.max(...p.times.map((t) => t.pontos)) < 3000) erro = 'terminou antes de 3000';
      } catch (err) {
        erro = err.message;
      }
    }
    checar('Canastra', '6 partidas de bots (1x1 e duplas) terminam em 3000', !erro, erro || '');
    checar('Canastra', 'nenhuma carta some (108 sempre)', cartasOk);
    checar('Canastra', 'todos os jogos na mesa são válidos', jogosOk);
  }

  // --- Truco -------------------------------------------------------------------
  checar('Truco', 'baralho de 40 cartas, sem 8, 9 e 10', criarBaralhoTruco().length === 40 && !criarBaralhoTruco().some((x) => x.valor >= 8 && x.valor <= 10));
  checar('Truco', 'manilha: vira 7 dá Q, vira K dá A, vira 3 dá 4', manilhaDe(c('7C')) === 12 && manilhaDe(c('KC')) === 1 && manilhaDe(c('3C')) === 4);
  {
    const ord = cs('4P 5P 6P 7P QP JP KP AP 2P 3P').map((x) => forcaTruco(x, 99));
    checar('Truco', 'ordem 4 5 6 7 Q J K A 2 3', ord.every((f, i) => i === 0 || f > ord[i - 1]));
    const man = cs('6O 6E 6C 6P').map((x) => forcaTruco(x, 6));
    checar('Truco', 'manilhas: ouros < espadas < copas < paus, acima do 3', man.every((f, i) => i === 0 || f > man[i - 1]) && man[0] > forcaTruco(c('3P'), 6));
    const v = (t) => t.split(' ').map((x, i) => ({ jogador: i, carta: c(x) }));
    const time = (j) => j % 2;
    checar('Truco', 'empate entre adversários / parceiros não empatam', resultadoVaza(v('3C 3E'), 6, time).time === null && resultadoVaza(v('3C 4E 3E 5P'), 6, time).time === 0);
  }
  for (const [vz, esperado, nome] of [
    [[0, 1], null, 'uma vaza para cada: segue'],
    [[0, 1, 1], 1, '2 de 3'],
    [[null, 1], 1, 'empatou a 1ª: vale a 2ª'],
    [[0, null], 0, 'empatou a 2ª: vale a 1ª'],
    [[0, 1, null], 0, 'empatou a 3ª: vale a 1ª'],
    [[null, null, 1], 1, 'duas empatadas: vale a 3ª'],
    [[null, null, null], 'nada', 'tudo empatado: ninguém'],
  ]) checar('Truco', nome, vencedorDaMao(vz) === esperado);
  {
    // Pedido, aumento e corrida: quem corre entrega o que já estava valendo.
    let pediu = false;
    const fim = [];
    const a = { decidirOnze: () => 'correr', responderTruco: () => 'aceitar', escolherTruco: (v) => (v.podePedir && !pediu ? ((pediu = true), { tipo: 'truco' }) : { tipo: 'carta', id: v.mao[0].id }) };
    const b = { decidirOnze: () => 'correr', responderTruco: (v) => (v.pedido.valor === 3 ? 'aumentar' : 'correr'), escolherTruco: (v) => ({ tipo: 'carta', id: v.mao[0].id }) };
    const c2 = { ...a, responderTruco: () => 'correr' };
    const p = new PartidaTruco({ jogadores: [{ nome: 'A', agente: c2 }, { nome: 'B', agente: b }], rng: criarRng(5), aoEvento: (e) => { if (e.tipo === 'maoFim') { fim.push(e); throw new Error('PARAR'); } } });
    try { await p.jogar(); } catch (err) { if (err.message !== 'PARAR') throw err; }
    checar('Truco', 'pediu 3, ouviu 6 e correu: o outro leva 3', fim[0].motivo === 'correu' && fim[0].valor === 3 && fim[0].time === 1);
  }
  {
    let erro = null;
    let onzeErrado = false;
    for (let s2 = 0; s2 < 12; s2++) {
      const rng = criarRng(500 + s2);
      const n = s2 % 2 ? 4 : 2;
      try {
        const p = new PartidaTruco({
          jogadores: Array.from({ length: n }, (_, i) => ({ nome: `B${i}`, agente: criarBotTruco(1 + ((i + s2) % 3), { rng, escalaTempo: 0 }) })),
          rng,
          aoEvento: (e, pt) => { if (e.tipo === 'truco' && pt.times.some((t) => t.pontos === 11)) onzeErrado = true; },
        });
        await p.jogar();
        if (Math.max(...p.times.map((t) => t.pontos)) !== 12) erro = 'não terminou em 12';
      } catch (err) {
        erro = err.message;
      }
    }
    checar('Truco', '12 partidas de bots terminam em 12', !erro, erro || '');
    checar('Truco', 'ninguém pede truco com alguém em 11', !onzeErrado);
  }

  // --- Dominó ------------------------------------------------------------------
  {
    const P = (a, b) => criarPedras().find((x) => x.a === Math.min(a, b) && x.b === Math.max(a, b));
    checar('Dominó', '28 pedras diferentes', new Set(criarPedras().map((x) => `${x.a}${x.b}`)).size === 28);
    checar('Dominó', 'encaixe só nas pontas', legaisDe([P(1, 2), P(3, 4), P(2, 5)], [2, 4]).map((l) => l.lado).join('') === 'EDE');
    checar('Dominó', 'batida simples', formaDaBatida(P(1, 2), [2, 4]) === 'simples' && formaDaBatida(P(2, 4), [2, 2]) === 'simples');
    checar('Dominó', 'carroça', formaDaBatida(P(2, 2), [2, 4]) === 'carroca');
    checar('Dominó', 'lá e lô', formaDaBatida(P(2, 4), [4, 2]) === 'laelo');
    checar('Dominó', 'cruzada', formaDaBatida(P(3, 3), [3, 3]) === 'cruzada');
    checar('Dominó', 'sai a maior dupla; sem dupla, a mais pesada', quemSai([[P(6, 5)], [P(1, 1)], [P(2, 2)]]).jogador === 2 && quemSai([[P(6, 4)], [P(5, 6)]]).jogador === 1);
    const t = new PartidaDomino({ jogadores: Array.from({ length: 4 }, (_, i) => ({ nome: `${i}` })) });
    t.jogadores[0].mao = [P(6, 6)];
    t.jogadores[1].mao = [P(1, 0)];
    t.jogadores[2].mao = [P(0, 0)];
    t.jogadores[3].mao = [P(5, 5)];
    await t.trancar();
    checar('Dominó', 'fechado: soma da dupla decide (11 contra 12)', t.times[1].pontos === 1 && t.times[0].pontos === 0 && t.saida === 1);
    let erro = null;
    let choque = 0;
    for (let s3 = 0; s3 < 45; s3++) {
      const rng = criarRng(900 + s3);
      const n = 2 + (s3 % 3);
      try {
        const p = new PartidaDomino({
          rng,
          jogadores: Array.from({ length: n }, (_, i) => ({ nome: `B${i}`, agente: criarBotDomino(s3 % 9 === 0 ? 3 : 1 + (i % 2), { rng, escalaTempo: 0 }) })),
          aoEvento: (e, q) => {
            if (e.tipo !== 'jogada') return;
            if (q.mesa.some((x, k) => k && q.mesa[k - 1].dir !== x.esq)) erro = 'pedras não encaixam';
            if (q.mesa.length + q.monte.length + q.jogadores.reduce((x, j) => x + j.mao.length, 0) !== 28) erro = 'sumiu pedra';
            for (const j of q.jogadores) for (const f of j.faltas) if (j.mao.some((x) => x.a === f || x.b === f)) erro = 'falta errada';
            const { pedras, vagas } = dispor(q.mesa, q.centro, 5.5);
            const tudo = [...pedras, vagas.E, vagas.D];
            tudo.forEach((x, k) => tudo.slice(k + 1).forEach((y) => (choque += Math.abs(x.x - y.x) < (x.w + y.w) / 2 - 1e-6 && Math.abs(x.y - y.y) < (x.h + y.h) / 2 - 1e-6 ? 1 : 0)));
          },
        });
        await p.jogar();
        if (Math.max(...p.times.map((x) => x.pontos)) !== 6) erro = 'não terminou em 6';
      } catch (err) {
        erro = err.message;
      }
    }
    checar('Dominó', '45 partidas de bots, 2 a 4 jogadores, terminam em 6', !erro, erro || '');
    checar('Dominó', 'o desenho da fila nunca sobrepõe pedras', choque === 0);
  }

  // --- 21 ------------------------------------------------------------------------
  {
    const T = (x) => totalDe(cs(x));
    checar('21', 'ás vale 11 ou 1', T('AP 6C').total === 17 && T('AP 6C').macia && T('AP 6C KO').total === 17 && !T('AP 6C KO').macia && T('AP AC 9O').total === 21);
    checar('21', '21 de saída só com 2 cartas', ehNatural(cs('AP KC')) && !ehNatural(cs('7P 7C 7O')));
    const pg = (m, b, a2 = 20) => pagamento(cs(m), cs(b), a2);
    checar('21', 'paga 1 por 1, e 1,5 no 21 de saída (arredonda para cima)', pg('KP QC', '10P 9C').volta === 40 && pg('AP QC', '10P 9C').volta === 50 && pg('AP QC', '10P 9C', 15).volta === 38);
    checar('21', 'empate devolve', pg('KP 9C', '10P 9C').volta === 20 && pg('AP KC', 'AO QO').volta === 20);
    checar('21', 'estourou perde mesmo se a banca estourar', pg('KP 9C 5O', '10P 6C KO').volta === 0);
    checar('21', '21 da banca de saída vence 21 com 3 cartas', pg('7P 7C 7O', 'AO QO').volta === 0);
    checar('21', 'aposta fica entre o mínimo e o saldo', ajustarAposta(5, 100) === 10 && ajustarAposta(999, 80) === 80 && ajustarAposta('x', 100) === 10 && ajustarAposta(50, 5) === 5 && ajustarAposta(-30, 100) === 10);
    checar('21', 'estratégia do bot difícil', estrategiaBasica(cs('10P 6C'), c('6O'), true) === 'parar' && estrategiaBasica(cs('10P 6C'), c('KO'), true) === 'pedir' && estrategiaBasica(cs('6P 5C'), c('6O'), true) === 'dobrar');
    let erro = null;
    let vazou = false;
    for (let s4 = 0; s4 < 60; s4++) {
      const rng = criarRng(1300 + s4);
      const n = 2 + (s4 % 5);
      try {
        const p = new PartidaVinteum({
          rng,
          jogadores: Array.from({ length: n }, (_, i) => ({ nome: `B${i}`, agente: criarBotVinteum(1 + (i % 3), { rng, escalaTempo: 0 }) })),
          aoEvento: (e, q) => {
            if (q.jogadores.some((j) => j.pontos < 0 || !Number.isInteger(j.pontos))) erro = 'fichas inválidas';
            if (e.tipo === 'vez' && q.visaoDe(0).banca.length !== 1) vazou = true;
            if (e.tipo === 'rodadaFim' && totalDe(q.banca).total < 17 && e.resultados.some((r) => r.motivo === 'ganhou')) erro = 'banca parou antes do 17';
          },
        });
        const v = await p.jogar();
        const max = Math.max(...p.jogadores.map((j) => j.pontos));
        if (max > 0 && !v.every((i) => p.jogadores[i].pontos === max)) erro = 'vencedor errado';
      } catch (err) {
        erro = err.message;
      }
    }
    checar('21', '60 partidas de bots, 2 a 6 jogadores', !erro, erro || '');
    checar('21', 'a carta fechada da banca não vai para os jogadores', !vazou);
  }

  // --- Última! -------------------------------------------------------------------
  {
    const n = (cor, num) => ({ cor, tipo: 'n', num });
    const mais = (cor, qt) => ({ cor, tipo: 'mais', qt });
    const o = opcoesValidas({ acumula: true });
    checar('Última!', 'serve: cor, número, figura e curinga', serve(n(0, 5), n(0, 9), 0, 0, o) && serve(n(1, 9), n(0, 9), 0, 0, o) && !serve(n(1, 5), n(0, 9), 0, 0, o) && serve({ cor: 1, tipo: 'pula' }, { cor: 0, tipo: 'pula' }, 0, 0, o) && serve({ cor: null, tipo: 'coringa' }, n(0, 9), 0, 0, o));
    checar('Última!', 'depois do curinga vale a cor pedida', serve(n(2, 1), { cor: null, tipo: 'coringa' }, 2, 0, o) && !serve(n(1, 1), { cor: null, tipo: 'coringa' }, 2, 0, o));
    checar('Última!', 'acumular: só + igual ou maior', serve(mais(1, 2), mais(0, 2), 0, 2, o) && serve(mais(null, 4), mais(0, 2), 0, 2, o) && !serve(mais(0, 2), mais(null, 4), 0, 4, o) && !serve(n(0, 1), mais(0, 2), 0, 2, o) && !serve(mais(1, 2), mais(0, 2), 0, 2, opcoesValidas({ acumula: false })));
    checar('Última!', 'o Sem dó liga as próprias regras', (() => { const x = opcoesValidas({ modo: 'semdo', acumula: false }); return x.acumula && x.sete && x.ateServir && !x.corte; })());

    // Quem não grita e é pego compra 2; quem grita depois, mas antes, se salva.
    const cena = async (reacoes) => {
      const c = (id, cor, num) => ({ id, faces: [n(cor, num)] });
      const p = new PartidaUltima({ rng: criarRng(3), jogadores: [0, 1].map((i) => ({ nome: `${i}`, agente: { reagirUltima: () => reacoes[i] } })) });
      p.monte = [c(50, 1, 1), c(51, 1, 2), c(52, 1, 3)];
      p.descarte = [c(1, 0, 5)];
      p.cor = 0;
      p.jogadores[0].mao = [c(2, 0, 6), c(3, 1, 9)];
      p.jogadores[1].mao = [c(4, 2, 2), c(5, 2, 3)];
      await p.baixar(0, { id: 2 });
      return p.jogadores[0].mao.length;
    };
    checar('Última!', 'esqueceu de gritar: pego compra 2, quem grita a tempo não', (await cena([null, { tipo: 'pegar' }])) === 3 && (await cena([{ tipo: 'gritar' }, null])) === 1 && (await cena([null, null])) === 1);

    for (const modo of Object.keys(MODOS)) {
      const T = criarBaralhoUltima(modo).length;
      let erro = null;
      for (let k = 0; k < 14; k++) {
        const rng = criarRng(2000 + k);
        const q = 2 + (k % 5);
        try {
          const p = new PartidaUltima({
            rng,
            opcoes: { modo, acumula: k % 2 === 0, sete: k % 3 === 0, corte: k % 3 === 1, ateServir: k % 4 === 1, duplas: k % 7 === 2, vitorias: 1 + (k % 2) },
            jogadores: Array.from({ length: q }, (_, i) => ({ nome: `B${i}`, agente: criarBotUltima(1 + (i % 3), { rng, escalaTempo: 0 }) })),
            aoEvento: (e, x) => {
              if (e.tipo === 'partidaInicio') return;
              if (x.monte.length + x.descarte.length + x.jogadores.reduce((s2, j) => s2 + j.mao.length, 0) !== T) erro = 'sumiu carta em ' + e.tipo;
              if (modo === 'semdo' && x.jogadores.some((j) => j.mao.length > 25)) erro = 'mais de 25 cartas';
            },
          });
          const v = await p.jogar();
          if (!v.length) erro = 'sem vencedor';
        } catch (err) {
          erro = err.message;
        }
      }
      checar('Última!', `${MODOS[modo].nome}: 14 partidas de bots terminam`, !erro, erro || '');
    }
  }

  // --- Leilão ---------------------------------------------------------------------
  {
    checar('Leilão', '60 cartas de dinheiro e 74 animais, 2 Chupacabras', criarDinheiro().length === 60 && criarAnimais().length === 74 && criarAnimais().filter((x) => x.chupa).length === 2);
    const L = (...l) => classificarLances(l.map(([naipe, valor], jogador) => ({ jogador, carta: { naipe, valor } })))[0].jogador;
    checar('Leilão', 'valor decide primeiro', L([3, 5], [0, 6], [2, 4]) === 1);
    checar('Leilão', 'empate: euro > dólar > real > kwanza', L([0, 1], [3, 9], [2, 9]) === 1 && L([3, 1], [1, 9], [2, 9]) === 2);
    checar('Leilão', 'a moeda de quem inicia vira a mais forte', L([0, 9], [3, 9], [2, 9]) === 0);
    const p0 = new PartidaLeilao({ rng: criarRng(1), jogadores: [0, 1, 2].map((i) => ({ nome: `${i}`, agente: {} })) });
    const bicho = (nome) => criarAnimais().find((x) => x.nome === nome);
    p0.jogadores[0].colecao = [bicho('Touro'), bicho('Gato')];
    p0.premio = [bicho('Chupacabra')];
    await p0.entregar(p0.jogadores[0]);
    checar('Leilão', 'Chupacabra devora o melhor e vale -5', p0.pontosDe(p0.jogadores[0]) === -3 && p0.jogadores[0].devorados[0].nome === 'Touro');
    let erro = null;
    for (let k = 0; k < 40; k++) {
      const rng = criarRng(3000 + k);
      const q = 3 + (k % 4);
      let rodadas = 0;
      try {
        const p = new PartidaLeilao({
          rng,
          opcoes: { receita: k % 2 ? 'secreta' : 'publica', efeito: k % 3 ? 'carta' : 'anular', inicia: k % 5 ? 'proximo' : 'vencedor', rodadas: k % 4 === 3 ? 8 : 0 },
          jogadores: Array.from({ length: q }, (_, i) => ({ nome: `B${i}`, agente: criarBotLeilao(1 + (i % 3), { rng, escalaTempo: 0 }) })),
          aoEvento: (e, x) => {
            if (e.tipo === 'leilaoFim') rodadas++;
            if (e.tipo === 'receita' && e.jogador === e.alvo) erro = 'usou contra si mesmo';
            if (e.tipo === 'leilaoAberto' && x.visaoDe(0).lances) erro = 'lance à vista antes da hora';
          },
        });
        await p.jogar();
        if (rodadas !== (k % 4 === 3 ? Math.min(8, 60 / q) : 60 / q)) erro = `${rodadas} rodadas com ${q}`;
      } catch (err) {
        erro = err.message;
      }
    }
    checar('Leilão', '40 partidas de bots, 3 a 6 jogadores', !erro, erro || '');
  }

  return { total, falhas };
}

// Agente de teste: guarda cartas que se conectam com outras e descarta a mais solta.
function agenteDeTeste(rng) {
  const ligacoes = (carta, mao) => {
    if (carta.coringa) return 99;
    let n = 0;
    for (const o of mao) {
      if (o === carta || o.coringa) continue;
      if (o.valor === carta.valor && o.naipe !== carta.naipe) n += 2;
      if (o.naipe === carta.naipe && Math.abs(o.valor - carta.valor) <= 2 && o.valor !== carta.valor) n += 2;
    }
    return n + rng();
  };
  return {
    decidirJogarOuCorrer: () => (rng() < 0.85 ? 'jogar' : 'correr'),
    escolherCompra(v) {
      if (v.lixoTopo && batidaFurando(v.mao, v.lixoTopo)) return 'lixo';
      if (v.lixoTopo && ligacoes(v.lixoTopo, v.mao) >= 4 && rng() < 0.3) return 'lixo';
      return 'monte';
    },
    escolherDescarte(v) {
      if (v.batida) return { tipo: 'bater' };
      let pior = v.mao[0];
      let menor = Infinity;
      for (const carta of v.mao) {
        const l = ligacoes(carta, v.mao);
        if (l < menor) {
          menor = l;
          pior = carta;
        }
      }
      return { tipo: 'descartar', cartaId: pior.id };
    },
    quererFurar: () => rng() < 0.7,
  };
}

async function simular(qtd) {
  const resumo = {
    partidas: 0,
    erros: [],
    cartasOk: true,
    batidas: 0,
    batidasOk: true,
    furos: 0,
    furosOk: true,
    reembaralhos: 0,
    pontosOk: true,
  };
  for (let s = 0; s < qtd; s++) {
    const rng = criarRng(100 + s);
    const n = 2 + (s % 5); // 2 a 6 jogadores
    let turnos = 0;
    let pontosAntes = null;
    const aoEvento = (e, partida) => {
      const emMaos = partida.jogadores.reduce((soma, p) => soma + p.mao.length, 0);
      const todas = [...partida.monte, ...partida.lixo, ...partida.jogadores.flatMap((p) => p.mao)];
      const total = partida.opcoes.coringas ? 108 : 104;
      if (partida.fase !== 'inicio' && (emMaos + partida.monte.length + partida.lixo.length !== total || new Set(todas.map((x) => x.id)).size !== total)) {
        resumo.cartasOk = false;
      }
      if (e.tipo === 'rodadaInicio') {
        turnos = 0;
        pontosAntes = partida.jogadores.map((p) => p.pontos);
      }
      if (e.tipo === 'vez' && ++turnos > 3000) throw new Error('rodada longa demais');
      if (e.tipo === 'monteReembaralhado') resumo.reembaralhos++;
      if (e.tipo === 'bateu') {
        resumo.batidas++;
        const cartas = e.jogos.flat();
        if (cartas.length !== 9 || !e.jogos.every(ehJogo)) resumo.batidasOk = false;
        if (e.furou) {
          resumo.furos++;
          if (!cartas.includes(e.carta)) resumo.furosOk = false;
        }
      }
      if (e.tipo === 'rodadaFim') {
        for (const p of partida.jogadores) {
          const perda = e.perdas[p.indice] ?? 0;
          if (pontosAntes[p.indice] - perda !== p.pontos) resumo.pontosOk = false;
        }
      }
    };
    try {
      const partida = new Partida({
        jogadores: Array.from({ length: n }, (_, i) => ({ nome: `B${i}`, agente: agenteDeTeste(rng) })),
        rng,
        opcoes: { janelaFurarMs: 0, coringas: s % 3 !== 2 }, // 1 em cada 3 partidas sem coringa
        aoEvento,
      });
      const v = await partida.jogar();
      if (!v || v.length === 0) throw new Error('partida sem vencedor');
      resumo.partidas++;
    } catch (err) {
      resumo.erros.push(`semente ${100 + s}: ${err.message}`);
    }
  }
  return resumo;
}
